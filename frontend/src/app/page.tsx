"use client";

import { useState, useMemo, useRef, useEffect } from 'react';
import { useDropzone } from 'react-dropzone';
import { Activity, Download, UploadCloud, AlertCircle, CheckCircle2, Database, ShieldAlert, Sparkles, Send, X, Bot, Aperture, Fingerprint, Radar, Dna, FileSearch, HardDrive, Cpu, TerminalSquare, Settings, ActivitySquare } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

import { Visualizations } from './components/Visualizations';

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
    name: "C-14 ANGINA",
    text: "Patient is a 65-year-old male presenting with a history of unstable angina, coronary artery disease, and hypertension. He denies any recent myocardial infarction but complains of shortness of breath on exertion. Echocardiogram revealed left ventricular hypertrophy. He has no family history of diabetes mellitus."
  },
  {
    name: "0-XX ONCOLOGY",
    text: "The patient, a 54yo female, returns to clinic following surgery for breast cancer. She is currently undergoing chemotherapy and notes onset of severe peripheral neuropathy and chronic fatigue. Biopsy was negative for malignant melanoma. Plan to monitor for deep vein thrombosis."
  },
  {
    name: "L-90 ROUTINE",
    text: "A 40-year-old female presents for annual physical. Patient denies asthma, migraines, or severe chronic kidney disease. Currently smokes 1 pack a day and has mild hyperlipidemia. Family history is significant for stroke. She is advised on lifestyle modifications."
  }
];

