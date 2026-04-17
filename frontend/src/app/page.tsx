"use client";

import { useState, useMemo, useRef, useEffect } from 'react';
import { useDropzone } from 'react-dropzone';
import { Activity, FileText, Download, UploadCloud, AlertCircle, CheckCircle2, ChevronRight, Stethoscope, Search, Info, Settings, Database, ActivitySquare, HeartPulse, ShieldAlert, Sparkles, MessageSquare, Send, X, Bot } from 'lucide-react';

type Entity = {
  id: string;
  text: string;
  label: string;
  start: number;
  end: number;
  score: number;
  is_negated: boolean;
  normalized_id?: string;
  normalized_name?: string;
  ontology?: string;
};

type NerResponse = {
  entities: Entity[];
  original_text: string;
  summary?: string;
  verdict?: string;
};

type ChatMessage = {
  role: 'user' | 'model';
  content: string;
};

const DEMO_TEMPLATES = [
  {
    name: "Cardiology Summary",
    text: "Patient is a 65-year-old male presenting with a history of unstable angina, coronary artery disease, and hypertension. He denies any recent myocardial infarction but complains of shortness of breath on exertion. Echocardiogram revealed left ventricular hypertrophy. He has no family history of diabetes mellitus."
  },
  {
    name: "Oncology Consult",
    text: "The patient, a 54yo female, returns to clinic following surgery for breast cancer. She is currently undergoing chemotherapy and notes onset of severe peripheral neuropathy and chronic fatigue. Biopsy was negative for malignant melanoma. Plan to monitor for deep vein thrombosis."
  },
  {
    name: "General Check-up",
    text: "A 40-year-old female presents for annual physical. Patient denies asthma, migraines, or severe chronic kidney disease. Currently smokes 1 pack a day and has mild hyperlipidemia. Family history is significant for stroke. She is advised on lifestyle modifications."
  }
];

