"use client";

import React, { useMemo } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend
} from 'recharts';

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

interface VisualizationsProps {
  entities: Entity[];
}

const COLORS = ['#10b981', '#06b6d4', '#8b5cf6', '#f43f5e', '#f59e0b', '#e879f9', '#ec4899'];

export function Visualizations({ entities }: VisualizationsProps) {
  
  const confidenceData = useMemo(() => {
    const bins = { '< 0.7': 0, '0.7 - 0.8': 0, '0.8 - 0.9': 0, '0.9 - 1.0': 0 };
    entities.forEach(e => {
      if (e.score < 0.7) bins['< 0.7']++;
      else if (e.score < 0.8) bins['0.7 - 0.8']++;
      else if (e.score < 0.9) bins['0.8 - 0.9']++;
      else bins['0.9 - 1.0']++;
    });
    
    return [
      { name: '< 0.7', count: bins['< 0.7'] },
      { name: '0.7-0.8', count: bins['0.7 - 0.8'] },
      { name: '0.8-0.9', count: bins['0.8 - 0.9'] },
      { name: '0.9-1.0', count: bins['0.9 - 1.0'] }
    ];
  }, [entities]);

  const frequentEntitiesData = useMemo(() => {
    const counts: Record<string, number> = {};
    entities.forEach(e => {
      const name = e.normalized_name ? e.normalized_name : e.text.toLowerCase();
      counts[name] = (counts[name] || 0) + 1;
    });

    return Object.entries(counts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [entities]);
  
  const statusData = useMemo(() => {
    let activeMapped = 0;
    let negatedMapped = 0;
    let activeUnmapped = 0;
    let negatedUnmapped = 0;
    
    entities.forEach(e => {
      if (e.normalized_id) {
         if (e.is_negated) negatedMapped++;
         else activeMapped++;
      } else {
         if (e.is_negated) negatedUnmapped++;
         else activeUnmapped++;
      }
    });

    return [
      { name: 'ACTIVE (LINKED)', value: activeMapped },
      { name: 'NEGATED (LINKED)', value: negatedMapped },
      { name: 'ACTIVE (UNMAPPED)', value: activeUnmapped },
      { name: 'NEGATED (UNMAPPED)', value: negatedUnmapped },
    ].filter(i => i.value > 0);
  }, [entities]);

  if (!entities || entities.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center text-cyan-500/50 bg-slate-900/30 border border-slate-800 font-mono text-[10px] tracking-[0.2em] uppercase">
        Insufficient nodal data for visualization
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 p-2">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Graph 1 */}
        <div className="bg-[#0b1021] p-4 border border-slate-800 relative group overflow-hidden">
          <div className="absolute top-0 right-0 w-2 h-2 border-t border-r border-cyan-500/50"></div>
          <div className="absolute bottom-0 left-0 w-2 h-2 border-b border-l border-cyan-500/50"></div>
          <h3 className="font-mono text-[10px] text-cyan-500 uppercase tracking-[0.2em] mb-4 flex items-center gap-2">
            Top Detected Nodes
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={frequentEntitiesData}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="count"
                  stroke="none"
                >
                  {frequentEntitiesData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip 
                  formatter={(value: string | number | readonly (string | number)[] | undefined) => [`${value} REFS`, 'FREQ']}
                  contentStyle={{ borderRadius: '0', border: '1px solid rgba(6, 182, 212, 0.3)', backgroundColor: 'rgba(15, 23, 42, 0.95)', color: '#22d3ee', fontFamily: 'monospace', fontSize: '10px', textTransform: 'uppercase' }}
                  itemStyle={{ color: '#22d3ee' }}
                />
                <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontFamily: 'monospace', fontSize: '9px', textTransform: 'uppercase', color: '#94a3b8' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Graph 2 */}
        <div className="bg-[#0b1021] p-4 border border-slate-800 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-2 h-2 border-t border-r border-cyan-500/50"></div>
          <div className="absolute bottom-0 left-0 w-2 h-2 border-b border-l border-cyan-500/50"></div>
          <h3 className="font-mono text-[10px] text-cyan-500 uppercase tracking-[0.2em] mb-4 flex items-center gap-2">
            Node State Dist
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusData}
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  innerRadius={60}
                  dataKey="value"
                  stroke="none"
                >
                  {statusData.map((entry, index) => {
                    let color = '#475569';
                    if (entry.name === 'ACTIVE (LINKED)') color = '#10b981'; // Emerald
                    if (entry.name === 'NEGATED (LINKED)') color = '#064e3b'; // Dark Emerald
                    if (entry.name === 'ACTIVE (UNMAPPED)') color = '#0ea5e9'; // Cyan
                    if (entry.name === 'NEGATED (UNMAPPED)') color = '#0369a1'; // Dark Cyan
                    return <Cell key={`cell-${index}`} fill={color} />;
                  })}
                </Pie>
                <Tooltip 
                  formatter={(value: string | number | readonly (string | number)[] | undefined) => [`${value} UNITS`, 'COUNT']}
                  contentStyle={{ borderRadius: '0', border: '1px solid rgba(6, 182, 212, 0.3)', backgroundColor: 'rgba(15, 23, 42, 0.95)', color: '#22d3ee', fontFamily: 'monospace', fontSize: '10px', textTransform: 'uppercase' }}
                  itemStyle={{ color: '#22d3ee' }}
                />
                <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontFamily: 'monospace', fontSize: '9px', color: '#94a3b8' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

      </div>

      {/* Bottom Graph */}
      <div className="bg-[#0b1021] p-4 border border-slate-800 relative">
        <div className="absolute top-0 right-0 w-2 h-2 border-t border-r border-cyan-500/50"></div>
        <div className="absolute bottom-0 left-0 w-2 h-2 border-b border-l border-cyan-500/50"></div>
        <h3 className="font-mono text-[10px] text-cyan-500 uppercase tracking-[0.2em] mb-4 flex items-center gap-2">
            Confidence Matrix
        </h3>
         <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={confidenceData}>
                <CartesianGrid strokeDasharray="1 3" vertical={false} stroke="#1e293b" />
                <XAxis 
                  dataKey="name" 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fill: '#64748b', fontSize: 10, fontFamily: 'monospace' }} 
                  dy={10}
                />
                <YAxis 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fill: '#64748b', fontSize: 10, fontFamily: 'monospace' }}
                  allowDecimals={false}
                />
                <Tooltip 
                  cursor={{ fill: 'rgba(30, 41, 59, 0.5)' }}
                  contentStyle={{ borderRadius: '0', border: '1px solid rgba(6, 182, 212, 0.3)', backgroundColor: 'rgba(15, 23, 42, 0.95)', color: '#22d3ee', fontFamily: 'monospace', fontSize: '10px', textTransform: 'uppercase' }}
                  itemStyle={{ color: '#22d3ee' }}
                />
                <Bar 
                  dataKey="count" 
                  name="NODES" 
                  fill="#06b6d4" 
                  radius={[0, 0, 0, 0]} 
                  barSize={30}
                />
              </BarChart>
            </ResponsiveContainer>
         </div>
      </div>

    </div>
  );
}
