import React, { useState, useMemo } from 'react';
import { Search, ChevronRight, CheckCircle2, X, Bus } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Vehicle } from '../types';
import { cn } from '../lib/utils';

interface VehicleComboboxProps {
  vehicles: Vehicle[];
  value: string;
  onChange: (value: string) => void;
  excludeIds?: string[];
  placeholder?: string;
  onClear?: () => void;
  disabled?: boolean;
}

export const VehicleCombobox = React.memo(({ 
  vehicles, 
  value, 
  onChange, 
  excludeIds = [],
  placeholder = "Sel. Móvil...",
  onClear,
  disabled
}: VehicleComboboxProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');

  const selectedVehicle = useMemo(() => vehicles.find(v => v.id === value), [vehicles, value]);

  const filteredVehicles = useMemo(() => {
    return vehicles
      .filter(v => !excludeIds.includes(v.id || ''))
      .filter(v => 
        (v.numero_interno || '').toLowerCase().includes(search.toLowerCase()) ||
        (v.placa || '').toLowerCase().includes(search.toLowerCase())
      );
  }, [vehicles, search, excludeIds]);

  if (disabled && !selectedVehicle) {
    return (
      <div className="w-full bg-slate-900/50 border border-slate-800 rounded px-2 py-1 text-slate-600 text-[10px] font-black italic">
        {placeholder}
      </div>
    );
  }

  if (disabled) {
    return (
       <div className="w-full bg-slate-900/50 border border-slate-700 rounded px-2 py-1 text-white text-[10px] font-black flex items-center gap-1.5 opacity-70">
        <Bus className="w-3 h-3 text-blue-400" />
        {selectedVehicle.numero_interno}
      </div>
    );
  }

  return (
    <div className="relative w-full">
      <div 
        className={cn(
          "flex items-center justify-between w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 cursor-pointer transition-all hover:bg-slate-800 focus:outline-none",
          isOpen && "border-blue-500/50 ring-1 ring-blue-500/10"
        )}
        onClick={() => setIsOpen(true)}
      >
        <span className={cn("truncate text-[10px]", !selectedVehicle ? "text-slate-500" : "text-white font-black")}>
          {selectedVehicle ? selectedVehicle.numero_interno : placeholder}
        </span>
        <div className="flex items-center gap-1">
          {selectedVehicle && onClear && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onClear();
              }}
              className="p-0.5 hover:bg-slate-700 rounded-full text-slate-500 hover:text-red-400 transition-colors"
            >
              <X className="w-2.5 h-2.5" />
            </button>
          )}
          <ChevronRight className={cn("w-3 h-3 transition-transform shrink-0 text-slate-500", isOpen ? "rotate-90 text-blue-400" : "")} />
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
              className="absolute left-0 right-0 top-full mt-1 bg-slate-900 border border-slate-700 rounded shadow-2xl z-[70] overflow-hidden min-w-[120px]"
            >
              <div className="p-2 border-b border-slate-800 bg-slate-950/50">
                <div className="relative">
                  <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-500" />
                  <input 
                    autoFocus
                    type="text" 
                    placeholder="Buscar móvil..."
                    className="w-full bg-slate-900 border-none text-white text-[10px] py-1 pl-6 pr-6 rounded outline-none focus:ring-1 focus:ring-blue-500/50"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                  />
                </div>
              </div>

              <div className="max-h-[200px] overflow-y-auto p-1 space-y-0.5 thin-scrollbar">
                {filteredVehicles.sort((a,b) => (a.numero_interno||'').localeCompare(b.numero_interno||'', undefined, {numeric: true})).map((v) => (
                  <button
                    key={v.id}
                    className={cn(
                      "w-full text-left px-2 py-1.5 rounded text-[10px] transition-all flex items-center justify-between group",
                      value === v.id 
                        ? "bg-blue-600 text-white font-black" 
                        : "text-slate-400 hover:text-white hover:bg-slate-800"
                    )}
                    onClick={(e) => {
                      e.stopPropagation();
                      onChange(v.id || '');
                      setIsOpen(false);
                      setSearch('');
                    }}
                  >
                    <div className="flex items-center gap-1.5">
                      <Bus className={cn("w-3 h-3", value === v.id ? "text-white" : "text-slate-500")} />
                      <span>{v.numero_interno}</span>
                      {v.placa && <span className="text-[8px] opacity-50 uppercase">{v.placa}</span>}
                    </div>
                    {value === v.id && <CheckCircle2 className="w-2.5 h-2.5 text-white" />}
                  </button>
                ))}
                {filteredVehicles.length === 0 && (
                  <div className="text-center py-4">
                    <p className="text-slate-600 text-[9px] font-black uppercase">Sin resultados</p>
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
