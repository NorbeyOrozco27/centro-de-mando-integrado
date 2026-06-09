import React, { useState, useMemo, useCallback } from 'react';
import { Search, ChevronRight, CheckCircle2, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { ScheduleTable } from '../types';
import { cn } from '../lib/utils';

interface TableComboboxProps {
  tables: ScheduleTable[];
  value: string;
  onChange: (value: string) => void;
  excludeIds?: string[];
  placeholder?: string;
  onClear?: () => void;
}

export const TableCombobox = React.memo(({ 
  tables, 
  value, 
  onChange, 
  excludeIds = [],
  placeholder = "Seleccionar Tabla...",
  onClear
}: TableComboboxProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [activeZone, setActiveZone] = useState<string | null>(null);

  const selectedTable = useMemo(() => tables.find(t => t.id === value), [tables, value]);

  const allPossibleZones = useMemo(() => {
    const zones = new Set<string>();
    tables.forEach(t => {
      if (t.zona) zones.add(t.zona);
    });
    return Array.from(zones).sort();
  }, [tables]);

  const filteredTables = useMemo(() => {
    return tables
      .filter(t => !excludeIds.includes(t.id || ''))
      .filter(t => {
        const matchesSearch = (
          (t.numero_tabla || '').toLowerCase().includes(search.toLowerCase()) ||
          (t.zona || '').toLowerCase().includes(search.toLowerCase()) ||
          (t.descripcion || '').toLowerCase().includes(search.toLowerCase())
        );
        const matchesZone = !activeZone || t.zona === activeZone;
        return matchesSearch && matchesZone;
      });
  }, [tables, search, excludeIds, activeZone]);

  const grouped = useMemo(() => {
    const groups: Record<string, ScheduleTable[]> = {};
    filteredTables.forEach(t => {
      const zone = t.zona || 'GENERAL';
      if (!groups[zone]) groups[zone] = [];
      groups[zone].push(t);
    });
    return groups;
  }, [filteredTables]);

  const sortedZones = useMemo(() => Object.keys(grouped).sort(), [grouped]);

  return (
    <div className="relative w-full">
      <div 
        className={cn(
          "flex items-center justify-between w-full bg-slate-900 border-2 border-slate-800 rounded-xl px-3 py-2 cursor-pointer transition-all hover:bg-slate-800 focus:outline-none focus:border-blue-500/50",
          isOpen && "border-blue-500/50 ring-2 ring-blue-500/10"
        )}
        onClick={() => setIsOpen(true)}
      >
        <span className={cn("truncate text-[11px]", !selectedTable ? "text-slate-500" : "text-white font-black")}>
          {selectedTable ? `${selectedTable.zona} » ${selectedTable.numero_tabla}` : placeholder}
        </span>
        <div className="flex items-center gap-1.5">
          {selectedTable && onClear && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onClear();
              }}
              className="p-1 hover:bg-slate-700 rounded-full text-slate-500 hover:text-red-400 transition-colors"
            >
              <X className="w-3 h-3" />
            </button>
          )}
          <ChevronRight className={cn("w-4 h-4 transition-transform shrink-0 text-slate-500", isOpen ? "rotate-90 text-blue-400" : "")} />
        </div>
      </div>

      <AnimatePresence>
        {isOpen && (
          <>
            <div className="fixed inset-0 z-[60]" onClick={() => setIsOpen(false)} />
            <motion.div 
              initial={{ opacity: 0, y: 4, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 4, scale: 0.95 }}
              className="absolute left-0 right-0 top-full mt-2 bg-slate-900 border-2 border-slate-800 rounded-2xl shadow-2xl z-[70] overflow-hidden"
            >
              <div className="p-3 border-b border-slate-800 bg-slate-950/50 space-y-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest">Filtrar por Zona</span>
                    {activeZone && (
                      <button 
                        onClick={(e) => { e.stopPropagation(); setActiveZone(null); }}
                        className="text-[9px] font-black text-blue-400 hover:text-blue-300 transition-colors"
                      >
                        RESTRABLECER
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 xs:grid-cols-3 gap-1">
                    <button
                      onClick={(e) => { e.stopPropagation(); setActiveZone(null); }}
                      className={cn(
                        "px-2 py-1.5 rounded text-[9px] font-black uppercase transition-all border text-center",
                        !activeZone 
                          ? "bg-blue-500/20 border-blue-500/50 text-blue-400 shadow-[0_0_10px_rgba(59,130,246,0.1)]" 
                          : "bg-slate-800/50 border-slate-700/50 text-slate-400 hover:border-slate-600"
                      )}
                    >
                      TODAS
                    </button>
                    {allPossibleZones.map(zone => (
                      <button
                        key={zone}
                        onClick={(e) => { e.stopPropagation(); setActiveZone(zone); }}
                        className={cn(
                          "px-2 py-1.5 rounded text-[9px] font-black uppercase transition-all border text-center truncate",
                          activeZone === zone 
                            ? "bg-amber-500/20 border-amber-500/50 text-amber-400 shadow-[0_0_10px_rgba(245,158,11,0.1)]" 
                            : "bg-slate-800/50 border-slate-700/50 text-slate-400 hover:border-slate-600"
                        )}
                        title={zone}
                      >
                        {zone.split('_')[0]}
                      </button>
                    ))}
                  </div>
                </div>
                
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input 
                    autoFocus
                    type="text" 
                    placeholder="Escribe para buscar tabla..."
                    className="w-full bg-slate-900 border-2 border-slate-800 text-white text-xs py-2 pl-9 pr-8 rounded-xl outline-none focus:border-blue-500/30 transition-all"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                  />
                  {search && (
                    <button 
                      onClick={(e) => { e.stopPropagation(); setSearch(''); }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 hover:bg-slate-800 rounded-md text-slate-500"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              <div className="max-h-[350px] overflow-y-auto p-2 space-y-4 thin-scrollbar">
                {sortedZones.map(zone => (
                  <div key={zone} className="space-y-1.5">
                    <div className="flex items-center gap-2 px-2 py-2">
                      <div className="h-[1px] flex-1 bg-slate-800"></div>
                      <span className="text-[9px] font-black text-amber-500 uppercase tracking-widest whitespace-nowrap bg-amber-500/5 px-2 py-0.5 rounded border border-amber-500/10">
                        {zone}
                      </span>
                      <div className="h-[1px] flex-1 bg-slate-800"></div>
                    </div>
                    <div className="grid grid-cols-1 gap-0.5">
                      {grouped[zone].sort((a,b) => (a.numero_tabla||'').localeCompare(b.numero_tabla||'', undefined, {numeric: true})).map((t) => (
                        <button
                          key={t.id}
                          className={cn(
                            "w-full text-left px-3 py-2 rounded-lg text-xs transition-all flex items-center justify-between group border",
                            value === t.id 
                              ? "bg-blue-600 border-blue-400 text-white font-black" 
                              : "bg-slate-900/30 border-transparent text-slate-400 hover:border-slate-700 hover:text-white hover:bg-slate-800"
                          )}
                          onClick={(e) => {
                            e.stopPropagation();
                            onChange(t.id || '');
                            setIsOpen(false);
                            setSearch('');
                          }}
                        >
                          <div className="flex items-center gap-2">
                            <div className={cn(
                              "w-6 h-6 rounded flex items-center justify-center font-black text-[10px]",
                              value === t.id ? "bg-white/20 text-white" : "bg-slate-800 text-slate-500"
                            )}>
                              {t.numero_tabla || 'S/N'}
                            </div>
                            <div className="flex flex-col">
                              <span className="font-black text-xs group-hover:text-amber-400 transition-colors leading-none mb-0.5">
                                {t.zona} » {t.numero_tabla}
                              </span>
                              <span className="text-[8px] uppercase tracking-tighter opacity-70 font-bold">{t.descripcion}</span>
                            </div>
                          </div>
                          {value === t.id && <CheckCircle2 className="w-3 h-3 text-white" />}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                {sortedZones.length === 0 && search && (
                  <div className="text-center py-8">
                    <p className="text-slate-600 text-[10px] font-black uppercase tracking-widest">Sin resultados para "{search}"</p>
                  </div>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
});
