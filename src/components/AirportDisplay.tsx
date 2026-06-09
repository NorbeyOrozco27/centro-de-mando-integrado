import React, { useEffect, useState, useMemo } from 'react';
import { 
  collection, 
  query, 
  where, 
  onSnapshot,
  getDocs
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { DailyOperation, Vehicle, ScheduleEntry, ScheduleTable } from '../types';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { toast } from 'sonner';
import { 
  Plane, 
  Clock, 
  Info, 
  AlertCircle, 
  CheckCircle2, 
  Timer,
  Navigation,
  Bus,
  Filter,
  Share2,
  Plus,
  Activity,
  XCircle
} from 'lucide-react';
import { cn } from '../lib/utils';

const isWildcard = (num: string | undefined) => {
  if (!num) return true;
  const wildcards = ['0', '111', '1111', '222', '2222', '333', '3333', '444', '4444', '555', '5555', '666', '6666', '777', '7777', '888', '8888', '999', '9999'];
  return wildcards.includes(num);
};

export const AirportDisplay: React.FC = () => {
  const [operations, setOperations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [announcedOps, setAnnouncedOps] = useState<Set<string>>(new Set());
  const [page, setPage] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [filterOrigin, setFilterOrigin] = useState<string>('');
  const [filterDestination, setFilterDestination] = useState<string>('');
  const [filterHour, setFilterHour] = useState<string>('');
  const [hiddenOps, setHiddenOps] = useState<Set<string>>(new Set());
  const [isAdvisorMode, setIsAdvisorMode] = useState(false);
  const [autoPagination, setAutoPagination] = useState(true);
  const itemsPerPage = 12;

  // Check URL params for public display
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const origin = params.get('origin');
    const advisor = params.get('advisor');
    if (origin) {
      setFilterOrigin(origin);
    }
    if (advisor === 'true') {
      setIsAdvisorMode(true);
      setAutoPagination(false); // Disable auto-pagination by default in advisor mode
    }
  }, []);

  // Current time interval
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const announce = (text: string) => {
    if (!('speechSynthesis' in window)) return;
    
    const utterance = new SpeechSynthesisUtterance(text);
    
    // Try to find a better, more natural voice
    const voices = window.speechSynthesis.getVoices();
    const preferredVoices = [
      'Google español',
      'Microsoft Helena',
      'Monica',
      'Paulina'
    ];
    
    const betterVoice = voices.find(v => 
      preferredVoices.some(pv => v.name.includes(pv)) && v.lang.startsWith('es')
    ) || voices.find(v => v.lang.startsWith('es'));
    
    if (betterVoice) {
      utterance.voice = betterVoice;
    }
    
    utterance.lang = 'es-ES';
    utterance.rate = 0.92; // Slightly slower/more deliberate for announcements
    utterance.pitch = 1.0;
    utterance.volume = 1.0;
    
    window.speechSynthesis.speak(utterance);
  };

  // Pre-load voices for better selection
  useEffect(() => {
    const loadVoices = () => {
      window.speechSynthesis.getVoices();
    };
    loadVoices();
    if (window.speechSynthesis.onvoiceschanged !== undefined) {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
  }, []);

  // Check for announcements
  useEffect(() => {
    const nowStr = format(currentTime, 'HH:mm');
    operations.forEach(op => {
      // SOLO anunciar si coincide con el filtro de origen actual
      if (filterOrigin && op.schedule?.origen !== filterOrigin) return;

      // NO anunciar comodines (Falta Vehículo)
      if (isWildcard(op.vehicle?.numero_interno)) return;

      const opTime = op.new_time || op.schedule?.hora;
      if (!opTime || announcedOps.has(op.id)) return;

      const [h, m] = opTime.split(':').map(Number);
      const [nowH, nowM] = nowStr.split(':').map(Number);
      const opMins = h * 60 + m;
      const nowMins = nowH * 60 + nowM;

      // Announce 2 minutes before
      if (opMins - nowMins === 2) {
        let origin = op.schedule?.origen || '';
        let destination = op.schedule?.destino || '';

        // Limpieza de nombres para que la voz los lea mejor
        const cleanName = (name: string) => {
          return name
            .replace(/Medellin Term\. Norte/gi, 'Medellín Norte')
            .replace(/Medellin Term\. Sur/gi, 'Medellín Sur')
            .replace(/La Union/gi, 'La Unión')
            .replace(/Sta\. Rosa/gi, 'Santa Rosa')
            .replace(/Entrerrios/gi, 'Entrerríos');
        };

        const cleanOrigin = cleanName(origin);
        const cleanDest = cleanName(destination);
        const viaText = op.schedule?.via ? ` por la vía ${cleanName(op.schedule.via)}` : '';

        const text = `Faltan 2 minutos para la salida de. Atención señor pasajero, bus móvil ${op.vehicle?.numero_interno || ''} saliendo a las ${opTime} de ${cleanOrigin} con destino a ${cleanDest}${viaText}. Por favor abordar con antelación.`;
        announce(text);
        setAnnouncedOps(prev => new Set(prev).add(op.id));
      }
    });
  }, [currentTime, operations, announcedOps, filterOrigin]);

  const [masterData, setMasterData] = useState<{
    vehicles: Vehicle[];
    schedules: ScheduleEntry[];
    tables: ScheduleTable[];
  } | null>(null);

  useEffect(() => {
    const today = format(new Date(), 'yyyy-MM-dd');
    setLoading(true);

    let unsubscribe: () => void;

    const setupListener = async () => {
      try {
        // Fetch master data once
        const [vSnap, sSnap, tSnap] = await Promise.all([
          getDocs(collection(db, 'vehicles')),
          getDocs(collection(db, 'schedules')),
          getDocs(collection(db, 'tables'))
        ]);

        const vData = vSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Vehicle));
        const sData = sSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as ScheduleEntry));
        const tData = tSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as ScheduleTable));

        setMasterData({
          vehicles: vData,
          schedules: sData,
          tables: tData
        });

        // Setup real-time listener for operations
        const opsQuery = query(
          collection(db, 'daily_operations'), 
          where('fecha', '==', today)
        );

        unsubscribe = onSnapshot(opsQuery, (snapshot) => {
          const opsData = snapshot.docs.map((operationDoc: any) => {
            const op = operationDoc.data() as DailyOperation;
            const vehicle = vData.find(v => v.id === op.vehicle_id) || null;
            const scheduleRaw = sData.find(s => s.id === op.schedule_id) || null;
            
            // Override schedule time if new_time exists
            const schedule = scheduleRaw ? {
              ...scheduleRaw,
              hora: op.new_time || scheduleRaw.hora
            } : null;

            const table = schedule?.table_id ? tData.find(t => t.id === schedule.table_id) || null : null;
            
            // FILTRO TALLER: No mostrar si el vehículo está en taller
            if (vehicle?.status === 'TALLER') return null;

            return { id: operationDoc.id, ...op, vehicle, schedule, table };
          }).filter(Boolean);

          // Sort by time
          const sorted = opsData.sort((a: any, b: any) => {
            const timeA = a.schedule?.hora || '99:99';
            const timeB = b.schedule?.hora || '99:99';
            return (timeA || '').localeCompare(timeB || '');
          });

          setOperations(sorted);
          setLoading(false);
          setIsRefreshing(false);
        });
      } catch (err) {
        console.error("Error setting up AirportDisplay listener:", err);
        setLoading(false);
      }
    };

    setupListener();

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, []);

  const fetchData = async () => {
    // onSnapshot handles the data
    setIsRefreshing(true);
    setTimeout(() => setIsRefreshing(false), 800);
  };

  const refreshData = async () => {
    await fetchData();
  };

  const filteredOperations = useMemo(() => {
    const nowStr = format(currentTime, 'HH:mm');
    const [nowH, nowM] = nowStr.split(':').map(Number);
    const nowMins = nowH * 60 + nowM;

    return operations.filter(op => {
      // Hide if in hiddenOps
      if (hiddenOps.has(op.id)) return false;

      // In public view (not advisor), hide operations that are already past
      const opTimeRaw = op.new_time || op.schedule?.hora;
      if (!isAdvisorMode && opTimeRaw) {
        const [h, m] = opTimeRaw.split(':').map(Number);
        const opMins = h * 60 + m;
        
        // Hide turn if it passed more than 2 minutes ago
        if (opMins < nowMins - 2) return false; 

        // RANGO DE TIEMPO: Solo mostrar turnos de las próximas 2 horas (para que sea una lista limpia)
        if (opMins > nowMins + 120) return false;
      }

      // Filter by origin
      if (filterOrigin && !op.schedule?.origen?.toLowerCase().includes(filterOrigin.toLowerCase())) {
        return false;
      }

      // OCULTAR COMODINES: No mostrar vehículos que sean comodines/faltantes
      if (isWildcard(op.vehicle?.numero_interno)) return false;

      // Filter by destination
      if (filterDestination && !op.schedule?.destino?.toLowerCase().includes(filterDestination.toLowerCase())) {
        return false;
      }

      // Filter by hour (extract HH)
      if (filterHour && opTimeRaw) {
        const [hour] = opTimeRaw.split(':');
        if (hour !== filterHour) return false;
      }

      return true;
    });
  }, [operations, filterOrigin, filterDestination, filterHour, hiddenOps]);

  // Auto-pagination
  useEffect(() => {
    if (!autoPagination || filteredOperations.length <= itemsPerPage) return;
    
    const interval = setInterval(() => {
      setPage(prev => (prev + 1) % Math.ceil(filteredOperations.length / itemsPerPage));
    }, 8000); // Change page every 8 seconds

    return () => clearInterval(interval);
  }, [filteredOperations.length, autoPagination]);

  const getTimeRemaining = (targetTimeStr: string) => {
    if (!targetTimeStr) return null;
    
    const [hours, minutes] = targetTimeStr.split(':').map(Number);
    const targetDate = new Date();
    targetDate.setHours(hours, minutes, 0, 0);
    
    const diffMs = targetDate.getTime() - currentTime.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    
    return diffMins;
  };

  const displayedOps = useMemo(() => {
    const start = page * itemsPerPage;
    return filteredOperations.slice(start, start + itemsPerPage);
  }, [filteredOperations, page]);

  const getStatusDisplay = (op: any) => {
    const s = op.status?.toUpperCase();
    const isAdicional = op.is_additional || op.schedule?.type === 'ADICIONAL' || op.status === 'ADICIONAL';

    if (isAdicional) {
      return { text: 'ADICIONAL', color: 'text-purple-400', icon: <Plus className="w-4 h-4 shadow-[0_0_8px_rgba(168,85,247,0.5)]" /> };
    }

    switch (s) {
      case 'OPERATIVO':
        const delay = op.delay_minutes || 0;
        if (delay > 0) return { text: `DEMORADO ${delay}m`, color: 'text-orange-400', icon: <Clock className="w-4 h-4" /> };
        return { text: 'A TIEMPO', color: 'text-emerald-400', icon: <CheckCircle2 className="w-4 h-4" /> };
      case 'ATRASADO':
      case 'RETRASADO':
        return { text: 'ATRASADO', color: 'text-rose-500', icon: <Timer className="w-4 h-4" /> };
      case 'ADELANTADO':
        return { text: 'ADELANTADO', color: 'text-sky-400', icon: <Timer className="w-4 h-4" /> };
      case 'CANCELADO':
        return { text: 'CANCELADO', color: 'text-rose-600', icon: <AlertCircle className="w-4 h-4" /> };
      case 'DEMORADO':
        return { text: 'DEMORADO', color: 'text-orange-500', icon: <Clock className="w-4 h-4" /> };
      case 'ADICIONAL':
        return { text: 'ADICIONAL', color: 'text-purple-400', icon: <Plus className="w-4 h-4 shadow-[0_0_8px_rgba(168,85,247,0.5)]" /> };
      case 'TALLER':
        return { text: 'EN TALLER', color: 'text-slate-500', icon: <AlertCircle className="w-4 h-4" /> };
      default:
        return { text: 'PROGRAMADO', color: 'text-blue-400', icon: <Clock className="w-4 h-4" /> };
    }
  };

  const generateLink = (origin: string) => {
    const url = new Date().getTime(); // Dummy for now, actual would be base URL + param
    const baseUrl = window.location.origin;
    const link = `${baseUrl}/?monitor=true&origin=${origin}`;
    navigator.clipboard.writeText(link);
    alert(`Enlace copiado para terminal ${origin}: ${link}`);
  };

  const origins = useMemo(() => {
    const allOrigins = masterData?.schedules.map(s => s.origen) || [];
    return Array.from(new Set(allOrigins)).filter(Boolean).sort();
  }, [masterData]);

  const destinations = useMemo(() => {
    const allDest = masterData?.schedules.map(s => s.destino) || [];
    return Array.from(new Set(allDest)).filter(Boolean).sort();
  }, [masterData]);

  const toggleHideOp = (id: string) => {
    setHiddenOps(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="min-h-screen bg-[#050505] text-white font-sans selection:bg-blue-500/30 overflow-hidden flex flex-col">
      {/* Background Ambience */}
      <div className="fixed inset-0 pointer-events-none opacity-20 z-0">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-blue-600/20 blur-[120px] rounded-full animate-pulse" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-purple-600/20 blur-[120px] rounded-full animate-pulse" style={{ animationDelay: '2s' }} />
      </div>

      <header className="bg-black/60 backdrop-blur-2xl border-b border-white/5 p-6 relative z-10">
        <div className="max-w-[1920px] mx-auto flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="flex items-center gap-6">
            <div className="w-16 h-16 bg-blue-600 rounded-2xl flex items-center justify-center shadow-[0_0_30px_rgba(37,99,235,0.4)]">
              <Bus className="w-10 h-10 text-white" />
            </div>
            <div>
              <h1 className="text-4xl font-black tracking-tighter text-white uppercase italic leading-none">
                Panel de <span className="text-blue-500">Operaciones</span>
              </h1>
              <p className="text-slate-500 text-xs font-black uppercase tracking-[0.3em] mt-2 flex items-center gap-2">
                <Navigation className="w-3 h-3 text-blue-500" /> Sistema de Información en Tiempo Real
              </p>
            </div>
          </div>

          <div className="flex items-center gap-8">
            <div className="text-right">
              <p className="text-5xl font-black text-white tracking-tighter tabular-nums drop-shadow-[0_0_15px_rgba(255,255,255,0.2)]">
                {format(currentTime, 'HH:mm')}
                <span className="text-2xl text-blue-500 ml-1 animate-pulse">:{format(currentTime, 'ss')}</span>
              </p>
              <p className="text-slate-500 text-[10px] font-black uppercase tracking-[0.4em] mt-1">
                {format(currentTime, 'EEEE, dd MMMM', { locale: es })}
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Filters Bar */}
      <div className="flex flex-wrap items-center gap-4 bg-white/5 p-2 rounded-2xl border border-white/10 relative z-10 mx-6 mb-2">
         <div className="flex items-center gap-2 px-3 py-2 bg-black/40 rounded-xl border border-white/5 group focus-within:border-blue-500/50 transition-all">
            <Navigation className="w-4 h-4 text-slate-500" />
            <select 
              className="bg-transparent text-sm font-bold text-white outline-none cursor-pointer pr-4"
              value={filterOrigin}
              onChange={(e) => {
                setFilterOrigin(e.target.value);
                setPage(0);
              }}
            >
              <option value="" className="bg-slate-900 italic">Cualquier Origen</option>
              {origins.map(o => <option key={o} value={o} className="bg-slate-900">{o}</option>)}
            </select>
         </div>

         <div className="flex items-center gap-2 px-3 py-2 bg-black/40 rounded-xl border border-white/5 focus-within:border-blue-500/50 transition-all">
            <Plane className="w-4 h-4 text-slate-500 rotate-90" />
            <select 
              className="bg-transparent text-sm font-bold text-white outline-none cursor-pointer pr-4"
              value={filterDestination}
              onChange={(e) => {
                setFilterDestination(e.target.value);
                setPage(0);
              }}
            >
              <option value="" className="bg-slate-900 italic">Cualquier Destino</option>
              {destinations.map(d => (
                <option key={d} value={d} className="bg-slate-900">{d}</option>
              ))}
            </select>
         </div>

         <div className="flex items-center gap-2 px-3 py-2 bg-black/40 rounded-xl border border-white/5 focus-within:border-blue-500/50 transition-all">
            <Clock className="w-4 h-4 text-slate-500" />
            <select 
              className="bg-transparent text-sm font-bold text-white outline-none cursor-pointer pr-4"
              value={filterHour}
              onChange={(e) => {
                setFilterHour(e.target.value);
                setPage(0);
              }}
            >
              <option value="" className="bg-slate-900 italic">Toda Hora</option>
              {Array.from({ length: 24 }).map((_, i) => {
                const h = i.toString().padStart(2, '0');
                return <option key={h} value={h} className="bg-slate-900">{h}:00</option>;
              })}
            </select>
         </div>

         {filterOrigin || filterDestination || filterHour ? (
           <button 
             onClick={() => {
               setFilterOrigin('');
               setFilterDestination('');
               setFilterHour('');
               setPage(0);
             }}
             className="p-2 text-rose-400 hover:bg-rose-400/10 rounded-xl transition-all"
           >
             <XCircle className="w-5 h-5 shadow-[0_0_10px_rgba(244,63,94,0.3)]" />
           </button>
         ) : null}
      </div>

      <main className="flex-1 p-6 relative z-10 flex flex-col">
        <div className="bg-white/[0.02] border border-white/5 rounded-[2.5rem] flex-1 overflow-hidden backdrop-blur-md shadow-2xl flex flex-col">
          <div className="grid grid-cols-12 bg-black/60 p-6 border-b border-white/10 text-slate-500 text-[11px] font-black uppercase tracking-[0.3em]">
            <div className="col-span-1 flex items-center gap-2"><Clock className="w-3 h-3" /> HORA</div>
            <div className="col-span-1 flex items-center justify-center gap-2"><Bus className="w-3 h-3" /> MÓVIL</div>
            <div className="col-span-3 flex items-center gap-2"><Navigation className="w-3 h-3" /> ORIGEN / SITIO</div>
            <div className="col-span-3 flex items-center gap-2"><Navigation className="w-3 h-3 rotate-180" /> DESTINO</div>
            <div className="col-span-1 flex items-center justify-center gap-2"><Navigation className="w-3 h-3" /> VÍA</div>
            <div className="col-span-3 flex items-center justify-end gap-2 text-white"><Activity className="w-3 h-3" /> ESTADO DEL SERVICIO</div>
          </div>

          <div className="flex-1 overflow-hidden relative">
            <div className="absolute inset-0">
              {loading ? (
                <div className="h-full flex items-center justify-center backdrop-blur-xl">
                  <div className="flex flex-col items-center gap-4">
                    <div className="w-16 h-16 border-4 border-blue-500 text-blue-500 border-t-transparent rounded-full animate-spin shadow-[0_0_20px_rgba(37,99,235,0.3)]" />
                    <p className="text-slate-500 font-bold uppercase tracking-widest text-xs animate-pulse">Sincronizando con Torre de Control...</p>
                  </div>
                </div>
              ) : displayedOps.length > 0 ? (
                <div className="divide-y divide-white/[0.03]">
                  {displayedOps.map((op, i) => {
                    const status = getStatusDisplay(op);
                    const timeRemaining = getTimeRemaining(op.schedule?.hora || '');
                    
                    return (
                      <div 
                        key={op.id} 
                        className={cn(
                          "grid grid-cols-12 p-6 transition-all duration-500 hover:bg-white/[0.05] items-center relative group",
                          i % 2 === 0 ? "bg-transparent" : "bg-white/[0.01]",
                          timeRemaining !== null && timeRemaining <= 10 && timeRemaining > 0 && "after:absolute after:left-0 after:top-0 after:bottom-0 after:w-1.5 after:bg-blue-500 after:animate-pulse"
                        )}
                      >
                        <div className="col-span-1">
                          <span className="text-3xl font-black tabular-nums text-white tracking-tighter group-hover:text-blue-400 transition-colors">
                            {op.schedule?.hora}
                          </span>
                        </div>

                        <div className="col-span-1 flex justify-center">
                          <div className={cn(
                            "w-14 h-14 rounded-2xl border-2 flex items-center justify-center shadow-lg transition-transform group-hover:scale-110 duration-500",
                            op.vehicle?.numero_interno 
                              ? "bg-slate-900 border-white/10 group-hover:border-blue-500/50" 
                              : "bg-rose-950/20 border-rose-500/30 animate-pulse"
                          )}>
                            <span className={cn(
                              "text-2xl font-black tracking-tighter",
                              op.vehicle?.numero_interno ? "text-white" : "text-rose-500"
                            )}>
                              {op.vehicle?.numero_interno || '?!'}
                            </span>
                          </div>
                        </div>

                        <div className="col-span-3 flex items-center gap-3">
                          <div className="p-2 rounded-lg bg-blue-500/10">
                            <Navigation className="w-4 h-4 text-blue-400" />
                          </div>
                          <span className="text-xl font-bold uppercase tracking-tight text-slate-200 group-hover:translate-x-1 transition-transform">
                            {op.schedule?.origen}
                          </span>
                        </div>

                        <div className="col-span-3 flex items-center gap-3">
                          <div className="p-2 rounded-lg bg-purple-500/10">
                            <Navigation className="w-4 h-4 text-purple-400 rotate-180" />
                          </div>
                          <span className="text-xl font-bold uppercase tracking-tight text-slate-200 group-hover:translate-x-1 transition-transform">
                            {op.schedule?.destino}
                          </span>
                        </div>

                        <div className="col-span-1 flex justify-center">
                          <span className="px-3 py-1 bg-white/5 rounded-full text-[10px] font-black text-blue-400 border border-blue-500/10 uppercase italic">
                            {op.schedule?.via || '--'}
                          </span>
                        </div>

                        <div className="col-span-3 flex items-center justify-end gap-6">
                           {isAdvisorMode && (
                             <button 
                               onClick={() => toggleHideOp(op.id)}
                               className="p-3 bg-white/5 hover:bg-rose-500/20 text-slate-600 hover:text-rose-400 border border-white/5 rounded-xl transition-all opacity-0 group-hover:opacity-100"
                               title="Ocultar (Solo Asesora)"
                             >
                               <XCircle className="w-4 h-4" />
                             </button>
                           )}

                           <div className="text-right">
                             <div className={cn(
                               "flex items-center justify-end gap-2 text-xl font-black tracking-tight uppercase italic",
                               status.color
                             )}>
                               {status.icon}
                               <span className="drop-shadow-[0_0_8px_rgba(255,255,255,0.1)]">{status.text}</span>
                             </div>
                             {timeRemaining !== null && status.text === 'A TIEMPO' && (
                               <div className="flex flex-col items-end gap-1.5 mt-2">
                                 <div className={cn(
                                   "px-4 py-2 rounded-xl border-2 flex items-center gap-2 shadow-2xl animate-pulse",
                                   timeRemaining <= 10 
                                     ? "bg-rose-500/20 border-rose-500 text-rose-500 shadow-rose-500/20" 
                                     : "bg-emerald-500/20 border-emerald-500 text-emerald-500 shadow-emerald-500/20"
                                 )}>
                                   <Timer className="w-5 h-5" />
                                   <span className="text-xl font-black uppercase tracking-tight">
                                     {timeRemaining < 0 ? 'YA SALIÓ' : 
                                      timeRemaining === 0 ? 'Abordando' : 
                                      `SALE EN ${timeRemaining} MIN`}
                                   </span>
                                 </div>
                               </div>
                             )}
                           </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="h-full flex flex-col items-center justify-center opacity-40">
                  <Bus className="w-20 h-20 text-slate-800 mb-6" />
                  <p className="text-xl font-black uppercase tracking-widest text-slate-700">No hay operaciones programadas</p>
                  <p className="text-xs text-slate-800 font-bold mt-2 italic tracking-widest">Verifique los filtros o el horario seleccionado</p>
                </div>
              )}
            </div>
          </div>

          {/* Footer Status Bar */}
          <footer className="bg-black/60 p-6 border-t border-white/10 flex flex-col md:flex-row justify-between items-center gap-6">
            <div className="flex items-center gap-8">
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                   <div className="w-3 h-3 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
                   <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">A Tiempo</span>
                </div>
                <div className="flex items-center gap-2">
                   <div className="w-3 h-3 rounded-full bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.5)]" />
                   <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Demorado</span>
                </div>
                <div className="flex items-center gap-2">
                   <div className="w-3 h-3 rounded-full bg-rose-600 shadow-[0_0_8px_rgba(225,29,72,0.5)]" />
                   <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Atrasado</span>
                </div>
                <div className="flex items-center gap-2">
                   <div className="w-3 h-3 rounded-full bg-purple-500 shadow-[0_0_8px_rgba(168,85,247,0.5)]" />
                   <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Adicional</span>
                </div>
              </div>
              
              <div className="h-4 w-px bg-white/10" />
              
              <div className="flex items-center gap-3">
                 <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Flujo de Salidas:</span>
                 <div className="flex gap-1">
                   {[1,2,3,4,5].map(i => <div key={i} className={cn("w-2 h-4 rounded-sm", i <= Math.min(displayedOps.length, 5) ? "bg-blue-500 shadow-[0_0_5px_rgba(59,130,246,0.5)]" : "bg-white/5")} />)}
                 </div>
              </div>
            </div>

            <div className="flex items-center gap-6">
              <div className="flex items-center gap-3 px-4 py-2 bg-white/5 rounded-2xl border border-white/5">
                <div className={cn("w-2 h-2 rounded-full", isRefreshing ? "bg-blue-500 animate-ping" : "bg-emerald-500")} />
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none">
                  {isRefreshing ? 'Sincronizando...' : 'Live System Online'}
                </span>
              </div>

              {filteredOperations.length > itemsPerPage && (
                <div className="flex items-center gap-3">
                  <span className="text-[10px] font-black text-slate-500 uppercase tracking-[0.3em]">Monitor</span>
                  <div className="flex gap-1.5">
                    {Array.from({ length: Math.ceil(filteredOperations.length / itemsPerPage) }).map((_, i) => (
                      <button
                        key={i}
                        onClick={() => {
                          setPage(i);
                          setAutoPagination(false);
                        }}
                        className={cn(
                          "w-2.5 h-2.5 rounded-full transition-all duration-500",
                          page === i ? "bg-blue-500 w-8" : "bg-white/20 hover:bg-white/40"
                        )}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          </footer>
        </div>
      </main>

      {/* Advisor mode overlay - FAB or floating panel */}
      {isAdvisorMode && (
        <div className="fixed bottom-8 right-8 z-50 animate-in zoom-in-50 duration-500">
          <div className="bg-slate-900/95 backdrop-blur-2xl border border-white/10 p-6 rounded-[2.5rem] shadow-2xl flex flex-col gap-4 min-w-[320px] shadow-blue-500/10">
            <div className="flex items-center justify-between border-b border-white/5 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-amber-500/20 rounded-2xl">
                  <Activity className="w-5 h-5 text-amber-500" />
                </div>
                <h2 className="text-sm font-black uppercase tracking-widest text-white">Consola de Control</h2>
              </div>
              <button 
                onClick={() => setHiddenOps(new Set())}
                className="text-[10px] font-black text-rose-500 bg-rose-500/10 px-4 py-2 rounded-xl hover:bg-rose-500/20 transition-all border border-rose-500/20"
              >
                Limpiar Ocultos ({hiddenOps.size})
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
               <button 
                 onClick={() => setAutoPagination(true)}
                 className={cn(
                   "px-4 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest border transition-all",
                   autoPagination ? "bg-blue-600 border-blue-400 text-white shadow-lg shadow-blue-500/30" : "bg-white/5 border-white/10 text-slate-500"
                 )}
               >
                 Auto-Ciclo
               </button>
               <button 
                 onClick={() => setAutoPagination(false)}
                 className={cn(
                   "px-4 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest border transition-all",
                   !autoPagination ? "bg-slate-700 border-slate-500 text-white" : "bg-white/5 border-white/10 text-slate-500"
                 )}
               >
                 Panel Fijo
               </button>
            </div>

            <div className="flex items-center gap-2">
               <button 
                 disabled={page === 0}
                 onClick={() => setPage(p => p - 1)}
                 className="flex-1 bg-white/5 hover:bg-white/10 disabled:opacity-30 p-4 rounded-2xl border border-white/5 transition-all font-black text-[10px] uppercase tracking-widest"
               >
                 Atrás
               </button>
               <button 
                 disabled={page >= Math.ceil(filteredOperations.length / itemsPerPage) - 1}
                 onClick={() => setPage(p => p + 1)}
                 className="flex-1 bg-white/5 hover:bg-white/10 disabled:opacity-30 p-4 rounded-2xl border border-white/5 transition-all font-black text-[10px] uppercase tracking-widest"
               >
                 Siguiente
               </button>
            </div>
            
            <p className="text-center text-[9px] text-slate-600 font-black uppercase tracking-[0.4em] mt-2">
              Modo Asesora Activo
            </p>
          </div>
        </div>
      )}

      <style>{`
        @keyframes marquee {
          0% { transform: translateX(100%); }
          100% { transform: translateX(-100%); }
        }
        .animate-marquee {
          display: inline-block;
          animation: marquee 40s linear infinite;
        }
      `}</style>
    </div>
  );
};
