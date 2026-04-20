# NEXUS MedNLP v2.0 ?? 

> *"Unleash the full power of clinical AI analysis through an immersive, high-performance cyber-interface."*

**NEXUS** bridges the gap between state-of-the-art Natural Language Processing and bleeding-edge UI design. Built for the modern clinical data scientist, NEXUS allows you to extract, normalize, and interactively query unstructured medical text with the speed and aesthetics of a futuristic command center.

Say goodbye to sterile, clinical dashboards and hello to **A.I. Override**, **Telemetry Matrices**, and **Real-Time Data Extraction** powered by HuggingFace and Gemini.

---

## ?? The Pitch: Why NEXUS?

Healthcare generates petabytes of unstructured text—clinical notes, discharge summaries, and pathology reports. Traditional tools parsing this data feel antiquated and slow. 

**NEXUS changes the paradigm.** 
By combining a robust FastAPI Python backend running specialized BioBERT NER models with a stunning, Framer Motion-powered Next.js frontend, NEXUS doesn't just analyze your data; it *immerses* you in it. 

Whether you are scrubbing PHI (Protected Health Information), mapping chaotic disease mentions to standardized MeSH ontologies, or leveraging the integrated Gemini A.I. assistant to cross-reference patient histories, NEXUS delivers a seamless, zero-latency, sci-fi-inspired experience.

---

## ? Core Features

### ?? Advanced NLP Engine (Backend)
- **BioMedical NER**: Pinpoint extraction of diseases, symptoms, and medical conditions using HuggingFace (lvaroalon2/biobert_diseases_ner) fine-tuned on the NCBI dataset.
- **Entity Normalization (Linking)**: Maps chaotic mentions ("Heart Attack", "MI") to canonical MeSH IDs for standardized data aggregation.
- **Zero-Shot PHI Redaction**: Intelligent detection and masking of sensitive health information (Names, Dates, Locations).
- **A.I. Summarization**: DistilBART-cnn-12-6 architecture automatically condenses verbose medical backgrounds into critical telemetry markers.

### ?? NEXUS v2.0 Interface (Frontend)
- **Futuristic Cyber-HUD**: Dark matter aesthetics featuring #050914 depths, cyan glows, and monospace tactical readouts.
- **Interactive Telemetry**: Real-time distribution metrics and node state analysis using custom dark-mode Recharts.
- **System A.I. Override**: A fluid, slide-in drawer powered by ramer-motion housing an integrated Gemini Flash Chatbot that lets you "converse" with your clinical dataset.
- **Data Matrix Export**: One-click .CSV telemetry dumping for offline analysis.

---

## ?? System Architecture

1. **Backend**: Python 3.10+, FastAPI, HuggingFace Transformers, Google Generative AI (Gemini).
2. **Frontend**: Next.js (App Router), React 18, Tailwind CSS v4, Framer Motion, Recharts, Lucide React.

---

## ??? Initialization Sequence (Setup)

### 1. Core Server (Backend)
The backend utilizes FastAPI to expose the ML pipeline via REST.

\\\ash
cd backend

# Activate virtual environment
.\venv\Scripts\activate  # Windows
source venv/bin/activate # Mac/Linux

# Install dependencies
pip install -r requirements.txt

# Ignite server (Localhost:8000)
python main.py
\\\

### 2. Holographic Interface (Frontend)
The frontend utilizes Next.js with the new App router.

\\\ash
cd frontend

# Install node dependencies
npm install

# Optional: Add your Gemini API Key in \.env.local\ for A.I. Override
# NEXT_PUBLIC_GEMINI_API_KEY=your_key_here

# Launch development environment (Localhost:3000)
npm run dev
\\\

---

## ?? Simulation Protocol (Testing)

1. Ensure the Python Core (python main.py) and Next.js Interface (
pm run dev) are both online.
2. Access the network via http://localhost:3000.
3. Input or upload clinical text telemetry via the central dropzone.
   > *"The patient presented with a severe heart attack and has a history of type 2 diabetes. She was previously monitored for hypertension but requires immediate cardiac care."*
4. Engage the **Process Telemetry** directive.
5. Watch the dashboard light up with highlighted text, Pie/Bar chart distributions, and JSON raw dumps. Open the **A.I. Override** sidebar to discuss the patient's condition with the Nexus A.I.

---

## ?? Future Directives

- **Live UMLS Integration**: Replace local mock ontologies with live MetaMap API calls via the NLM.
- **Expanded Semantic Nets**: Incorporate BioBERT models fine-tuned on ChemProt for Genes, Drugs, and Chemical interaction mapping.
- **Multi-Modal Ingestion**: Support parsing of DICOM images and raw PDF scans directly into the telemetry analyzer.
