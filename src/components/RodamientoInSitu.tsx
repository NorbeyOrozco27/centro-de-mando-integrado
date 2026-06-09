import React, { useState, useMemo, useRef, useEffect } from 'react';
import { 
  Camera, 
  X, 
  Filter, 
  Clock, 
  MapPin, 
  Eye, 
  EyeOff, 
  Save, 
  Send, 
  Calendar,
  ChevronRight,
  ChevronLeft,
  Search,
  MessageCircle,
  Bus,
  Map,
  ArrowRightLeft,
  Monitor,
  Users
} from 'lucide-react';
import { 
  collection, 
  query, 
  where, 
  getDocs, 
  onSnapshot, 
  addDoc, 
  serverTimestamp,
  updateDoc,
  doc
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { firestoreService } from '../services/firestoreService';
import { DailyOperation, ScheduleTable, ScheduleEntry, Vehicle, Driver } from '../types';
import { notificationService } from '../services/notificationService';
import { format, addHours, startOfHour, endOfHour, parse } from 'date-fns';
import { es } from 'date-fns/locale';
import { cn } from '../lib/utils';
import { toast } from 'sonner';
import { toJpeg } from 'html-to-image';

const ROUTES = [
  { label: 'La Ceja » Rionegro', id: 'ceja-rio', origins: ['LA CEJA'], destinations: ['RIONEGRO'] },
  { label: 'Rionegro » La Ceja', id: 'rio-ceja', origins: ['RIONEGRO'], destinations: ['LA CEJA'] },
  { label: 'La Ceja » Medellín', id: 'ceja-med', origins: ['LA CEJA'], destinations: ['MEDELLÍN', 'MEDELLIN', 'MEDELLÍN TERM. NORTE', 'MEDELLÍN TERM. SUR'] },
  { label: 'Medellín » La Ceja', id: 'med-ceja', origins: ['MEDELLÍN', 'MEDELLIN', 'MEDELLÍN TERM. NORTE', 'MEDELLÍN TERM. SUR'], destinations: ['LA CEJA'] },
];

const VEHICLE_ORDERS: Record<string, string[]> = {
  'METRO': ['103', '112', '144', '173'],
  'LÍNEAS FIJAS': ['110', '115', '119', '129', '131', '135', '140'],
  'MEDELLÍN NORTE': ['102', '105', '106', '107', '108', '109', '113', '114', '116', '117', '118', '122', '123', '124', '125', '126', '127', '128', '130', '134', '136', '137', '139', '143', '145', '146', '147', '148', '149' , '157','176'],
  'MEDELLÍN SUR': ['151', '152', '153', '154', '155', '156', '158', '160', '161', '162', '163', '166', '170', '179', '180', '186', '187', '188', '189', '190', '191', '192', '195', '196', '198'],
  'RIONEGRO': ['197', '101', '121', '133', '138','104', '141', '111','142', '150', '159', '120', '164', '165', '167', '168', '132', '169', '172', '177', '178', '174', '181', '182', '183', '175', '184', '185',]
};

const ZONES = ['MEDELLÍN NORTE', 'MEDELLÍN SUR', 'RIONEGRO', 'METRO', 'LÍNEAS FIJAS'];

const isWildcard = (num: string | undefined) => {
  if (!num) return true;
  const wildcards = [
    '0', 
    '111', '1111', 
    '222', '2222', 
    '333', '3333', 
    '444', '4444', 
    '555', '5555', 
    '666', '6666', 
    '777', '7777', 
    '888', '8888', 
    '999', '9999'
  ];
  return wildcards.includes(num);
};

interface RodamientoInSituProps {
  onClose?: () => void;
}

export const RodamientoInSitu: React.FC<RodamientoInSituProps> = ({ onClose }) => {
  const [selectedZone, setSelectedZone] = useState<string>('');
  const [selectedRoute, setSelectedRoute] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [timeRange, setTimeRange] = useState({
    start: '04:00',
    end: '23:59',
  });
  const [operations, setOperations] = useState<any[]>([]);
  const [allOperations, setAllOperations] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [schedules, setSchedules] = useState<ScheduleEntry[]>([]);
  const [tables, setTables] = useState<ScheduleTable[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [hiddenVehicleIds, setHiddenVehicleIds] = useState<Set<string>>(new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTime, setEditingTime] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const snapshotRef = useRef<HTMLDivElement>(null);

  // Fetch Master Data once
  useEffect(() => {
    const fetchMaster = async () => {
      const [vSnap, sSnap, tSnap, dSnap] = await Promise.all([
        getDocs(collection(db, 'vehicles')),
        getDocs(collection(db, 'schedules')),
        getDocs(collection(db, 'tables')),
        getDocs(collection(db, 'drivers'))
      ]);
      setVehicles(vSnap.docs.map(d => ({ id: d.id, ...d.data() } as Vehicle)));
      setSchedules(sSnap.docs.map(d => ({ id: d.id, ...d.data() } as ScheduleEntry)));
      setTables(tSnap.docs.map(d => ({ id: d.id, ...d.data() } as ScheduleTable)));
      setDrivers(dSnap.docs.map(d => ({ id: d.id, ...d.data() } as Driver)));
    };
    fetchMaster();
  }, []);

  // Fetch Operations for today and enrich them
  useEffect(() => {
    const today = format(new Date(), 'yyyy-MM-dd');
    const q = query(collection(db, 'daily_operations'), where('fecha', '==', today));
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const rawOps = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as DailyOperation));
      
      // Enrich with vehicles, schedules, tables and drivers
      const enriched = rawOps.map(op => {
        const vehicle = vehicles.find(v => v.id === op.vehicle_id);
        const scheduleRaw = schedules.find(s => s.id === op.schedule_id);
        
        // Ensure new_time is respected during live updates
        const currentHora = op.new_time || scheduleRaw?.hora || '--:--';
        
        const schedule = scheduleRaw ? {
          ...scheduleRaw,
          hora: currentHora
        } : null;

        const table = schedule?.table_id ? tables.find(t => t.id === schedule.table_id) : null;
        const driver = op.driver_id ? drivers.find(d => d.id === op.driver_id) : null;
        return { ...op, vehicle, schedule, table, driver };
      });

      console.log(`RodamientoInSitu: Loaded ${enriched.length} operations for today`);
      setAllOperations(enriched);
    }, (error) => {
      console.error('Snapshot error in RodamientoInSitu:', error);
      toast.error('Error al sincronizar datos en tiempo real');
    });

    return () => unsubscribe();
  }, [vehicles, schedules, tables, drivers]);

  const filteredOperations = useMemo(() => {
    let filtered = [...allOperations];

    // Filter by Zone
    if (selectedZone) {
      filtered = filtered.filter(op => {
        const num = op.vehicle?.numero_interno;
        if (!num) return false;
        return VEHICLE_ORDERS[selectedZone]?.includes(num);
      });
    }

    // Filter by Route
    if (selectedRoute) {
      const route = ROUTES.find(r => r.id === selectedRoute);
      if (route) {
        filtered = filtered.filter(op => {
          const origin = (op.schedule?.origen || '').toUpperCase();
          const dest = (op.schedule?.destino || '').toUpperCase();
          return route.origins.some(o => origin.includes(o)) &&
                 route.destinations.some(d => dest.includes(d));
        });
      }
    }

    // Filter by Time Range
    if (timeRange.start && timeRange.end) {
      filtered = filtered.filter(op => {
        const opTime = op.schedule?.hora;
        if (!opTime) return false;
        return opTime >= timeRange.start && opTime <= timeRange.end;
      });
    }

    // Filter by Search Term
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(op => 
        op.vehicle?.numero_interno?.includes(term) ||
        op.schedule?.origen?.toLowerCase().includes(term) ||
        op.schedule?.destino?.toLowerCase().includes(term) ||
        op.table?.numero_tabla?.includes(term) ||
        op.driver?.nombre?.toLowerCase().includes(term) ||
        op.driver?.apellido?.toLowerCase().includes(term)
      );
    }

    // CLEANUP FILTER: Hide Pontezuelas (unless via directa), San Antonio and Vans (1-9)
    filtered = filtered.filter(op => {
      const via = (op.schedule?.via || '').toLowerCase();
      const internalNum = op.vehicle?.numero_interno || '';
      
      // Pontezuela Filter: Show ONLY if it's "via directa", hide otherwise
      if (via.includes('pontezuela')) {
        if (!via.includes('directa')) return false;
      }
      
      // San Antonio Filter: Hide always
      if (via.includes('san antonio')) return false;
      
      // Hide "Vans" (Numbers 1-9)
      const isVanNumber = /^[1-9]$/.test(internalNum);
      const isVanVia = via.includes('van') && /\b[1-9]\b/.test(via);
      
      if (isVanNumber || isVanVia) return false;
      
      return true;
    });

    return filtered.sort((a, b) => (a.schedule?.hora || '').localeCompare(b.schedule?.hora || ''));
  }, [allOperations, selectedZone, selectedRoute, timeRange, searchTerm]);

  const handleCapture = async () => {
    if (!snapshotRef.current) return;
    
    const toastId = toast.loading('Generando captura de pantalla...');
    setLoading(true);
    
    try {
      const captureArea = document.getElementById('capture-area');
      if (!captureArea) return;

      // Temporary styles for capture
      const originalStyle = captureArea.style.cssText;
      captureArea.style.height = 'auto';
      captureArea.style.maxHeight = 'none';
      captureArea.style.overflow = 'visible';
      
      const scrollContainers = captureArea.querySelectorAll('.overflow-y-auto');
      scrollContainers.forEach(container => {
        (container as HTMLElement).style.height = 'auto';
        (container as HTMLElement).style.overflow = 'visible';
      });

      const dataUrl = await toJpeg(captureArea, {
        backgroundColor: '#020617',
        quality: 0.9, // High quality JPEG
        pixelRatio: 2,
        skipFonts: true,
        filter: (node) => {
          if (node instanceof HTMLElement) {
            if (node.classList.contains('no-capture')) return false;
            if (node.id === 'main-title') return false; 
          }
          return true;
        }
      });
      
      // Restore styles
      captureArea.style.cssText = originalStyle;
      scrollContainers.forEach(container => {
        (container as HTMLElement).style.cssText = '';
      });

      const link = document.createElement('a');
      const fileName = `rodamiento-${format(new Date(), 'yyyy-MM-dd-HHmm')}.jpg`;
      link.download = fileName;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      // Generate text report for sharing
      const routeLabel = ROUTES.find(r => r.id === selectedRoute)?.label || 'GENERAL';
      const textReport = `🚌 *REPORTE DE RODAMIENTO*\n` +
        `📅 *Fecha:* ${format(new Date(), "EEEE dd 'de' MMMM", { locale: es })}\n` +
        `📍 *Ruta:* ${routeLabel}\n` +
        `🕒 *Franja:* ${timeRange.start} - ${timeRange.end}\n\n` +
        currentOps.map(op => `• ${op.schedule?.hora} | Int: *${op.vehicle?.numero_interno}*`).join('\n') +
        `\n\n_Reporte generado desde el sistema de rodamiento_`;

      try {
        await navigator.clipboard.writeText(textReport);
        toast.success('Imagen .jpg lista (extensión minúscula) y reporte copiado al portapapeles', { id: toastId });
      } catch (err) {
        toast.success('Captura .jpg descargada', { id: toastId });
      }
    } catch (error) {
      console.error('Error capturando pantalla:', error);
      toast.error('Error al generar la imagen', { id: toastId });
    } finally {
      setLoading(false);
    }
  };

  const toggleVehicleVisibility = (vehicleId: string) => {
    const newHidden = new Set(hiddenVehicleIds);
    if (newHidden.has(vehicleId)) {
      newHidden.delete(vehicleId);
    } else {
      newHidden.add(vehicleId);
    }
    setHiddenVehicleIds(newHidden);
  };

  const currentOps = filteredOperations.filter(op => !hiddenVehicleIds.has(op.vehicle_id));

  const handleUpdateOperation = async (op: any, newTime: string) => {
    // Si no hay ID o el tiempo es el mismo, cancelar edición
    if (!op.id || !newTime || newTime === op.schedule?.hora) {
      setEditingId(null);
      return;
    }
    
    const toastId = toast.loading('Actualizando hora...');
    try {
      // Actualizar documento en Firestore
      const opRef = doc(db, 'daily_operations', op.id);
      await updateDoc(opRef, {
        new_time: newTime,
        updated_at: serverTimestamp(),
      });

      setEditingId(null);

      // Intentar notificar a Telegram (Novelty)
      const vehicleNum = op.vehicle?.numero_interno || 'N/A';
      const originalTime = op.schedule?.hora || '--:--';
      const route = `${op.schedule?.origen} → ${op.schedule?.destino}`;
      
      const noveltyMsg = `⚠️ <b>RECAMBIO DE HORA (RODAMIENTO IN SITU)</b>\n\n` +
        `🚎 Int: <b>${vehicleNum}</b>\n` +
        `🛣️ Ruta: ${route}\n` +
        `⏰ Hora Original: ${originalTime}\n` +
        `✨ Nueva Hora: <b>${newTime}</b>\n\n` +
        `<i>Actualizado por Rodamiento In Situ</i>`;
      
      const config = await firestoreService.getNotificationConfig();
      if (config?.autoNotify && config.telegramBotToken && config.telegramChatId) {
        await notificationService.notifyNovedad(noveltyMsg);
        toast.success('Hora actualizada y notificada a Telegram', { id: toastId });
      } else {
        toast.success('Hora actualizada (Telegram no configurado)', { id: toastId });
      }
    } catch (error) {
      console.error('Error updating time:', error);
      toast.error('Error al actualizar hora', { id: toastId });
    }
  };

  const handlePublishToBoard = async () => {
    const toastId = toast.loading('Sincronizando con tablero central...');
    // As mentioned, snapshots already handle real-time sync.
    // This button can serve as a "refresh master data" or just a confirmation.
    try {
      const [vSnap, sSnap, tSnap, dSnap] = await Promise.all([
        getDocs(collection(db, 'vehicles')),
        getDocs(collection(db, 'schedules')),
        getDocs(collection(db, 'tables')),
        getDocs(collection(db, 'drivers'))
      ]);
      setVehicles(vSnap.docs.map(d => ({ id: d.id, ...d.data() } as Vehicle)));
      setSchedules(sSnap.docs.map(d => ({ id: d.id, ...d.data() } as ScheduleEntry)));
      setTables(tSnap.docs.map(d => ({ id: d.id, ...d.data() } as ScheduleTable)));
      setDrivers(dSnap.docs.map(d => ({ id: d.id, ...d.data() } as Driver)));
      
      toast.success('Tablero sincronizado y datos maestros actualizados', { id: toastId });
    } catch (err) {
      toast.error('Error al sincronizar datos maestros', { id: toastId });
    }
  };

  const handleSendTelegram = async () => {
    if (currentOps.length === 0) {
      toast.error('No hay vehículos en la vista para notificar');
      return;
    }

    const toastId = toast.loading('Generando reporte para Telegram...');
    try {
      const routeLabel = ROUTES.find(r => r.id === selectedRoute)?.label || 'GENERAL';
      const message = `🚌 *REPORTE DE RODAMIENTO*\n` +
        `📅 *Fecha:* ${format(new Date(), "EEEE dd 'de' MMMM", { locale: es })}\n` +
        `📍 *Ruta:* ${routeLabel}\n` +
        `🕒 *Franja:* ${timeRange.start} - ${timeRange.end}\n\n` +
        currentOps.map(op => `• ${op.schedule?.hora} | Int: *${op.vehicle?.numero_interno}*`).join('\n');

      await navigator.clipboard.writeText(message);
      
      const encodedMsg = encodeURIComponent(message);
      window.open(`https://t.me/share/url?url=${encodedMsg}`, '_blank');
      
      toast.success('Reporte copiado y Telegram abierto', { id: toastId });
    } catch (error) {
      toast.error('Error al generar notificación', { id: toastId });
    }
  };

  return (
    <div className="bg-[#020617] border-2 border-[#1e293b] rounded-3xl shadow-[0_25px_50px_-12px_rgba(0,0,0,0.5)] flex flex-col h-[85vh] w-full max-w-5xl mx-auto overflow-hidden animate-in fade-in zoom-in duration-300">
      {/* Container for Capture */}
      <div id="capture-area" ref={snapshotRef} className="flex-1 flex flex-col overflow-hidden bg-[#020617]">
        {/* Header / Controls */}
        <div className="p-6 border-b border-[#ffffff0d] bg-[#0f172a80]">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#2563eb] flex items-center justify-center shadow-lg shadow-[#1e3a8a66] no-capture">
                <Camera className="text-white w-5 h-5" />
              </div>
              <div>
                <h2 id="main-title" className="text-xl font-black text-white tracking-tight">RODAMIENTO IN SITU</h2>
                <div className="flex items-center gap-2 mt-1 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-3 h-3 text-[#60a5fa]" />
                    <span className="text-[10px] font-bold text-[#94a3b8] uppercase tracking-widest">
                      {format(new Date(), "EEEE dd 'de' MMMM", { locale: es })}
                    </span>
                  </div>
                  
                  {selectedRoute && (
                    <span className="text-[10px] font-black text-emerald-400 uppercase tracking-widest px-2 py-0.5 bg-emerald-500/10 rounded border border-emerald-500/20">
                      {ROUTES.find(r => r.id === selectedRoute)?.label}
                    </span>
                  )}

                  <span className="text-[10px] font-bold text-[#60a5fa] uppercase tracking-widest px-2 py-0.5 bg-[#60a5fa1a] rounded">
                    {timeRange.start} - {timeRange.end}
                  </span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 no-capture">
              <button 
                onClick={handleCapture}
                disabled={loading}
                className={cn(
                  "px-4 py-2 bg-[#1e293b] hover:bg-[#334155] text-white rounded-xl text-xs font-black uppercase flex items-center gap-2 transition-all",
                  loading && "opacity-50 cursor-not-allowed"
                )}
              >
                <Camera className="w-4 h-4" />
                {loading ? 'PROCESANDO...' : 'CAPTURAR'}
              </button>
              <button 
                onClick={onClose}
                className="p-2 hover:bg-[#ef44441a] text-[#94a3b8] hover:text-[#f87171] rounded-xl transition-all"
              >
                <X className="w-6 h-6" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 no-capture">
          {/* Zona Filter */}
          <div className="space-y-2">
            <label className="text-[10px] font-black text-[#64748b] uppercase tracking-widest flex items-center gap-1.5">
              <Filter className="w-3 h-3" /> ZONAS
            </label>
            <select 
              value={selectedZone}
              onChange={(e) => setSelectedZone(e.target.value)}
              className="w-full bg-[#020617] border border-[#1e293b] rounded-xl px-4 py-2.5 text-white text-xs font-bold focus:border-[#3b82f680] outline-none transition-all"
            >
              <option value="">TODAS LAS ZONAS</option>
              {ZONES.map(z => <option key={z} value={z}>{z}</option>)}
            </select>
          </div>

          {/* Rutas Filter */}
          <div className="space-y-2 col-span-1 md:col-span-2">
            <label className="text-[10px] font-black text-[#64748b] uppercase tracking-widest flex items-center gap-1.5">
              <Map className="w-3 h-3" /> RUTAS ESTRATÉGICAS
            </label>
            <div className="flex flex-wrap gap-2">
              {ROUTES.map(route => (
                <button
                  key={route.id}
                  onClick={() => setSelectedRoute(selectedRoute === route.id ? '' : route.id)}
                  className={cn(
                    "px-3 py-2 rounded-lg text-[10px] font-black uppercase transition-all border",
                    selectedRoute === route.id 
                      ? "bg-[#2563eb] border-[#60a5fa] text-white shadow-lg shadow-[#1e3a8a4d]" 
                      : "bg-[#020617] border-[#1e293b] text-[#64748b] hover:text-white hover:border-[#334155]"
                  )}
                >
                  {route.label}
                </button>
              ))}
            </div>
          </div>

          {/* Horario Filter */}
          <div className="space-y-2">
            <label className="text-[10px] font-black text-[#64748b] uppercase tracking-widest flex items-center gap-1.5">
              <Clock className="w-3 h-3" /> RANGO HORARIO
            </label>
            <div className="flex items-center gap-2">
              <input 
                type="time"
                value={timeRange.start}
                onChange={(e) => setTimeRange(prev => ({ ...prev, start: e.target.value }))}
                className="bg-[#020617] border border-[#1e293b] rounded-xl px-2 py-2 text-white text-xs font-bold focus:border-[#3b82f680] outline-none w-full"
              />
              <span className="text-[#475569] text-[10px] font-black uppercase">al</span>
              <input 
                type="time"
                value={timeRange.end}
                onChange={(e) => setTimeRange(prev => ({ ...prev, end: e.target.value }))}
                className="bg-[#020617] border border-[#1e293b] rounded-xl px-2 py-2 text-white text-xs font-bold focus:border-[#3b82f680] outline-none w-full"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Live View Area */}
      <div className="flex-1 overflow-y-auto p-6 bg-[#020617]">
        <div className="space-y-4">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-4">
              <h3 className="text-sm font-black text-[#60a5fa] uppercase tracking-widest flex items-center gap-2">
                <Monitor className="w-4 h-4" /> VISTA DE RODAMIENTO
                <span className="bg-[#3b82f61a] text-[#60a5fa] px-2 py-0.5 rounded-full text-[10px]">
                  {currentOps.length} VEHÍCULOS
                </span>
              </h3>
              <div className="relative group no-capture">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#64748b] group-focus-within:text-[#3b82f6] transition-colors" />
                <input 
                  type="text"
                  placeholder="BUSCAR EN ESTA VISTA..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="bg-[#0f172a] border border-[#1e293b] rounded-lg pl-9 pr-3 py-1.5 text-[10px] font-black text-white outline-none focus:border-[#3b82f680] transition-all w-48 uppercase tracking-widest"
                />
              </div>
            </div>
            {hiddenVehicleIds.size > 0 && (
              <button 
                onClick={() => setHiddenVehicleIds(new Set())}
                className="text-[10px] text-[#f59e0b] font-bold hover:underline no-capture"
              >
                MOSTRAR TODOS ({hiddenVehicleIds.size} OCULTOS)
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3">
            {currentOps.map((op) => (
              <div 
                key={op.id}
                className="group relative bg-[#0f172880] hover:bg-[#0f172a] border border-[#1e293b] rounded-2xl p-4 flex items-center justify-between transition-all"
              >
                <div className="flex items-center gap-6">
                  {/* Internal Number */}
                  <div className="relative">
                    <div className={cn(
                      "w-14 h-14 rounded-2xl bg-[#020617] flex flex-col items-center justify-center border-2 transition-all",
                      isWildcard(op.vehicle?.numero_interno) 
                        ? "border-amber-500/50 bg-amber-500/5 shadow-[0_0_15px_rgba(245,158,11,0.1)]" 
                        : "border-[#1e293b] group-hover:border-[#3b82f680]"
                    )}>
                      <span className={cn(
                        "text-2xl font-black",
                        isWildcard(op.vehicle?.numero_interno) ? "text-amber-500" : "text-white"
                      )}>
                        {op.vehicle?.numero_interno}
                      </span>
                      <span className={cn(
                        "text-[7px] font-bold uppercase tracking-tighter",
                        isWildcard(op.vehicle?.numero_interno) ? "text-amber-500/60" : "text-[#64748b]"
                      )}>
                        {isWildcard(op.vehicle?.numero_interno) ? 'FALTA VEH.' : op.vehicle?.placa}
                      </span>
                    </div>
                  </div>

                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 text-white font-bold">
                          <span className="text-base uppercase">{op.schedule?.origen}</span>
                          <ChevronRight className="w-4 h-4 text-[#475569]" />
                          <span className="text-base text-[#60a5fa] uppercase">{op.schedule?.destino}</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-[10px] font-black text-[#64748b] uppercase tracking-widest flex items-center gap-1">
                            <MapPin className="w-3 h-3" /> {op.schedule?.via || 'VÍA DIRECTA'}
                          </span>
                          {op.table && (
                            <span className="text-[10px] font-black text-[#3b82f6] uppercase tracking-widest flex items-center gap-1 bg-[#3b82f61a] px-1.5 py-0.5 rounded">
                              <Bus className="w-3 h-3" /> TABLA {op.table.numero_tabla}
                            </span>
                          )}
                          {op.driver_id && (
                            <span className="text-[10px] font-black text-[#f59e0b] uppercase tracking-widest flex items-center gap-1">
                              <Users className="w-3 h-3" /> {op.driver ? `${op.driver.nombre} ${op.driver.apellido ?? ''}`.trim() : 'CONDUCTOR'}
                            </span>
                          )}
                        </div>
                      </div>
                </div>

                {/* Edit Time and Actions */}
                <div className="flex items-center gap-6">
                  <div className="text-right">
                    <p className="text-[9px] font-black text-[#64748b] uppercase tracking-[0.2em] mb-1">FRECUENCIA</p>
                    {editingId === op.id ? (
                      <input 
                        type="time"
                        value={editingTime}
                        autoFocus
                        onChange={(e) => setEditingTime(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleUpdateOperation(op, editingTime);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        onBlur={() => handleUpdateOperation(op, editingTime)}
                        className="bg-[#020617] border border-[#3b82f6] text-white font-black text-xl px-2 py-1 rounded-lg outline-none w-32 no-capture"
                      />
                    ) : (
                      <button 
                        onClick={() => {
                          setEditingId(op.id || null);
                          setEditingTime(op.schedule?.hora || '');
                        }}
                        className="text-2xl font-black text-[#60a5fa] hover:text-[#93c5fd] transition-colors"
                      >
                        {op.schedule?.hora}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2 no-capture">
                    <button 
                      onClick={() => toggleVehicleVisibility(op.vehicle_id)}
                      className="p-2 hover:bg-[#1e293b] rounded-xl text-[#64748b] hover:text-[#f59e0b] transition-all opacity-0 group-hover:opacity-100"
                      title="Ocultar de esta vista"
                    >
                      <EyeOff className="w-5 h-5" />
                    </button>
                    <div className="h-8 w-px bg-[#1e293b] mx-2" />
                    <div className={cn(
                      "w-3 h-3 rounded-full animate-pulse",
                      op.status === 'OPERATIVO' ? "bg-[#10b981]" : "bg-[#f59e0b]"
                    )} />
                  </div>
                </div>
              </div>
            ))}

            {currentOps.length === 0 && (
              <div className="flex flex-col items-center justify-center py-20 bg-[#0f172a4d] rounded-3xl border-2 border-dashed border-[#1e293b]">
                <Search className="w-12 h-12 text-[#334155] mb-4" />
                <p className="text-[#64748b] font-bold uppercase tracking-widest text-xs">No hay vehículos para los filtros seleccionados</p>
                <button 
                  onClick={() => {
                    setSelectedZone('');
                    setSelectedRoute('');
                    setSearchTerm('');
                    setTimeRange({ start: '00:00', end: '23:59' });
                  }}
                  className="mt-4 text-[#3b82f6] text-[10px] font-black uppercase hover:underline"
                >
                  RESETEAR FILTROS
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="p-6 border-t border-[#ffffff0d] bg-[#0f172a80] flex items-center gap-6 no-capture">
        <div className="flex flex-col">
          <p className="text-[10px] font-black text-[#64748b] uppercase tracking-widest mb-2">ACCIONES DE RODAMIENTO</p>
          <div className="flex items-center gap-2">
            <button 
              onClick={handlePublishToBoard}
              className="px-6 py-3 bg-[#2563eb] hover:bg-[#3b82f6] text-white rounded-2xl text-xs font-black uppercase flex items-center gap-2 transition-all shadow-lg shadow-[#1e3a8a4d]"
            >
              <Save className="w-4 h-4" />
              SINCRO. TABLERO
            </button>
            <button 
              onClick={handleSendTelegram}
              className="px-6 py-3 bg-[#1e293b] hover:bg-[#334155] text-white rounded-2xl text-xs font-black uppercase flex items-center gap-2 transition-all"
            >
              <Send className="w-4 h-4" />
              NOTIFICAR TELEGRAM
            </button>
          </div>
        </div>

        <div className="flex-1" />

        <div className="flex items-center gap-4">
          <div className="text-right">
            <p className="text-[9px] font-black text-[#64748b] uppercase tracking-widest">ÚLTIMA SINCRONIZACIÓN</p>
            <p className="text-xs font-bold text-white">{format(new Date(), 'HH:mm:ss')}</p>
          </div>
          <div className="w-10 h-10 rounded-full bg-[#10b9811a] flex items-center justify-center">
            <div className="w-2 h-2 rounded-full bg-[#10b981] animate-ping" />
          </div>
        </div>
      </div>
    </div>
  </div>
  );
};