export default function Home() {
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<NerResponse | null>(null);
  const [confidenceThreshold, setConfidenceThreshold] = useState(0.7);
  const [activeTab, setActiveTab] = useState<'annotated' | 'table' | 'visuals' | 'json'>('annotated');
  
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
      
      setChatMessages((prev) => [...prev, { role: 'model', content: data.reply || data.error || 'System fault.' }]);
    } catch (e) {
      console.error(e);
      setChatMessages((prev) => [...prev, { role: 'model', content: 'Uplink severed. AI Assistant offline.' }]);
    } finally {
      setIsChatLoading(false);
    }
  };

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
    link.setAttribute("download", "nexus_export.csv");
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
    }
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

    filteredEntities.forEach((entity) => {
      if (entity.start > lastIndex) {
        elements.push(
          <span key={`text-${entity.start}`}>{results.original_text.substring(lastIndex, entity.start)}</span>
        );
      }
      if (entity.start < lastIndex) return;
      
      let entityStyle = "border transition-all hover:ring-2 hover:ring-opacity-50 ";
      if (entity.normalized_id) {
        if (entity.is_negated) {
          entityStyle += "bg-emerald-900/40 border-emerald-500 text-emerald-100 line-through decoration-emerald-500 decoration-2 ring-1 ring-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.3)]";
        } else {
          entityStyle += "bg-cyan-900/40 border-cyan-400 text-cyan-50 shadow-[0_0_10px_rgba(34,211,238,0.3)]";
        }
      } else if (entity.is_negated) {
        entityStyle += "bg-rose-900/40 border-rose-500 text-rose-100 line-through decoration-rose-500 decoration-2 shadow-[0_0_10px_rgba(244,63,113,0.3)]";
      } else {
        entityStyle += "bg-fuchsia-900/40 border-fuchsia-400 text-fuchsia-50 shadow-[0_0_10px_rgba(232,121,249,0.3)]";
      }
        
      elements.push(
        <div key={`entity-${entity.start}`} className={`group relative inline-flex items-center mx-0.5 px-1.5 py-0.5 rounded-sm cursor-crosshair font-mono tracking-tight ${entityStyle}`}>
          <span>{results.original_text.substring(entity.start, entity.end)}</span>
          
          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-max max-w-sm p-4 bg-slate-900/95 backdrop-blur-xl rounded-none border border-cyan-500/50 shadow-[0_0_30px_rgba(34,211,238,0.2)] opacity-0 group-hover:opacity-100 transition-opacity z-[999] pointer-events-none text-left no-underline normal-case">
            <div className="absolute top-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-cyan-400 to-transparent"></div>
            <div className="flex flex-col gap-2 text-sm text-cyan-50">
              <div className="flex items-center justify-between border-b border-slate-700 pb-2 mb-1">
                <span className="font-mono text-xs text-cyan-400 flex items-center gap-1.5 uppercase tracking-wider">
                  <Database className="w-3.5 h-3.5"/> NODE DATA
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 bg-slate-800 border border-slate-700 text-cyan-300">CONF: {(entity.score).toFixed(3)}</span>
              </div>
              
              <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                <div className="flex flex-col">
                  <span className="text-[9px] text-slate-500 uppercase font-mono tracking-widest">Class</span>
                  <span className="font-mono text-cyan-200">{entity.label}</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[9px] text-slate-500 uppercase font-mono tracking-widest">State</span>
                  {entity.is_negated ? (
                    <span className="font-mono text-rose-400 flex items-center gap-1"><AlertCircle className="w-3 h-3"/> NEGATED</span>
                  ) : (
                    <span className="font-mono text-emerald-400 flex items-center gap-1"><CheckCircle2 className="w-3 h-3"/> ACTIVE</span>
                  )}
                </div>
              </div>

              {entity.normalized_id ? (
                <div className="bg-slate-800/80 p-2 border-l-2 border-cyan-500 mt-2">
                  <div className="flex flex-col mb-1">
                    <span className="text-[9px] text-slate-500 uppercase font-mono tracking-widest">Ontology ({entity.ontology})</span>
                    <span className="font-mono text-[10px] text-cyan-400">{entity.normalized_id}</span>
                  </div>
                  <div className="flex flex-col">
                    <span className="text-[9px] text-slate-500 uppercase font-mono tracking-widest">Canonical Node</span>
                    <span className="font-mono text-[11px] text-cyan-100 uppercase">{entity.normalized_name}</span>
                  </div>
                </div>
              ) : (
                <div className="bg-amber-900/30 p-2 mt-2 border border-amber-700/50 flex flex-col">
                  <span className="text-[9px] text-amber-500/80 uppercase font-mono tracking-widest mb-1">Ontology Link</span>
                  <span className="font-mono text-[10px] text-amber-400">UNMAPPED FRAGMENT</span>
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
    <div className="min-h-screen bg-[#050914] font-sans text-slate-200 flex flex-col selection:bg-cyan-900/50 selection:text-cyan-100 overflow-x-hidden">
      {/* Dynamic Background Pattern */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#1f2937_1px,transparent_1px),linear-gradient(to_bottom,#1f2937_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)] opacity-20"></div>
        <div className="absolute top-0 right-0 w-[40vw] h-[40vw] bg-cyan-900/10 rounded-full blur-[120px]"></div>
        <div className="absolute bottom-0 left-0 w-[40vw] h-[40vw] bg-violet-900/10 rounded-full blur-[120px]"></div>
      </div>

      {/* Cyber Header */}
      <header className="border-b border-slate-800/80 bg-[#050914]/80 backdrop-blur-xl sticky top-0 z-40">
        <div className={`max-w-[1800px] mx-auto px-6 h-16 flex items-center justify-between transition-all duration-500 ${isChatOpen ? 'lg:pr-[448px]' : ''}`}>
          <div className="flex items-center gap-4 group cursor-pointer">
            <div className="relative">
              <div className="absolute inset-0 bg-cyan-500/20 blur-md rounded-lg group-hover:bg-cyan-400/40 transition-colors"></div>
              <div className="p-2 border border-cyan-500/30 bg-slate-900 rounded-lg relative z-10">
                <Radar className="w-5 h-5 text-cyan-400 animate-[spin_4s_linear_infinite]" />
              </div>
            </div>
            <div>
              <h1 className="text-xl font-bold text-white leading-none tracking-tight flex items-center gap-2">
                NEXUS
                <span className="px-2 py-0.5 bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 text-[10px] tracking-widest font-mono rounded">v2.0</span>
              </h1>
              <p className="text-[10px] font-mono text-slate-500 uppercase tracking-[0.2em] mt-0.5">Clinical Parsing Engine</p>
            </div>
          </div>

          <div className="flex items-center gap-6">
            <div className="hidden md:flex items-center gap-6 text-[10px] font-mono text-slate-400 border-r border-slate-800/80 pr-6 uppercase tracking-wider">
              <span className="flex items-center gap-2"><div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_10px_rgba(16,185,129,0.8)]"></div> Systems Active</span>
              <span className="flex items-center gap-2"><Cpu className="w-3.5 h-3.5 text-cyan-500"/> Neural Link</span>
            </div>
            
            <button 
              onClick={() => setIsChatOpen(!isChatOpen)}
              className="flex items-center gap-2 px-4 py-2 bg-slate-900 border border-violet-500/30 hover:border-violet-400 text-violet-300 font-mono text-xs uppercase tracking-wider rounded-lg transition-all duration-300 hover:shadow-[0_0_15px_rgba(139,92,246,0.2)]"
            >
              <Bot className="w-4 h-4"/> Override AI
            </button>
          </div>
        </div>
      </header>

      {/* Main Terminal UI */}
      <main className={`flex-1 max-w-[1800px] w-full mx-auto p-4 lg:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 transition-all duration-500 relative z-10 ${isChatOpen ? 'lg:pr-[448px]' : ''}`}>
        
        {/* Left Console */}
        <div className="col-span-1 lg:col-span-4 flex flex-col gap-6 lg:h-[calc(100vh-8rem)]">
          {/* Editor Panel */}
          <div className="bg-[#0b1021] border border-slate-800 shadow-2xl flex flex-col relative overflow-hidden flex-1 group">
            {/* Corner accents */}
            <div className="absolute top-0 left-0 w-2 h-2 border-t-2 border-l-2 border-cyan-500/50"></div>
            <div className="absolute top-0 right-0 w-2 h-2 border-t-2 border-r-2 border-cyan-500/50"></div>
            <div className="absolute bottom-0 left-0 w-2 h-2 border-b-2 border-l-2 border-cyan-500/50"></div>
            <div className="absolute bottom-0 right-0 w-2 h-2 border-b-2 border-r-2 border-cyan-500/50"></div>
            
            <div className="bg-slate-900/80 border-b border-slate-800 px-4 py-2 flex items-center justify-between">
              <span className="font-mono text-[10px] text-cyan-500 flex items-center gap-2 tracking-widest"><TerminalSquare className="w-3.5 h-3.5"/> RAW_INPUT.SEQ</span>
              <span className="font-mono text-[10px] text-slate-500">BUFFER: {text.length} B</span>
            </div>

            <div className="p-4 flex-1 flex flex-col gap-4">
              <div className="flex flex-wrap gap-2">
                {DEMO_TEMPLATES.map((template, idx) => (
                  <button
                    key={idx}
                    onClick={() => setText(template.text)}
                    className="font-mono text-[9px] uppercase tracking-wider px-2 py-1 bg-slate-800/50 text-slate-400 hover:bg-cyan-900/30 hover:text-cyan-300 border border-slate-700/50 hover:border-cyan-500/30 transition-colors"
                  >
                    [{template.name}]
                  </button>
                ))}
              </div>

              <textarea
                className="flex-1 w-full bg-slate-950/50 border border-slate-800 focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/50 p-4 text-cyan-50 font-mono text-[13px] leading-relaxed resize-none custom-scrollbar uppercase outline-none placeholder:text-slate-600 transition-colors shadow-inner"
                placeholder="> INITIATE TEXT STREAM..."
                value={text}
                onChange={(e) => setText(e.target.value)}
                spellCheck="false"
              />

              <div {...getRootProps()} className="border border-dashed border-slate-700 bg-slate-900/30 hover:bg-slate-800/50 hover:border-cyan-500/30 transition-colors cursor-pointer p-4 flex items-center justify-center gap-3">
                <input {...getInputProps()} />
                <UploadCloud className="w-4 h-4 text-slate-500"/>
                <span className="font-mono text-[10px] uppercase tracking-widest text-slate-400">Mount Data File (.TXT)</span>
              </div>
            </div>
            
            <button
              className="mt-auto m-4 py-3 bg-cyan-600/10 border border-cyan-500/50 hover:bg-cyan-500/20 text-cyan-400 font-mono text-[11px] tracking-[0.2em] uppercase transition-all flex items-center justify-center gap-3 shadow-[0_0_15px_rgba(6,182,212,0.1)] hover:shadow-[0_0_20px_rgba(6,182,212,0.3)] disabled:opacity-50 disabled:cursor-not-allowed group/btn"
              onClick={analyzeText}
              disabled={loading || !text}
            >
              {loading ? (
                <><Aperture className="w-4 h-4 animate-spin"/> PROCESSING STREAM...</>
              ) : (
                <><Activity className="w-4 h-4"/> EXECUTE ANALYSIS</>
              )}
            </button>
          </div>

          {/* Config Panel */}
          <div className="bg-[#0b1021] border border-slate-800 shadow-2xl p-4 relative shrink-0">
             <div className="absolute top-0 right-0 p-2 opacity-20"><Settings className="w-20 h-20"/></div>
             <h3 className="font-mono text-[10px] text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2 border-b border-slate-800 pb-2">
                <HardDrive className="w-3.5 h-3.5 text-cyan-600"/> PROCESS PARAMETERS
             </h3>
             
             <div className="space-y-5 relative z-10">
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <label className="font-mono text-[10px] text-slate-300 uppercase tracking-wider">Confidence Gate</label>
                    <span className="font-mono text-[10px] text-cyan-400 bg-cyan-950 px-1.5 py-0.5 border border-cyan-900">{(confidenceThreshold).toFixed(2)}</span>
                  </div>
                  <input 
                    type="range" min="0.0" max="1.0" step="0.01" 
                    value={confidenceThreshold} 
                    onChange={(e) => setConfidenceThreshold(parseFloat(e.target.value))} 
                    className="w-full h-1 bg-slate-800 appearance-none cursor-pointer hover:bg-slate-700 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:bg-cyan-400 [&::-webkit-slider-thumb]:shadow-[0_0_10px_#22d3ee]"
                  />
                </div>
                
                <div className="flex items-center justify-between pt-2 border-t border-slate-800/50">
                  <div className="flex flex-col">
                    <span className="font-mono text-[10px] text-rose-400 flex items-center gap-1.5 tracking-wider"><ShieldAlert className="w-3 h-3" /> PHI SANITIZATION</span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input type="checkbox" className="sr-only peer" checked={scrubPHI} onChange={(e) => setScrubPHI(e.target.checked)} />
                    <div className="w-8 h-4 bg-slate-700 peer-focus:outline-none peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-slate-400 after:border-slate-300 after:rounded-none after:h-3 after:w-3.5 after:transition-all peer-checked:bg-rose-900 peer-checked:after:bg-rose-400 peer-checked:after:border-rose-400"></div>
                  </label>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-800/50">
                   <div className="flex flex-col">
                    <span className="font-mono text-[10px] text-violet-400 flex items-center gap-1.5 tracking-wider"><Sparkles className="w-3 h-3" /> NEURAL SUMMARY</span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input type="checkbox" className="sr-only peer" checked={generateSummary} onChange={(e) => setGenerateSummary(e.target.checked)} />
                    <div className="w-8 h-4 bg-slate-700 peer-focus:outline-none peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-slate-400 after:border-slate-300 after:rounded-none after:h-3 after:w-3.5 after:transition-all peer-checked:bg-violet-900 peer-checked:after:bg-violet-400 peer-checked:after:border-violet-400"></div>
                  </label>
                </div>
             </div>
          </div>
        </div>

        {/* Right HUD / Telemetry */}
        {!results && !loading ? (
          <div className="col-span-1 lg:col-span-8 bg-[#0b1021] border border-slate-800 flex flex-col items-center justify-center p-12 min-h-[400px] lg:h-[calc(100vh-8rem)] relative overflow-hidden group">
             <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,var(--tw-gradient-stops))] from-cyan-900/10 via-transparent to-transparent opacity-50 group-hover:opacity-100 transition-opacity duration-1000"></div>
             
             <div className="relative mb-6">
                <div className="w-24 h-24 border border-cyan-500/20 rounded-full animate-ping flex items-center justify-center absolute inset-0"></div>
                <div className="w-16 h-16 border border-cyan-500/40 rounded-full animate-[spin_3s_linear_infinite] flex items-center justify-center absolute inset-4"></div>
                <div className="p-6 bg-slate-900/80 rounded-full border border-cyan-500/30 z-10 relative shadow-[0_0_30px_rgba(34,211,238,0.1)]">
                  <Fingerprint className="w-12 h-12 text-cyan-500/60"/>
                </div>
             </div>
             
             <h2 className="font-mono text-lg text-cyan-400 tracking-[0.3em] uppercase mb-2">Awaiting Signal</h2>
             <div className="w-32 h-[1px] bg-gradient-to-r from-transparent via-cyan-500/50 to-transparent mb-4"></div>
             <p className="font-mono text-[10px] text-slate-500 max-w-md text-center leading-relaxed tracking-wider uppercase">
               SYSTEM IDLE. STANDBY FOR DOCUMENT UPLOAD AND NLP PARSING INITIALIZATION.
             </p>
          </div>
        ) : (
          <div className="col-span-1 lg:col-span-8 flex flex-col gap-6 lg:h-[calc(100vh-8rem)] min-h-0">
            
            {/* Top Telemetry Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 shrink-0">
              <div className="bg-[#0b1021] border-l-2 border-cyan-500 p-4 relative overflow-hidden border border-slate-800">
                 <div className="absolute right-0 bottom-0 opacity-10 pointer-events-none -mr-4 -mb-4"><FileSearch className="w-20 h-20 text-cyan-500"/></div>
                 <span className="font-mono text-[9px] text-slate-500 uppercase tracking-widest block mb-1">Entities Logged</span>
                 <span className="font-mono text-3xl text-cyan-100">{metrics.total}</span>
              </div>
              <div className="bg-[#0b1021] border-l-2 border-emerald-500 p-4 relative overflow-hidden border border-slate-800">
                 <div className="absolute right-0 bottom-0 opacity-10 pointer-events-none -mr-4 -mb-4"><Database className="w-20 h-20 text-emerald-500"/></div>
                 <span className="font-mono text-[9px] text-slate-500 uppercase tracking-widest block mb-1">UMLS Mapped</span>
                 <span className="font-mono text-3xl text-emerald-400">{metrics.mapped}</span>
              </div>
              <div className="bg-[#0b1021] border-l-2 border-rose-500 p-4 relative overflow-hidden border border-slate-800">
                 <div className="absolute right-0 bottom-0 opacity-10 pointer-events-none -mr-4 -mb-4"><AlertCircle className="w-20 h-20 text-rose-500"/></div>
                 <span className="font-mono text-[9px] text-slate-500 uppercase tracking-widest block mb-1">Negations</span>
                 <span className="font-mono text-3xl text-rose-400">{metrics.negated}</span>
              </div>
              <div className="bg-[#0b1021] border-l-2 border-violet-500 p-4 relative overflow-hidden border border-slate-800">
                 <div className="absolute right-0 bottom-0 opacity-10 pointer-events-none -mr-4 -mb-4"><Activity className="w-20 h-20 text-violet-500"/></div>
                 <span className="font-mono text-[9px] text-slate-500 uppercase tracking-widest block mb-1">Mean Trust</span>
                 <span className="font-mono text-3xl text-violet-300">{(metrics.avgConf * 100).toFixed(1)}%</span>
              </div>
            </div>

            {results?.summary && (
              <div className="bg-slate-900/50 border border-violet-500/30 p-4 flex gap-4 items-start shrink-0 relative overflow-hidden">
                 <div className="absolute top-0 left-0 w-1 h-full bg-violet-500"></div>
                 <Sparkles className="w-5 h-5 text-violet-400 shrink-0 mt-0.5 animate-pulse"/>
                 <div>
                    <h4 className="font-mono text-[10px] text-violet-400 uppercase tracking-[0.2em] mb-2">Generated Synopsis</h4>
                    <p className="font-mono text-xs text-slate-300 leading-relaxed uppercase">{results.summary}</p>
                 </div>
              </div>
            )}

            {results?.verdict && (
              <div className="bg-slate-900/50 border border-emerald-500/30 p-4 flex gap-4 items-start shrink-0 relative overflow-hidden">
                 <div className="absolute top-0 left-0 w-1 h-full bg-emerald-500"></div>
                 <ActivitySquare className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5"/>
                 <div>
                    <h4 className="font-mono text-[10px] text-emerald-400 uppercase tracking-[0.2em] mb-2">Compute Verdict</h4>
                    <p className="font-mono text-xs text-slate-300 leading-relaxed uppercase">{results.verdict}</p>
                 </div>
              </div>
            )}

            {/* Analysis Output Pane */}
            <div className="bg-[#0b1021] border border-slate-800 flex flex-col min-h-0 overflow-hidden flex-1 relative">
               {/* Cyber accents */}
               <div className="absolute top-0 left-0 w-3 h-3 border-t border-l border-cyan-500/50"></div>
               <div className="absolute top-0 right-0 w-3 h-3 border-t border-r border-cyan-500/50"></div>

               <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/50 px-4 pt-3 shrink-0">
                  <div className="flex gap-1">
                    {[
                      { id: 'annotated', label: 'TXT_SCAN' },
                      { id: 'table', label: 'DATA_MATRIX' },
                      { id: 'visuals', label: 'TELEMETRY' },
                      { id: 'json', label: 'RAW_DUMP' }
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id as "table" | "annotated" | "visuals" | "json")}
                        className={`px-4 py-2 font-mono text-[10px] tracking-widest transition-all ${
                          activeTab === tab.id
                            ? 'bg-cyan-500/10 text-cyan-300 border-t-2 border-cyan-500' 
                            : 'text-slate-500 hover:text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                  {results && (
                    <button onClick={downloadCSV} className="flex items-center gap-2 font-mono text-[9px] tracking-widest text-cyan-400 hover:text-cyan-200 bg-cyan-950/30 px-3 py-1.5 border border-cyan-900 transition-colors uppercase mb-2">
                      <Download className="w-3 h-3"/> EXPORT.CSV
                    </button>
                  )}
               </div>

               <div className="flex-1 overflow-y-auto relative p-4 lg:p-6 custom-scrollbar bg-[radial-gradient(ellipse_at_top_right,rgba(15,23,42,1),rgba(5,9,20,1))]">
                  
                  {/* View 1: Annotated */}
                  {activeTab === 'annotated' && (
                    <div className="text-slate-300 uppercase font-mono text-xs lg:text-[13px] leading-[2.5] tracking-wide break-words">
                      {renderHighlightedText()}
                    </div>
                  )}

                  {/* View 2: Table */}
                  {activeTab === 'table' && (
                    <div className="border border-slate-800 overflow-x-auto bg-slate-900/30">
                      <table className="w-full text-left border-collapse">
                        <thead className="font-mono text-[9px] text-cyan-600 uppercase tracking-[0.2em] bg-slate-900 border-b border-slate-800">
                          <tr>
                            <th className="px-4 py-3 font-normal">Mention</th>
                            <th className="px-4 py-3 font-normal">State</th>
                            <th className="px-4 py-3 font-normal">ID Code</th>
                            <th className="px-4 py-3 font-normal">Canonical Node</th>
                            <th className="px-4 py-3 font-normal">Conf</th>
                          </tr>
                        </thead>
                        <tbody className="font-mono text-[10px] uppercase divide-y divide-slate-800/50">
                          {filteredEntities.map((ent, idx) => (
                            <tr key={idx} className="hover:bg-cyan-900/20 transition-colors group cursor-crosshair">
                              <td className="px-4 py-3 text-slate-300">{ent.text}</td>
                              <td className="px-4 py-3">
                                {ent.is_negated 
                                  ? <span className="text-rose-500">NEGATED</span>
                                  : <span className="text-emerald-500">ACTIVE</span>
                                }
                              </td>
                              <td className="px-4 py-3 text-cyan-500/80">{ent.normalized_id || '---'}</td>
                              <td className="px-4 py-3 text-cyan-100">{ent.normalized_name || <span className="text-amber-500/70">UNMAPPED</span>}</td>
                              <td className="px-4 py-3 text-slate-500">
                                <div className="flex items-center gap-2">
                                  <div className="w-8 h-[2px] bg-slate-800">
                                    <div className="h-full bg-cyan-500 shadow-[0_0_5px_#06b6d4] transition-all duration-500" style={{"width": `${ent.score*100}%`} as React.CSSProperties}></div>
                                  </div>
                                  {(ent.score).toFixed(3)}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {filteredEntities.length === 0 && <div className="p-8 text-center font-mono text-[10px] text-slate-500 uppercase tracking-widest">No nodes meet filter criteria.</div>}
                    </div>
                  )}

                  {/* View 3: Visuals */}
                  {activeTab === 'visuals' && (
                    <Visualizations entities={filteredEntities} />
                  )}

                  {/* View 4: JSON */}
                  {activeTab === 'json' && (
                    <div className="bg-[#030612] border border-slate-800 p-4 h-[400px] overflow-auto custom-scrollbar">
                      <pre className="font-mono text-[10px] text-cyan-600/80 leading-relaxed uppercase">
                        {JSON.stringify({ ...results, entities: filteredEntities }, null, 2)}
                      </pre>
                    </div>
                  )}
               </div>
            </div>
          </div>
        )}
      </main>

      {/* Cyber Chat Drawer */}
      <AnimatePresence>
      {isChatOpen && (
        <motion.div 
          initial={{ x: '100%', opacity: 0.5 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: '100%', opacity: 0 }}
          transition={{ type: 'spring', bounce: 0, duration: 0.4 }}
          className="fixed inset-y-0 right-0 z-50 w-full max-w-[448px] bg-[#0b1021]/95 backdrop-blur-2xl border-l border-slate-800 shadow-[-20px_0_50px_rgba(0,0,0,0.5)] flex flex-col"
        >
          <div className="absolute top-0 right-0 w-full h-[1px] bg-gradient-to-r from-transparent via-violet-500/50 to-transparent"></div>
          
          <div className="flex items-center justify-between p-4 border-b border-slate-800/80 bg-slate-900/50 shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-2 border border-violet-500/30 bg-violet-900/20 text-violet-400">
                <Bot className="w-4 h-4"/>
              </div>
              <div>
                <h3 className="font-mono text-[13px] font-bold text-white tracking-[0.2em] leading-none mb-1 uppercase">A.I. OVERRIDE</h3>
                <p className="text-[9px] font-mono text-violet-500/80 uppercase tracking-widest">Model: Gemini Flash</p>
              </div>
            </div>
            <button 
              title="Close Chat"
              onClick={() => setIsChatOpen(false)}
              className="p-2 bg-slate-900 hover:bg-rose-950/30 text-slate-500 hover:text-rose-400 border border-slate-800 hover:border-rose-900/50 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-6 bg-[url('https://www.transparenttextures.com/patterns/dark-matter.png')] custom-scrollbar">
             {chatMessages.length === 0 ? (
                <div className="flex flex-col items-center justify-center text-center h-full text-slate-500 px-4">
                  <Dna className="w-8 h-8 text-violet-500/40 mb-4 animate-[spin_10s_linear_infinite]" />
                  <p className="font-mono text-[10px] uppercase tracking-[0.2em] leading-relaxed max-w-[80%]">Initiate dialogue to query the active clinical dataset.</p>
                </div>
             ) : (
                chatMessages.map((msg, idx) => (
                  <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div 
                      className={`max-w-[90%] p-3 font-mono text-[10px] leading-[1.6] uppercase border ${
                        msg.role === 'user' 
                          ? 'bg-violet-900/10 border-violet-500/30 text-violet-100 shadow-[0_0_10px_rgba(139,92,246,0.1)]'
                          : 'bg-slate-900/80 border-slate-700 text-cyan-50'
                      }`}
                    >
                      <div className="text-[8px] tracking-[0.3em] mb-1.5 opacity-50">{msg.role === 'user' ? 'GUEST_USER' : 'SYSTEM_NODE'}</div>
                      <span className="whitespace-pre-wrap block">{msg.content}</span>
                    </div>
                  </div>
                ))
             )}
             {isChatLoading && (
               <div className="flex justify-start">
                   <div className="bg-slate-900 border border-slate-700 p-3 flex items-center gap-2">
                    <span className="font-mono text-[9px] text-cyan-500 uppercase tracking-widest">AWAITING_RESPONSE</span>
                    <div className="flex gap-1">
                      <div className="w-1 h-3 bg-cyan-500 animate-pulse"></div>
                      <div className="w-1 h-3 bg-cyan-500 animate-pulse delay-75"></div>
                      <div className="w-1 h-3 bg-cyan-500 animate-pulse delay-150"></div>
                    </div>
                  </div>
               </div>
             )}
          </div>

          <div className="p-4 border-t border-slate-800 bg-slate-900/80 shrink-0">
             <form 
               onSubmit={(e) => { e.preventDefault(); sendChatMessage(); }} 
               className="flex gap-0 border border-slate-700 focus-within:border-violet-500/50 transition-colors bg-[#050914]"
             >
               <input 
                  type="text" 
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="> ENCODE DIRECTIVE..."
                  className="flex-1 px-4 py-3 bg-transparent font-mono text-[11px] text-cyan-50 uppercase placeholder:text-slate-600 focus:outline-none"
                  spellCheck="false"
               />
               <button 
                  title="Send Message"
                  type="submit"
                  disabled={!chatInput.trim() || isChatLoading}
                  className="px-4 border-l border-slate-700 bg-slate-900 hover:bg-violet-900/30 hover:text-violet-300 text-slate-500 disabled:opacity-50 transition-colors"
               >
                  <Send className="w-4 h-4"/>
               </button>
             </form>
          </div>
        </motion.div>
      )}
      </AnimatePresence>

      <style dangerouslySetInnerHTML={{__html: `
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
          height: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: rgba(15, 23, 42, 0.5);
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(6, 182, 212, 0.2);
          border: 1px solid rgba(6, 182, 212, 0.1);
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(6, 182, 212, 0.4);
        }
      `}} />
    </div>
  );
}