export default function Home() {
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<NerResponse | null>(null);
  const [confidenceThreshold, setConfidenceThreshold] = useState(0.7);
  const [activeTab, setActiveTab] = useState<'annotated' | 'table' | 'json'>('annotated');
  
  const [scrubPHI, setScrubPHI] = useState(false);
  const [generateSummary, setGenerateSummary] = useState(false);

  // Chatbot State
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isChatLoading, setIsChatLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll chat
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [chatMessages]);

  const sendChatMessage = async () => {
    if (!chatInput.trim()) return;
    
    const userMsg: ChatMessage = { role: 'user', content: chatInput };
    setChatMessages((prev) => [...prev, userMsg]);
    setChatInput('');
    setIsChatLoading(true);

    try {
      const res = await fetch('http://localhost:8000/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userMsg.content,
          history: chatMessages,
          context_text: results?.original_text || text || "No text provided."
        })
      });
      const data = await res.json();
      
      setChatMessages((prev) => [...prev, { role: 'model', content: data.reply || data.error || 'Something went wrong.' }]);
    } catch (e) {
      console.error(e);
      setChatMessages((prev) => [...prev, { role: 'model', content: 'Connection to AI Assistant failed.' }]);
    } finally {
      setIsChatLoading(false);
    }
  };

  // Dashboard Metrics
  const filteredEntities = useMemo(() => {
    if (!results) return [];
    return results.entities.filter(e => e.score >= confidenceThreshold).sort((a, b) => a.start - b.start);
  }, [results, confidenceThreshold]);

  const metrics = useMemo(() => {
    if (!filteredEntities.length) return { total: 0, negated: 0, avgConf: 0, mapped: 0 };
    const negated = filteredEntities.filter(e => e.is_negated).length;
    const mapped = filteredEntities.filter(e => e.normalized_id).length;
    const avgConf = filteredEntities.reduce((acc, curr) => acc + curr.score, 0) / filteredEntities.length;
    return { total: filteredEntities.length, negated, avgConf, mapped };
  }, [filteredEntities]);

  const downloadCSV = () => {
    if (!results) return;
    let csvContent = "data:text/csv;charset=utf-8,";
    csvContent += "Entity,Type,Start,End,Score,Negated,Canonical_ID,Ontology_Name,Ontology\n";
    
    filteredEntities.forEach(entity => {
      const canonicalId = entity.normalized_id || 'Unmapped';
      const ontologyName = entity.normalized_name ? `"${entity.normalized_name}"` : 'Unmapped';
      const ontology = entity.ontology || 'N/A';
      const str = `"${entity.text}",${entity.label},${entity.start},${entity.end},${entity.score.toFixed(3)},${entity.is_negated},${canonicalId},${ontologyName},${ontology}`;
      csvContent += str + "\n";
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "clinical_entities_export.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const { getRootProps, getInputProps } = useDropzone({
    accept: { 'text/plain': ['.txt'] },
    onDrop: async (acceptedFiles) => {
      const file = acceptedFiles[0];
      if (file) {
        const textData = await file.text();
        setText(textData);
      }
    },
  });

  const analyzeText = async () => {
    if (!text) return;
    setLoading(true);
    setResults(null);
    try {
      const res = await fetch('http://localhost:8000/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, scrub_phi: scrubPHI, summarize: generateSummary }),
      });
      const data = await res.json();
      setResults(data);
      setActiveTab('annotated');
    } catch (error) {
      console.error('Error analyzing text:', error);
    } finally {
      setLoading(false);
    }
  };

  const renderHighlightedText = () => {
    if (!results) return null;
    let lastIndex = 0;
    const elements: React.ReactNode[] = [];

    filteredEntities.forEach((entity, i) => {
      if (entity.start > lastIndex) {
        elements.push(
          <span key={`text-${entity.start}`}>{results.original_text.substring(lastIndex, entity.start)}</span>
        );
      }
      if (entity.start < lastIndex) return;
      
      let entityStyle = "border shadow-sm transition-all hover:ring-2 hover:ring-opacity-50 ";
      if (entity.normalized_id) {
        if (entity.is_negated) {
          entityStyle += "bg-emerald-50 border-emerald-500 text-red-900 line-through decoration-red-400 decoration-2 ring-1 ring-emerald-500";
        } else {
          entityStyle += "bg-emerald-50 border-emerald-300 text-emerald-900";
        }
      } else if (entity.is_negated) {
        entityStyle += "bg-rose-50 border-red-300 text-red-900 line-through decoration-red-400 decoration-2";
      } else {
        entityStyle += "bg-blue-100 border-blue-300 text-blue-900";
      }
        
      elements.push(
        <div key={`entity-${entity.start}`} className={`group relative inline-flex items-center mx-0.5 px-1.5 rounded-md cursor-pointer ${entityStyle}`}>
          <span>{results.original_text.substring(entity.start, entity.end)}</span>
          
          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-max max-w-sm p-4 bg-white rounded-xl shadow-2xl border border-slate-200 opacity-0 group-hover:opacity-100 transition-opacity z-[999] pointer-events-none text-left no-underline normal-case">
            <div className="flex flex-col gap-2 text-sm text-slate-700">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-1">
                <span className="font-bold text-slate-900 flex items-center gap-1.5">
                  <Database className="w-4 h-4 text-blue-500"/> Entity Insight
                </span>
                <span className="text-xs font-semibold px-2 py-0.5 bg-slate-100 rounded-full">Conf: {(entity.score * 100).toFixed(1)}%</span>
              </div>
              
              <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                <div className="flex flex-col">
                  <span className="text-xs text-slate-400 uppercase font-semibold">Semantic Type</span>
                  <span className="font-medium text-slate-800">{entity.label}</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-xs text-slate-400 uppercase font-semibold">Assertion</span>
                  {entity.is_negated ? (
                    <span className="font-bold text-red-600 flex items-center gap-1"><AlertCircle className="w-3 h-3"/> Negated (Absent)</span>
                  ) : (
                    <span className="font-semibold text-emerald-600 flex items-center gap-1"><CheckCircle2 className="w-3 h-3"/> Present</span>
                  )}
                </div>
              </div>

              {entity.normalized_id ? (
                <div className="bg-slate-50 p-2 rounded-lg mt-2 border border-slate-100">
                  <div className="flex flex-col mb-1">
                    <span className="text-xs text-slate-400 uppercase font-semibold">Ontology Binding ({entity.ontology})</span>
                    <span className="font-mono text-xs text-blue-600 font-bold">{entity.normalized_id}</span>
                  </div>
                  <div className="flex flex-col">
                    <span className="text-xs text-slate-400 uppercase font-semibold">Canonical Concept Name</span>
                    <span className="font-medium text-slate-900 leading-tight">{entity.normalized_name}</span>
                  </div>
                </div>
              ) : (
                <div className="bg-orange-50 p-2 rounded-lg mt-2 border border-orange-100 flex items-center justify-center gap-2">
                  <Info className="w-4 h-4 text-orange-500"/>
                  <span className="text-sm font-medium text-orange-700">No Ontology Mapping Found</span>
                </div>
              )}
            </div>
          </div>
        </div>
      );
      lastIndex = entity.end;
    });

    elements.push(<span key="last">{results.original_text.substring(lastIndex)}</span>);
    return elements;
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-800 flex flex-col selection:bg-indigo-100 selection:text-indigo-900">
      {/* Top Navbar / Enterprise Header */}
      <header className="bg-white/80 backdrop-blur-md border-b border-slate-200/60 shadow-sm sticky top-0 z-40">
        <div className={`max-w-[1600px] mx-auto px-4 h-16 flex items-center justify-between transition-all duration-[400ms] ${
          isChatOpen ? 'lg:pr-[448px]' : ''
        }`}>
          <div className="flex items-center gap-3 group cursor-pointer">
            <div className="bg-gradient-to-tr from-indigo-600 to-violet-500 p-2 rounded-xl shadow-inner group-hover:shadow-indigo-200/50 transition-all duration-300">
              <HeartPulse className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold bg-gradient-to-r from-slate-900 to-slate-700 bg-clip-text text-transparent leading-none">MedNLP Pro</h1>
              <p className="text-[10px] font-bold text-indigo-500/80 uppercase tracking-widest">Clinical Intelligence</p>
            </div>
          </div>
          <div className="flex items-center gap-6">
            <div className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-500 border-r border-slate-200 pr-6">
              <span className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-emerald-50 text-emerald-600"><Activity className="w-3.5 h-3.5"/> Processing Engine</span>
              <span className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-indigo-50 text-indigo-600"><Database className="w-3.5 h-3.5"/> UMLS / MeSH</span>
            </div>
            
            <button 
              onClick={() => setIsChatOpen(true)}
              className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-indigo-50 to-violet-50 hover:from-indigo-100 hover:to-violet-100 text-indigo-700 font-semibold rounded-xl transition-all duration-300 border border-indigo-100/50 shadow-sm hover:shadow"
            >
              <Bot className="w-5 h-5"/> Ask AI Assistant
            </button>

            <div className="flex items-center gap-3">
               <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-slate-100 to-slate-200 flex items-center justify-center border border-slate-300/50 shadow-inner">
                  <span className="font-bold text-slate-600 text-xs">MD</span>
               </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Workspace Layout */}
      <main className={`flex-1 max-w-[1600px] w-full mx-auto p-4 lg:p-6 grid grid-cols-12 gap-6 transition-all duration-[400ms] ${
        isChatOpen ? 'lg:pr-[448px]' : ''
      }`}>
        
        {/* Left Column: Input & Tools (4 cols) */}
        <div className="col-span-12 lg:col-span-4 space-y-6 flex flex-col min-h-0 lg:h-[calc(100vh-8rem)]">
          
          {/* Action Pane */}
          <div className="bg-white/80 rounded-2xl shadow-sm hover:shadow transition-shadow duration-300 border border-slate-200/60 p-5 flex flex-col backdrop-blur-sm relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-50 rounded-full blur-3xl -mr-10 -mt-10 pointer-events-none opacity-50"></div>
            <div className="flex items-center justify-between mb-5 relative z-10">
              <h2 className="text-[1.05rem] font-bold text-slate-800 flex items-center gap-2.5">
                <div className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg"><FileText className="w-4 h-4"/></div> Workspace Input
              </h2>
            </div>
            
            <div className="flex gap-2 mb-5 overflow-x-auto pb-2 scrollbar-hide py-1 relative z-10">
              {DEMO_TEMPLATES.map((template, idx) => (
                <button
                  key={idx}
                  onClick={() => setText(template.text)}
                  className="whitespace-nowrap px-3.5 py-1.5 text-[11px] font-bold bg-white text-slate-500 hover:bg-indigo-50 hover:text-indigo-700 border border-slate-200/80 hover:border-indigo-200 rounded-lg transition-all duration-200 shadow-sm"
                >
                  {template.name}
                </button>
              ))}
            </div>

            <textarea
              className="flex-1 min-h-[250px] w-full p-4 bg-slate-50/50 border border-slate-200/80 text-slate-700 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 outline-none transition-all resize-none placeholder-slate-400/80 text-sm leading-relaxed mb-5 shadow-inner relative z-10 custom-scrollbar"
              placeholder="Paste clinical unstructured text here, select a template above, or upload a document..."
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            
            <div className="grid grid-cols-2 gap-3 mb-5 relative z-10">
               <div {...getRootProps()} className="col-span-2 border-2 border-dashed border-slate-300/60 rounded-xl p-3.5 text-center cursor-pointer hover:bg-slate-50/80 hover:border-indigo-300 transition-all duration-300 flex items-center justify-center gap-2.5 group">
                 <input {...getInputProps()} />
                 <UploadCloud className="w-5 h-5 text-slate-400 group-hover:text-indigo-500 transition-colors"/>
                 <span className="text-xs font-semibold text-slate-500 group-hover:text-indigo-600 transition-colors">Select or drop a .txt document</span>
               </div>
            </div>

            <button
              className="w-full py-3.5 px-4 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white font-bold rounded-xl transition-all duration-300 shadow-md hover:shadow-indigo-500/20 hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none flex items-center justify-center gap-2 mt-4 lg:mt-auto relative z-10"
              onClick={analyzeText}
              disabled={loading || !text}
            >
              {loading ? (
                <><div className="w-5 h-5 border-2 border-white/80 border-t-transparent rounded-full animate-spin"></div> Extracting Entities...</>
              ) : (
                <><ActivitySquare className="w-5 h-5 shrink-0"/> Run NLP Analysis</>
              )}
            </button>
          </div>
          
          {/* Settings / Controls Widget */}
          <div className="bg-white/80 rounded-2xl shadow-sm hover:shadow transition-shadow duration-300 border border-slate-200/60 p-5 mt-auto backdrop-blur-sm relative overflow-hidden">
             <div className="absolute bottom-0 right-0 w-32 h-32 bg-emerald-50 rounded-full blur-3xl -mr-10 -mb-10 pointer-events-none opacity-50"></div>
             <h3 className="text-sm font-bold text-slate-800 mb-5 flex items-center gap-2.5 relative z-10">
                <div className="p-1.5 bg-slate-100 text-slate-500 rounded-lg"><Settings className="w-3.5 h-3.5"/></div> Pipeline config
             </h3>
             <div className="space-y-5 relative z-10">
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <label className="text-xs font-bold text-slate-700">Detection Confidence Cutoff</label>
                    <span className="text-[10px] font-black text-indigo-600 bg-indigo-50/80 px-2 py-0.5 rounded-full border border-indigo-100">{(confidenceThreshold * 100).toFixed(0)}%</span>
                  </div>
                  <div className="relative flex items-center group">
                    <input 
                      type="range" min="0.0" max="1.0" step="0.01" 
                      value={confidenceThreshold} 
                      onChange={(e) => setConfidenceThreshold(parseFloat(e.target.value))} 
                      className="w-full h-1.5 bg-slate-200/80 rounded-lg appearance-none cursor-pointer accent-indigo-600 transition-all hover:bg-slate-300"
                    />
                  </div>
                  <p className="text-[10px] font-medium text-slate-400 mt-2.5 leading-relaxed">Filters predictions below threshold to maximize precision.</p>
                </div>
                
                <div className="pt-4 border-t border-slate-100/80 flex items-center justify-between">
                  <div className="flex flex-col gap-1">
                    <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5"><ShieldAlert className="w-3.5 h-3.5 text-rose-500" /> Auto-Redact PHI</span>
                    <span className="text-[10px] font-medium text-slate-400 italic">Scrub Age, Names, Dates from notes</span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer group">
                    <input type="checkbox" className="sr-only peer" checked={scrubPHI} onChange={(e) => setScrubPHI(e.target.checked)} />
                    <div className="w-[38px] h-5 bg-slate-200/80 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-gradient-to-r peer-checked:from-rose-500 peer-checked:to-red-500 group-hover:after:shadow-md"></div>
                  </label>
                </div>

                <div className="pt-4 border-t border-slate-100/80 flex items-center justify-between">
                   <div className="flex flex-col gap-1">
                    <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5"><Sparkles className="w-3.5 h-3.5 text-violet-500" /> AI Generated Synopsis</span>
                    <span className="text-[10px] font-medium text-slate-400 italic">Produce deep-learning narrative summary</span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer group">
                    <input type="checkbox" className="sr-only peer" checked={generateSummary} onChange={(e) => setGenerateSummary(e.target.checked)} />
                    <div className="w-[38px] h-5 bg-slate-200/80 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-gradient-to-r peer-checked:from-indigo-500 peer-checked:to-violet-500 group-hover:after:shadow-md"></div>
                  </label>
                </div>
             </div>
          </div>

        </div>

        {/* Right Column: Dashboard & Viewer (8 cols) */}
        {!results && !loading ? (
          <div className="col-span-12 lg:col-span-8 flex flex-col items-center justify-center p-12 bg-white/50 backdrop-blur-md rounded-3xl border border-slate-200/60 shadow-sm border-dashed min-h-[400px] lg:min-h-0 lg:h-[calc(100vh-8rem)] relative overflow-hidden group transition-all">
             <div className="absolute inset-0 bg-gradient-to-br from-indigo-50/30 to-slate-50/30 opacity-0 group-hover:opacity-100 transition-opacity duration-700"></div>
             <div className="p-6 bg-slate-100/50 rounded-full mb-6 group-hover:scale-110 transition-transform duration-500 shadow-inner">
               <Stethoscope className="w-16 h-16 text-slate-300/80 group-hover:text-indigo-400/60 transition-colors duration-500"/>
             </div>
             <h2 className="text-[1.35rem] font-black text-slate-700 mb-3 relative z-10 transition-colors group-hover:text-slate-800">Awaiting Clinical Data</h2>
             <p className="text-sm font-medium text-slate-500 max-w-md text-center leading-relaxed relative z-10">Load a clinical report into the left workspace and run the scanner. Our AI will seamlessly extract medical entities, detect negations, and map onto the UMLS ontology.</p>
          </div>
        ) : (
          <div className="col-span-12 lg:col-span-8 flex flex-col gap-6 min-h-0 lg:h-[calc(100vh-8rem)]">
            
            {/* KPI Cards Row */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 shrink-0">
              <div className="bg-white/80 backdrop-blur-sm p-4 lg:p-5 rounded-2xl border border-slate-200/60 shadow-sm flex flex-col justify-center relative overflow-hidden transition-all hover:shadow-md hover:-translate-y-0.5">
                 <div className="absolute -right-6 -top-6 w-20 h-20 bg-slate-50 rounded-full blur-2xl pointer-events-none"></div>
                 <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1 relative z-10">Extracted Nodes</span>
                 <span className="text-3xl font-black text-slate-800 relative z-10 tracking-tight">{metrics.total}</span>
              </div>
              <div className="bg-white/80 backdrop-blur-sm p-4 lg:p-5 rounded-2xl border border-emerald-100/60 shadow-sm flex flex-col justify-center relative overflow-hidden transition-all hover:shadow-md hover:-translate-y-0.5">
                 <div className="absolute -right-6 -top-6 w-20 h-20 bg-emerald-50/50 rounded-full blur-2xl pointer-events-none"></div>
                 <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1 relative z-10">Ontology Matches</span>
                 <span className="text-3xl font-black text-emerald-600 relative z-10 tracking-tight">{metrics.mapped}</span>
              </div>
              <div className="bg-white/80 backdrop-blur-sm p-4 lg:p-5 rounded-2xl border border-rose-100/60 shadow-sm flex flex-col justify-center relative overflow-hidden transition-all hover:shadow-md hover:-translate-y-0.5">
                 <div className="absolute -right-6 -top-6 w-20 h-20 bg-rose-50/50 rounded-full blur-2xl pointer-events-none"></div>
                 <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1 relative z-10">Negated findings</span>
                 <span className="text-3xl font-black text-rose-500 relative z-10 tracking-tight">{metrics.negated}</span>
              </div>
              <div className="bg-white/80 backdrop-blur-sm p-4 lg:p-5 rounded-2xl border border-indigo-100/60 shadow-sm flex flex-col justify-center relative overflow-hidden transition-all hover:shadow-md hover:-translate-y-0.5">
                 <div className="absolute -right-6 -top-6 w-20 h-20 bg-indigo-50/50 rounded-full blur-2xl pointer-events-none"></div>
                 <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1 relative z-10">Avg Confidence</span>
                 <span className="text-3xl font-black text-indigo-600 relative z-10 tracking-tight">{(metrics.avgConf * 100).toFixed(1)}%</span>
              </div>
            </div>

            {results?.summary && (
              <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-5 shadow-sm transform transition-all duration-500 ease-out hover:shadow-md shrink-0">
                 <div className="flex items-start gap-3">
                   <div className="bg-indigo-100 p-2 rounded-lg mt-0.5">
                     <Sparkles className="w-5 h-5 text-indigo-600 animate-pulse"/>
                   </div>
                   <div className="flex-1">
                      <h4 className="text-xs font-bold text-indigo-800 uppercase tracking-wider mb-1">AI Generated Clinical Summary</h4>
                      <p className="text-sm font-medium text-slate-800 leading-relaxed">{results.summary}</p>
                   </div>
                 </div>
              </div>
            )}

            {results?.verdict && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 shadow-sm transform transition-all duration-500 ease-out hover:shadow-md shrink-0 mt-4 outline outline-2 outline-offset-2 outline-emerald-300">
                 <div className="flex items-start gap-3">
                   <div className="bg-emerald-100 p-2 rounded-lg mt-0.5">
                     <ActivitySquare className="w-5 h-5 text-emerald-600" />
                   </div>
                   <div className="flex-1">
                      <h4 className="text-xs font-bold text-emerald-800 uppercase tracking-wider mb-1">Final Automated Verdict</h4>
                      <p className="text-sm font-medium text-emerald-900 leading-relaxed">{results.verdict}</p>
                   </div>
                 </div>
              </div>
            )}

            {/* Results Viewer Pane */}
            <div className="bg-white/80 backdrop-blur-sm rounded-2xl shadow-sm border border-slate-200/60 flex flex-col min-h-0 overflow-hidden relative">
               <div className="flex items-center justify-between border-b border-slate-200/60 bg-slate-50/50 px-6 pt-4 shrink-0 relative z-10">
                  <div className="flex gap-6">
                    {[
                      { id: 'annotated', label: 'Document View' },
                      { id: 'table', label: 'Data Table' },
                      { id: 'json', label: 'Raw Output' }
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id as any)}
                        className={`pb-3 text-sm font-bold transition-all border-b-[3px] ${
                          activeTab === tab.id
                            ? 'border-indigo-600 text-indigo-700' 
                            : 'border-transparent text-slate-400 hover:text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                  {results && (
                    <button onClick={downloadCSV} className="flex items-center gap-1.5 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100 bg-indigo-50 px-3 py-1.5 rounded-lg transition-colors mb-2 shadow-sm border border-indigo-100">
                      <Download className="w-3.5 h-3.5"/> Export CSV
                    </button>
                  )}
               </div>

               <div className="flex-1 overflow-y-auto p-4 lg:p-6 relative z-10 custom-scrollbar">
                  {/* View 1: Annotated Text */}
                  {activeTab === 'annotated' && (
                    <div className="text-slate-700 text-[1.05rem] leading-[2.8rem] p-8 bg-white border border-slate-100 rounded-xl shadow-inner break-words font-medium overflow-visible">
                      {renderHighlightedText()}
                    </div>
                  )}

                  {/* View 2: Structured Table */}
                  {activeTab === 'table' && (
                    <div className="overflow-x-auto rounded-xl border border-slate-200/80 shadow-sm bg-white">
                      <table className="w-full text-sm text-left">
                        <thead className="text-[10px] text-slate-500 uppercase bg-slate-50/80 border-b border-slate-200/80 tracking-wider">
                          <tr>
                            <th className="px-5 py-4 font-bold">Entity Mention</th>
                            <th className="px-5 py-4 font-bold">Assertion</th>
                            <th className="px-5 py-4 font-bold">UMLS ID</th>
                            <th className="px-5 py-4 font-bold">Standardized Name</th>
                            <th className="px-5 py-4 font-bold">Trust</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredEntities.map((ent, idx) => (
                            <tr key={idx} className="hover:bg-indigo-50/50 transition-colors group cursor-pointer">
                              <td className="px-5 py-4 font-semibold text-slate-800">{ent.text}</td>
                              <td className="px-5 py-4">
                                {ent.is_negated 
                                  ? <span className="bg-rose-50 text-rose-700 border border-rose-100 px-2.5 py-1 rounded-md text-[10px] font-bold flex items-center gap-1.5 w-max"><AlertCircle className="w-3 h-3"/> Absent</span>
                                  : <span className="bg-emerald-50 text-emerald-700 border border-emerald-100 px-2.5 py-1 rounded-md text-[10px] font-bold flex items-center gap-1.5 w-max"><CheckCircle2 className="w-3 h-3"/> Present</span>
                                }
                              </td>
                              <td className="px-5 py-4 font-mono text-[11px] font-bold text-indigo-500 bg-slate-50/50 group-hover:bg-indigo-50 transition-colors">{ent.normalized_id || '-'}</td>
                              <td className="px-5 py-4 font-medium text-slate-600">{ent.normalized_name || <span className="italic text-orange-400 text-[11px] font-semibold bg-orange-50 px-2 py-0.5 rounded border border-orange-100">Unmapped</span>}</td>
                              <td className="px-5 py-4 col-span-1">
                                 <div className="flex items-center gap-3">
                                     <div className="w-full bg-slate-100 rounded-full h-1.5 max-w-[60px]">
                                        <div className="bg-gradient-to-r from-indigo-500 to-violet-500 h-1.5 rounded-full" style={{width: `${ent.score*100}%`}}></div>
                                     </div>
                                     <span className="font-mono text-[10px] font-bold text-slate-500">{(ent.score * 100).toFixed(1)}%</span>
                                 </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {filteredEntities.length === 0 && <p className="text-center text-slate-500 py-12 font-medium">No entities met the selected cutoff threshold.</p>}
                    </div>
                  )}

                  {/* View 3: JSON Payload */}
                  {activeTab === 'json' && (
                    <div className="bg-slate-900 rounded-2xl p-5 overflow-auto h-[450px] shadow-inner custom-scrollbar relative">
                      <div className="sticky top-0 right-0 w-full flex justify-end">
                         <span className="text-[10px] font-bold text-indigo-300 bg-indigo-950/60 backdrop-blur px-2.5 py-1 rounded shadow text-xs">JSON OUTPUT</span>
                      </div>
                      <pre className="text-[11px] text-emerald-400 font-mono leading-relaxed mt-2">
                        {JSON.stringify({ ...results, entities: filteredEntities }, null, 2)}
                      </pre>
                    </div>
                  )}
               </div>
            </div>
          </div>
        )}
      </main>

      {/* AI Assistant Chat Drawer */}
      <div 
        className={`fixed inset-y-0 right-0 z-50 w-full max-w-md bg-white/95 backdrop-blur-2xl shadow-[-10px_0_30px_rgba(0,0,0,0.05)] border-l border-slate-200/80 transform transition-transform duration-[400ms] ease-out flex flex-col ${
          isChatOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between p-5 border-b border-slate-200/60 bg-gradient-to-r from-slate-50/50 to-indigo-50/30 overflow-hidden relative shrink-0">
          <div className="absolute -top-10 -right-10 w-40 h-40 bg-indigo-200/30 rounded-full blur-3xl pointer-events-none"></div>
          <div className="flex items-center gap-3 relative z-10">
            <span className="bg-gradient-to-br from-indigo-500 to-violet-600 p-2.5 rounded-xl shadow-md text-white">
               <Bot className="w-5 h-5"/>
            </span>
            <div>
              <h3 className="font-bold text-slate-800 text-[1.15rem] leading-none mb-1">Clinical Co-Pilot</h3>
              <p className="text-[10px] font-bold text-indigo-500 uppercase tracking-wider">Powered by Gemini</p>
            </div>
          </div>
          <button 
            onClick={() => setIsChatOpen(false)}
            className="p-2.5 hover:bg-slate-200/70 bg-white/60 rounded-full transition-all border border-slate-200/50 hover:shadow-sm relative z-10"
          >
            <X className="w-5 h-5 text-slate-600" />
          </button>
        </div>
        
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-5 space-y-6 bg-slate-50/30 custom-scrollbar relative">
           {chatMessages.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-center h-full text-slate-500 px-4">
                <div className="w-20 h-20 bg-white shadow-sm border border-slate-100 rounded-full flex items-center justify-center mb-5">
                   <Sparkles className="w-10 h-10 text-indigo-400"/>
                </div>
                <h4 className="text-base font-bold text-slate-700 mb-2">How can I assist?</h4>
                <p className="text-[13px] leading-relaxed">Ask questions regarding the clinical note, dive deeper into specific extracted entities, or generate a tailored summary.</p>
              </div>
           ) : (
              chatMessages.map((msg, idx) => (
                <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} animate-in slide-in-from-bottom-2 fade-in duration-300`}>
                  <div 
                    className={`max-w-[85%] p-4 rounded-2xl text-[14px] leading-relaxed shadow-sm ${
                      msg.role === 'user' 
                        ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white rounded-tr-sm'
                        : 'bg-white border border-slate-200 text-slate-800 rounded-tl-sm font-medium whitespace-pre-wrap'
                    }`}
                  >
                    {msg.content}
                  </div>
                </div>
              ))
           )}
           {isChatLoading && (
             <div className="flex justify-start animate-in fade-in zoom-in duration-300">
                 <div className="bg-white border border-slate-200 px-5 py-4 rounded-2xl rounded-tl-sm shadow-sm flex items-center gap-1.5">
                  <div className="w-2 h-2 bg-indigo-300 rounded-full animate-bounce"></div>
                  <div className="w-2 h-2 bg-indigo-300 rounded-full animate-bounce" style={{animationDelay: '0.15s'}}></div>
                  <div className="w-2 h-2 bg-indigo-300 rounded-full animate-bounce" style={{animationDelay: '0.3s'}}></div>
                </div>
             </div>
           )}
        </div>

        <div className="p-5 border-t border-slate-200/70 bg-white/80 backdrop-blur-sm shrink-0">
           <form 
             onSubmit={(e) => { e.preventDefault(); sendChatMessage(); }} 
             className="flex gap-3 relative"
           >
             <input 
                type="text" 
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask about the clinical context..."
                className="flex-1 px-4 py-3 bg-slate-50/50 border border-slate-300/80 rounded-2xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white text-[14px] shadow-inner transition-all h-[50px]"
             />
             <button 
                type="submit"
                disabled={!chatInput.trim() || isChatLoading}
                className="p-3.5 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white rounded-2xl disabled:opacity-50 transition-all shadow-md hover:shadow-lg disabled:transform-none flex-shrink-0 self-end disabled:grayscale"
             >
                <Send className="w-5 h-5"/>
             </button>
           </form>
        </div>
      </div>
    </div>
  );
}