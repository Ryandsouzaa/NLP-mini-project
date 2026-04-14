# Biomedical Named Entity Recognition (BioNER) & Entity Linking

## Project Overview

This project implements a sophisticated **Biomedical Named Entity Recognition (Named Entity Normalization/Linking)** system. In unstructured clinical text, the same medical condition can be referred to by dozens of different names (e.g., synonyms, acronyms, or misspellings). For example, "Heart Attack", "MI", and "Myocardial Infarction" are usually treated as distinct strings. 

This application bridges that gap through **Entity Linking (Normalization)**—mapping variable text mentions to a single, unique canonical Identifier from standardized ontologies like MeSH (Medical Subject Headings) or subsets of the UMLS.

This project was built over 1-2 weeks and integrates advanced Natural Language Processing with a modern web interface.

## System Architecture

The project is split into two robust services:

1. **Backend (Python / FastAPI / HuggingFace Transformers)**
2. **Frontend (Next.js / React / Tailwind CSS)**

### The Artificial Intelligence Pipeline
The core NLP pipeline utilizes contextual embeddings via **HuggingFace Transformers**. 
- **Model Used:** `alvaroalon2/biobert_diseases_ner` 
- **Training Data:** The model was fine-tuned on the prestigious **NCBI Disease Dataset** (`https://www.ncbi.nlm.nih.gov/research/bionlp/Data/disease/`). It excels at identifying disease and condition mentions within complex clinical texts with high precision.
- **Normalization (Entity Linking):** Identified spans are then processed through a mapping pipeline. For the scope of this project (and avoiding full UMLS licensing constraints), a comprehensive mock dictionary links common variations of diseases to their unique **MeSH IDs** (e.g., mapping "Heart Attack" to `D009203`).

## Features

- **Real-time Clinical Text Analysis:** Paste unstructured EHR notes and immediately see detected biomedical entities.
- **Document Upload processing (.txt):** Drag and drop clinical text files to process them natively with the backend pipeline.
- **Interactive Highlighting UI:** Identified concepts are uniquely highlighted within the context of the text, preventing context loss.
- **Canonical ID Resolution:** Hovering over an identified entity will reveal its normalized name, standard Ontology (e.g., MeSH), and canonical Unique ID. This facilitates effective aggregation and coding of medical data.
- **Confidence Scores:** The model provides a confidence metric (`score`) for each span it extracts.

## Setup Instructions

### 1. Backend Setup

The backend utilizes `FastAPI` to expose the ML pipeline via REST.

```bash
cd backend
python -m venv venv

# On Windows
.\venv\Scripts\activate
# On Mac/Linux
source venv/bin/activate

pip install -r requirements.txt

# Start the server (runs on localhost:8000)
python main.py
```

### 2. Frontend Setup

The frontend utilizes Next.js with the new App router.

```bash
cd frontend
npm install

# Start the development server (runs on localhost:3000)
npm run dev
```

## How to Test

1. Ensure the Python backend is running (`python main.py`) and Next.js is running (`npm run dev`).
2. Open your browser and navigate to `http://localhost:3000`.
3. Enter clinical text like: 
   > "The patient presented with a severe heart attack and has a history of type 2 diabetes. She was previously monitored for hypertension."
4. Click **Analyze Text**. The backend will return the recognized bounding box coordinates and their linking metadata, which the frontend will beautifully display.

## Future Work

- **UMLS Integration:** With an active UMLS API License from NLM (`https://www.nlm.nih.gov/research/umls/index.html`), the internal `MOCK_ONTOLOGY` can be replaced with direct MetaMap API calls.
- **Broader NLP Span:** Incorporating BioBERT models fine-tuned on JNba or ChemProt datasets for discovering Chemicals and Genes alongside Diseases.
- **Overlapping Entities:** Handling complex nested NER (e.g., differentiating between "Lung Cancer" and "Non-Small Cell Lung Cancer" in the same bounding area). 
