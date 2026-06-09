import React, { useState, useEffect, useMemo } from 'react';
import { 
  X, 
  RefreshCw, 
  Bus, 
  Clock, 
  CheckCircle2, 
  AlertTriangle, 
  ChevronRight,
  Filter,
  Save,
  Trash2,
  Plus
} from 'lucide-react';
import { format, parse, addMinutes, isWithinInterval } from 'date-fns';
import { cn, compareTimes } from '../lib/utils';
import { DailyOperation, Vehicle, ScheduleTable } from '../types';
import { toast } from 'sonner';

interface ReparticionTiemposProps {
  isOpen: boolean;
  onClose: () => void;
  operations: any[];
  vehicles: Vehicle[];
  tables: ScheduleTable[];
  onApply: (updatedOps: any[]) => void;
}

const COMODINES = new Set(['1111', '2222', '333', '444', '555', '666', '777', '888', '999']);
const ESCALONES = [5, 6, 7, 8, 9, 10, 12, 15, 20, 30];
const PROG: Record<number, number> = {
  5: 6, 6: 7, 7: 8, 8: 9, 9: 10, 10: 12, 12: 15, 15: 20, 20: 30, 30: 30
};

export const ReparticionTiempos: React.FC<ReparticionTiemposProps> = ({
  isOpen,
  onClose,
  operations,
  vehicles,
  tables,
  onApply
}) => {
  const [repTurnosOriginales, setRepTurnosOriginales] = useState<any[]>([]);
  const [repTurnosFiltrados, setRepTurnosFiltrados] = useState<any[]>([]);
  const [filterOrigen, setFilterOrigen] = useState('');
  const [filterDestino, setFilterDestino] = useState('');
  const [filterHoraInicio, setFilterHoraInicio] = useState('00:00');
  const [filterHoraFin, setFilterHoraFin] = useState('23:59');
  const [showCalculoModal, setShowCalculoModal] = useState(false);
  const [calcStartTime, setCalcStartTime] = useState('06:00');
  const [calcEndTime, setCalcEndTime] = useState('08:00');
  const [selectedEscalon, setSelectedEscalon] = useState<number>(8);

  // Inicialización
  useEffect(() => {
    if (isOpen && operations.length > 0) {
      const data = operations
        .filter(op => {
          const via = op.schedule?.via?.toLowerCase() || '';
          const ruta = op.schedule?.ruta?.toLowerCase() || '';
          return !via.includes('pontezuela') && !ruta.includes('vans');
        })
        .map(op => ({
          ...op,
          isComodin: COMODINES.has(op.vehicle?.numero_interno || ''),
          quitado: false,
          horaRecalculada: false,
          new_time: null
        }));
      setRepTurnosOriginales(data);
    }
  }, [isOpen, operations]);

  // Filtrado visual
  useEffect(() => {
    let filtered = [...repTurnosOriginales];
    if (filterOrigen) filtered = filtered.filter(t => t.schedule?.origen === filterOrigen);
    if (filterDestino) filtered = filtered.filter(t => t.schedule?.destino === filterDestino);
    
    // Filtro por hora
    filtered = filtered.filter(t => {
      const h = t.schedule?.hora || '00:00';
      return h >= filterHoraInicio && h <= filterHoraFin;
    });

    setRepTurnosFiltrados(filtered.sort((a, b) => compareTimes(a.schedule?.hora || '', b.schedule?.hora || '')));
  }, [repTurnosOriginales, filterOrigen, filterDestino, filterHoraInicio, filterHoraFin]);

  const toggleQuitarTurno = (id: string) => {
    setRepTurnosOriginales(prev => prev.map(t => 
      t.id === id ? { ...t, quitado: !t.quitado, status: !t.quitado ? 'CANCELADO' : 'OPERATIVO' } : t
    ));
  };

  const ejecutarCalculo = () => {
    const start = parse(calcStartTime, 'HH:mm', new Date());
    const end = parse(calcEndTime, 'HH:mm', new Date());

    // Los comodines se retiran automáticamente del cálculo
    const busesReales = repTurnosOriginales.filter(t => {
      const h = parse(t.schedule?.hora || '00:00', 'HH:mm', new Date());
      return isWithinInterval(h, { start, end }) && !t.quitado && !t.isComodin;
    });

    if (busesReales.length === 0) {
      toast.error('No hay buses reales en el rango seleccionado');
      return;
    }

    // 2. Agrupar por ruta (Origen-Destino) para calcular frecuencias
    const rutas = Array.from(new Set(busesReales.map(b => `${b.schedule?.origen}-${b.schedule?.destino}`)));
    
    let nuevosTurnos = [...repTurnosOriginales];

    rutas.forEach(rutaKey => {
      const [origen, destino] = rutaKey.split('-');
      const busesRuta = busesReales.filter(b => b.schedule?.origen === origen && b.schedule?.destino === destino);
      
      const origenUpper = origen.toUpperCase();
      const destinoUpper = destino.toUpperCase();
      const isSur = origenUpper.includes('SUR') || destinoUpper.includes('SUR');
      const isNorte = origenUpper.includes('NORTE') || destinoUpper.includes('NORTE');
      const isFija = isSur || isNorte;

      let slots: string[] = [];

      if (isFija) {
        // Generar slots con minutos fijos según normatividad
        const startHour = parseInt(calcStartTime.split(':')[0]);
        const endHour = parseInt(calcEndTime.split(':')[0]);
        
        for (let h = startHour; h <= endHour; h++) {
          const hStr = h.toString().padStart(2, '0');
          
          if (isSur) {
            // SUR: sale en los minutos :10, :30, :50 de cada hora
            [10, 30, 50].forEach(min => {
              const timeStr = `${hStr}:${min.toString().padStart(2, '0')}`;
              if (timeStr >= calcStartTime && timeStr <= calcEndTime) {
                slots.push(timeStr);
              }
            });
          } else if (isNorte) {
            // NORTE: sale en los minutos :00, :20, :40 de cada hora
            // Excepción: entre 05:00 y 06:00 sale cada 10 min (:00, :10, :20, :30, :40, :50)
            const is0506 = h === 5;
            const minutes = is0506 ? [0, 10, 20, 30, 40, 50] : [0, 20, 40];
            minutes.forEach(min => {
              const timeStr = `${hStr}:${min.toString().padStart(2, '0')}`;
              if (timeStr >= calcStartTime && timeStr <= calcEndTime) {
                slots.push(timeStr);
              }
            });
          }
        }
      } else {
        const sortedBuses = [...busesRuta].sort((a, b) => compareTimes(a.schedule.hora, b.schedule.hora));
        const anclaInicio = sortedBuses[0].schedule.hora;
        const anclaFin = sortedBuses[sortedBuses.length - 1].schedule.hora;
        const rangoMinutos = diffMinutes(anclaInicio, anclaFin);
        const numBuses = sortedBuses.length;

        // Encontrar el escalón seleccionado por el usuario
        const escalon = selectedEscalon;
        
        // Calcular cuántos slots caben entre las anclas
        const slotsDisponibles = Math.floor(rangoMinutos / escalon) + 1;

        if (slotsDisponibles >= numBuses) {
          // Caben todos — anclar primero y último, distribuir el medio
          slots.push(anclaInicio);
          for (let i = 1; i < numBuses - 1; i++) {
            const mins = diffMinutes('00:00', anclaInicio) + escalon * i;
            const h = Math.floor(mins / 60);
            const m = mins % 60;
            slots.push(`${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`);
          }
          slots.push(anclaFin);
        } else {
          // No caben todos — anclar primero y último, distribuir los que quepan
          const busesQueCaben = slotsDisponibles;
          slots.push(anclaInicio);
          for (let i = 1; i < busesQueCaben - 1; i++) {
            const totalMins = diffMinutes('00:00', anclaInicio) + escalon * i;
            const h = Math.floor(totalMins / 60);
            const m = totalMins % 60;
            slots.push(`${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`);
          }
          slots.push(anclaFin);
          // Los buses sobrantes se marcan sin slot
          const sobrantes = numBuses - busesQueCaben;
          toast.warning(`${sobrantes} bus(es) sin slot a ${escalon} min — quedan marcados`);
        }
      }

      // Resolver embotellamientos
      const finalSlots = resolveMaxGap(slots, busesRuta.length);

      // Asignar a los buses
      const sortedBusesRuta = [...busesRuta].sort((a, b) => compareTimes(a.schedule.hora, b.schedule.hora));
      sortedBusesRuta.forEach((bus, idx) => {
        nuevosTurnos = nuevosTurnos.map(t => 
          t.id === bus.id ? { ...t, new_time: finalSlots[idx], horaRecalculada: true } : t
        );
      });
    });

    setRepTurnosOriginales(nuevosTurnos);
    setShowCalculoModal(false);
    toast.success('Cálculo de repartición completado');
  };

  const resolveMaxGap = (slots: string[], targetCount: number) => {
    const result = [...slots];
    while (result.length < targetCount) {
      let maxGap = -1;
      let insertIdx = -1;

      for (let i = 0; i < result.length - 1; i++) {
        const gap = diffMinutes(result[i], result[i+1]);
        if (gap > maxGap) {
          maxGap = gap;
          insertIdx = i;
        }
      }

      if (insertIdx !== -1) {
        const newTime = format(addMinutes(parse(result[insertIdx], 'HH:mm', new Date()), Math.floor(maxGap / 2)), 'HH:mm');
        result.splice(insertIdx + 1, 0, newTime);
      } else {
        break;
      }
    }
    return result.sort(compareTimes);
  };

  const diffMinutes = (start: string, end: string) => {
    const s = parse(start, 'HH:mm', new Date());
    const e = parse(end, 'HH:mm', new Date());
    return (e.getTime() - s.getTime()) / (1000 * 60);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-xl p-4">
      <div className="bg-[#0a0f1e] border-2 border-blue-500/30 w-full max-w-6xl h-[90vh] rounded-[3rem] shadow-[0_0_100px_rgba(59,130,246,0.2)] flex flex-col overflow-hidden animate-in zoom-in duration-300">
        
        {/* Header */}
        <div className="p-8 border-b border-slate-800 bg-blue-600/5 flex justify-between items-center">
          <div className="flex items-center gap-6">
            <div className="w-16 h-16 rounded-2xl bg-blue-600/20 border-2 border-blue-500/40 flex items-center justify-center shadow-inner">
              <RefreshCw className="w-8 h-8 text-blue-400" />
            </div>
            <div>
              <h2 className="text-3xl font-black text-white tracking-tighter uppercase">Repartición de Tiempos</h2>
              <p className="text-blue-400/60 text-sm font-bold uppercase tracking-widest">Simulación de frecuencias y despacho</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="w-12 h-12 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-500 hover:text-white transition-all"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Filters Bar */}
        <div className="p-6 bg-slate-900/50 border-b border-slate-800 flex flex-wrap items-end gap-6">
          <div className="flex-1 min-w-[200px]">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2 block">Origen</label>
            <select 
              value={filterOrigen}
              onChange={(e) => setFilterOrigen(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white font-bold outline-none focus:border-blue-500/50 transition-all"
            >
              <option value="">Todos</option>
              {Array.from(new Set(repTurnosOriginales.map(t => t.schedule?.origen))).map(o => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
          </div>
          <div className="flex-1 min-w-[200px]">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2 block">Destino</label>
            <select 
              value={filterDestino}
              onChange={(e) => setFilterDestino(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white font-bold outline-none focus:border-blue-500/50 transition-all"
            >
              <option value="">Todos</option>
              {Array.from(new Set(repTurnosOriginales.map(t => t.schedule?.destino))).map(d => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
          <div className="min-w-[120px]">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2 block">Hora Inicio</label>
            <input 
              type="time"
              value={filterHoraInicio}
              onChange={(e) => setFilterHoraInicio(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white font-bold outline-none focus:border-blue-500/50 transition-all"
            />
          </div>
          <div className="min-w-[120px]">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2 block">Hora Fin</label>
            <input 
              type="time"
              value={filterHoraFin}
              onChange={(e) => setFilterHoraFin(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white font-bold outline-none focus:border-blue-500/50 transition-all"
            />
          </div>
          <button 
            onClick={() => setShowCalculoModal(true)}
            className="bg-blue-600 hover:bg-blue-500 text-white px-8 py-3 rounded-xl font-black uppercase tracking-widest flex items-center gap-2 transition-all shadow-lg shadow-blue-900/40"
          >
            <RefreshCw className="w-5 h-5" />
            Calcular
          </button>
        </div>

        {/* Table Content */}
        <div className="flex-1 overflow-auto p-6 custom-scrollbar">
          <table className="w-full border-collapse">
            <thead className="sticky top-0 z-10 bg-[#0a0f1e]">
              <tr>
                <th className="px-4 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest text-left border-b border-slate-800">Móvil</th>
                <th className="px-4 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest text-left border-b border-slate-800">Hora</th>
                <th className="px-4 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest text-left border-b border-slate-800">Ruta</th>
                <th className="px-4 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest text-center border-b border-slate-800">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {repTurnosFiltrados.map((t) => (
                <tr key={t.id} className={cn(
                  "hover:bg-white/5 transition-colors",
                  t.quitado ? "opacity-40 bg-rose-500/5" : "",
                  t.isComodin ? "bg-amber-500/5" : ""
                )}>
                  <td className="px-4 py-4">
                    <div className="flex items-center gap-3">
                      <span className="text-xl font-black text-white">{t.vehicle?.numero_interno}</span>
                      {t.isComodin && (
                        <span className="text-[8px] font-black bg-amber-500/20 text-amber-400 px-1.5 py-0.5 rounded border border-amber-500/30 uppercase">Comodín</span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-4">
                    {t.horaRecalculada && t.new_time ? (
                      <div className="flex flex-col">
                        <span className="text-2xl font-black text-amber-400 font-mono">{t.new_time}</span>
                        <span className="text-xs text-slate-600 line-through font-mono">{t.schedule?.hora}</span>
                      </div>
                    ) : (
                      <span className="text-slate-400 font-mono text-lg font-bold">{t.schedule?.hora}</span>
                    )}
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex flex-col">
                      <span className="text-xs font-bold text-slate-300 uppercase">{t.schedule?.origen}</span>
                      <span className="text-[10px] text-slate-500 uppercase">{t.schedule?.destino}</span>
                    </div>
                  </td>
                  <td className="px-4 py-4 text-center">
                    <button 
                      onClick={() => toggleQuitarTurno(t.id)}
                      className={cn(
                        "p-2 rounded-lg border transition-all",
                        t.quitado 
                          ? "bg-emerald-600/20 border-emerald-500/30 text-emerald-400" 
                          : "bg-rose-600/20 border-rose-500/30 text-rose-400 hover:bg-rose-600/30"
                      )}
                    >
                      {t.quitado ? <Plus className="w-5 h-5" /> : <Trash2 className="w-5 h-5" />}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="p-8 border-t border-slate-800 bg-slate-900/30 flex justify-between items-center">
          <div className="flex gap-8">
            <div className="flex flex-col">
              <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Buses Reales</span>
              <span className="text-2xl font-black text-white">{repTurnosFiltrados.filter(t => !t.isComodin && !t.quitado).length}</span>
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Comodines</span>
              <span className="text-2xl font-black text-amber-500">{repTurnosFiltrados.filter(t => t.isComodin && !t.quitado).length}</span>
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Quitados</span>
              <span className="text-2xl font-black text-rose-500">{repTurnosFiltrados.filter(t => t.quitado).length}</span>
            </div>
          </div>
          <button 
            onClick={() => onApply(repTurnosOriginales)}
            className="bg-emerald-600 hover:bg-emerald-500 text-white px-12 py-4 rounded-2xl font-black uppercase tracking-widest flex items-center gap-3 transition-all shadow-lg shadow-emerald-900/40"
          >
            <Save className="w-6 h-6" />
            Aplicar Cambios
          </button>
        </div>

        {/* Submodal Cálculo */}
        {showCalculoModal && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
            <div className="bg-[#0f172a] border border-slate-800 w-full max-w-md rounded-[2rem] p-8 shadow-2xl animate-in fade-in zoom-in duration-200">
              <h3 className="text-2xl font-black text-white mb-6 uppercase tracking-tighter">Rango de Cálculo</h3>
              <div className="space-y-6">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2 block">Hora Inicio</label>
                  <input 
                    type="time" 
                    value={calcStartTime}
                    onChange={(e) => setCalcStartTime(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-white font-bold outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2 block">Hora Fin</label>
                  <input 
                    type="time" 
                    value={calcEndTime}
                    onChange={(e) => setCalcEndTime(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-white font-bold outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-3 block">
                    Frecuencia de salida
                  </label>
                  <div className="grid grid-cols-5 gap-2">
                    {ESCALONES.map(esc => {
                      const rangoMins = calcStartTime && calcEndTime
                        ? diffMinutes(calcStartTime, calcEndTime)
                        : 60;
                      const busesRealesCount = repTurnosOriginales.filter(t => {
                        const h = parse(t.schedule?.hora || '00:00', 'HH:mm', new Date());
                        const s = parse(calcStartTime, 'HH:mm', new Date());
                        const e = parse(calcEndTime, 'HH:mm', new Date());
                        return isWithinInterval(h, { start: s, end: e }) && !t.quitado && !t.isComodin;
                      }).length;
                      const slotsDisponibles = Math.floor(rangoMins / esc) + 1;
                      const caben = slotsDisponibles >= busesRealesCount;

                      return (
                        <button
                          key={esc}
                          onClick={() => setSelectedEscalon(esc)}
                          className={cn(
                            "py-3 rounded-xl border-2 flex flex-col items-center gap-1 transition-all",
                            selectedEscalon === esc
                              ? "border-blue-500 bg-blue-500/10"
                              : "border-slate-800 bg-slate-900/30 hover:border-slate-700"
                          )}
                        >
                          <span className={cn("text-sm font-black", selectedEscalon === esc ? "text-white" : "text-slate-400")}>
                            {esc}m
                          </span>
                          <span className={cn("text-[8px] font-bold uppercase", caben ? "text-emerald-400" : "text-rose-400")}>
                            {caben ? `${slotsDisponibles} slots` : `falta ${busesRealesCount - slotsDisponibles}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[10px] text-slate-500 mt-2">
                    Verde = todos los buses operan · Rojo = sobran buses sin slot
                  </p>
                </div>
                <div className="flex gap-4 pt-4">
                  <button 
                    onClick={() => setShowCalculoModal(false)}
                    className="flex-1 px-6 py-3 rounded-xl border border-slate-700 text-slate-400 font-bold hover:bg-slate-800 transition-all"
                  >
                    Cancelar
                  </button>
                  <button 
                    onClick={ejecutarCalculo}
                    className="flex-1 px-6 py-3 rounded-xl bg-blue-600 text-white font-black uppercase tracking-widest hover:bg-blue-500 transition-all"
                  >
                    Calcular
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
