from fastapi import FastAPI, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from typing import List, Optional
import uvicorn
from pydantic import BaseModel
from transformers import pipeline, AutoTokenizer, AutoModelForSeq2SeqLM
import uuid
import re

import json
import os
from rapidfuzz import process, fuzz
import google.generativeai as genai
from dotenv import load_dotenv

load_dotenv()

# Configure Gemini
api_key = os.getenv("GEMINI_API_KEY")
if api_key:
    genai.configure(api_key=api_key)

app = FastAPI(title="Biomedical Named Entity Recognition API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Load NER Pipeline (Biomedical NER for diseases)
# Pre-trained on NCBI Disease Dataset
ner_pipeline = pipeline("ner", model="alvaroalon2/biobert_diseases_ner", aggregation_strategy="simple")

# Load Summarizer Model (AI Scribe) directly without relying on pipeline alias
summarizer_tokenizer = AutoTokenizer.from_pretrained("sshleifer/distilbart-cnn-12-6")
summarizer_model = AutoModelForSeq2SeqLM.from_pretrained("sshleifer/distilbart-cnn-12-6")

# Load Ontology Dictionary 
ONTOLOGY_PATH = os.path.join(os.path.dirname(__file__), 'ontology.json')
with open(ONTOLOGY_PATH, 'r', encoding='utf-8') as f:
    MOCK_ONTOLOGY = json.load(f)


class TextInput(BaseModel):
    text: str
    scrub_phi: bool = False
    summarize: bool = False

class EntityOutput(BaseModel):
    id: str
    text: str
    label: str
    start: int
    end: int
    score: float
    is_negated: bool = False
    normalized_id: Optional[str] = None
    normalized_name: Optional[str] = None
    ontology: Optional[str] = None

class NerResponse(BaseModel):
    entities: List[EntityOutput]
    original_text: str
    summary: Optional[str] = None
    verdict: Optional[str] = None

class ChatMessage(BaseModel):
    role: str # "user" or "model"
    content: str
    
class ChatRequest(BaseModel):
    message: str
    history: List[ChatMessage]
    context_text: str

class ChatResponse(BaseModel):
    reply: str

# PHI Redaction Regex
def redact_phi(text: str) -> str:
    # Basic Age redactor (e.g. 54yo, 65-year-old)
    text = re.sub(r'\b\d{1,3}(?:-?yo|-?year[s]?-?old|\s*y\.o\.)\b', '[AGE]', text, flags=re.IGNORECASE)
    # Dates
    text = re.sub(r'\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b', '[DATE]', text)
    # Simple Names detection heuristic
    text = re.sub(r'\b(?:Dr\.|Mr\.|Mrs\.|Ms\.|Patient|Patient:)\s+[A-Z][a-zA-Z]+\b', '[REDACTED NAME]', text)
    return text

# Basic Negation Detection Window (e.g. 5 words before the entity)
NEGATION_WORDS = {"no", "not", "without", "denies", "negative", "absent", "lacks", "resolved"}

def check_negation(text: str, start_index: int) -> bool:
    # Look at a window of 40 characters before the entity
    preceding_text = text[max(0, start_index - 40):start_index].lower()
    words = set(re.findall(r'\b\w+\b', preceding_text))
    return bool(words.intersection(NEGATION_WORDS))

def normalize_entity(entity_text: str):
    clean_text = entity_text.lower().strip()
    
    with open(ONTOLOGY_PATH, 'r', encoding='utf-8') as f:
        current_ontology = json.load(f)
        
    # 1. Exact Match
    if clean_text in current_ontology:
        return current_ontology[clean_text]
        
    # 2. Fuzzy Match (Fallback for typos and minor variations)
    ontology_keys = list(current_ontology.keys())
    # Extract the best match with a minimum confidence of 80%
    best_match = process.extractOne(clean_text, ontology_keys, scorer=fuzz.ratio, score_cutoff=80)
    
    if best_match:
        matched_key = best_match[0]
        # Return the ontology matched item along with an indicator
        return current_ontology[matched_key]
        
    return None

def process_text(text: str) -> List[EntityOutput]:
    # Run the pipeline
    raw_entities = ner_pipeline(text)
    
    results = []
    for ent in raw_entities:
        ent_text = ent.get('word', '')
        # Ignore things that aren't actually mapped by the model as an entity
        entity_group = str(ent.get('entity_group', ''))
        
        # In the Transformers pipeline, BioBERT uses '0' or 'O' for "Outside" (not an entity).
        # Depending on the model, it might actually predict '0' as the default label string. Check against 'DISEASE'
        if entity_group not in ['DISEASE', 'Disease', 'B-Disease', 'I-Disease']:
            continue
            
        # Handle subword tokens (for BERT)
        ent_text = ent_text.replace("##", "")
        
        normalization = normalize_entity(ent_text)
        is_negated = check_negation(text, ent.get('start', 0))
        
        results.append(EntityOutput(
            id=str(uuid.uuid4()),
            text=ent_text,
            label=ent.get('entity_group', 'DISEASE'),
            start=ent.get('start', 0),
            end=ent.get('end', 0),
            score=float(ent.get('score', 0.0)),
            is_negated=is_negated,
            normalized_id=normalization['id'] if normalization else None,
            normalized_name=normalization['name'] if normalization else None,
            ontology=normalization['ontology'] if normalization else None,
        ))
    return results

def generate_clinical_verdict(entities: List[EntityOutput]) -> str:
    active_conditions = []
    for e in entities:
        if not e.is_negated:
            name = (e.normalized_name if e.normalized_name else e.text).capitalize()
            if name not in active_conditions:
                active_conditions.append(name)
                
    if len(active_conditions) > 0:
        return f"Patient presents with {len(active_conditions)} active condition(s): {', '.join(active_conditions)}. Clinical assessment and appropriate follow-up recommended."
    else:
        return "No active pathological conditions or symptoms were definitively identified. Routine monitoring advised."

@app.post("/analyze", response_model=NerResponse)
def analyze_text(input_data: TextInput):
    processing_text = input_data.text
    if input_data.scrub_phi:
        processing_text = redact_phi(processing_text)
        
    summary_text = None
    if input_data.summarize and len(processing_text.split()) > 10:
        try:
            # Dynamic max_length so it doesn't crash on very short notes
            input_len = len(processing_text.split())
            max_len = max(30, min(100, int(input_len * 0.8)))
            
            inputs = summarizer_tokenizer(processing_text, return_tensors="pt", max_length=1024, truncation=True)
            summary_ids = summarizer_model.generate(
                inputs["input_ids"], 
                max_length=max_len, 
                min_length=10, 
                do_sample=False
            )
            summary_text = summarizer_tokenizer.decode(summary_ids[0], skip_special_tokens=True)
            
        except Exception as e:
            print("Summarization error:", e)
            
    entities = process_text(processing_text)
    verdict_text = generate_clinical_verdict(entities)
    return NerResponse(
        entities=entities, 
        original_text=processing_text, 
        summary=summary_text,
        verdict=verdict_text
    )

@app.post("/upload", response_model=NerResponse)
async def upload_file(file: UploadFile = File(...)):
    contents = await file.read()
    text = contents.decode("utf-8")
    # Basic cleanup
    text = re.sub(r'\s+', ' ', text).strip()
    entities = process_text(text)
    verdict_text = generate_clinical_verdict(entities)
    return NerResponse(entities=entities, original_text=text, verdict=verdict_text)

@app.post("/chat", response_model=ChatResponse)
async def chat_with_gemini(chat_req: ChatRequest):
    if not os.getenv("GEMINI_API_KEY"):
        return {"reply": "Error: GEMINI_API_KEY is not configured in the backend environment."}
    
    try:
        model = genai.GenerativeModel("gemini-flash-latest")
        
        # Prepare system instructions and context
        system_prompt = (
            "You are a helpful and knowledgeable Medical AI Assistant for healthcare professionals. "
            "You are analyzing a Clinical Note provided below.\n\n"
            f"CLINICAL NOTE CONTEXT:\n{chat_req.context_text}\n\n"
            "INSTRUCTIONS:\n"
            "1. Base your answers strictly on the provided clinical note.\n"
            "2. If the user asks general medical questions, you can offer educational information "
            "but clarify that you are referencing standard medical knowledge.\n"
            "3. Be concise, professional, and clear.\n"
            "4. Start directly with the answer.\n"
        )
        
        # Convert history to Gemini format
        messages = [{"role": "user", "parts": [system_prompt]}]
        # Empty model response to separate system prompt
        messages.append({"role": "model", "parts": ["Understood. I will help analyze the provided clinical note and answer any questions."]})
        
        for msg in chat_req.history:
            # Gemini roles: "user" or "model"
            role = "user" if msg.role == "user" else "model"
            messages.append({"role": role, "parts": [msg.content]})
            
        messages.append({"role": "user", "parts": [chat_req.message]})
        
        response = model.generate_content(messages)
        
        return ChatResponse(reply=response.text)
    
    except Exception as e:
        print("Chatbot error:", e)
        return {"reply": f"Sorry, there was an error processing your request: {str(e)}"}

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)
