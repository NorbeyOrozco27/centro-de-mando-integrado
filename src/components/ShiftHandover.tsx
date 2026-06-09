import React, { useState, useEffect, useMemo } from 'react';
import { 
  ClipboardList, 
  Plus, 
  Search, 
  Calendar as CalendarIcon, 
  Users, 
  Bus, 
  Wrench, 
  AlertTriangle, 
  FileText, 
  Save, 
  Trash2, 
  Clock,
  CheckCircle2,
  X,
  ChevronDown,
  ChevronUp,
  History,
  Info,
  RefreshCw,
  Zap
} from 'lucide-react';
import { firestoreService } from '../services/firestoreService';
import { notificationService } from '../services/notificationService';
import { useAuth } from '../contexts/AuthContext';
import { Driver, Vehicle, ScheduleTable, ShiftHandover as ShiftHandoverType } from '../types';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { cn } from '../lib/utils';

export const ShiftHandover: React.FC = () => {
  const { profile } = useAuth();
  const [handovers, setHandovers] = useState<ShiftHandoverType[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNewModal, setShowNewModal] = useState(false);
  const [selectedDate, setSelectedDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  
  // Master data for selection
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [tables, setTables] = useState<ScheduleTable[]>([]);

  // Form State
  const [newHandover, setNewHandover] = useState<Omit<ShiftHandoverType, 'id'>>({
    fecha: format(new Date(), 'yyyy-MM-dd'),
    hora: format(new Date(), 'HH:mm'),
    usuario_id: profile?.id || '',
    usuario_nombre: profile?.nombre || '',
    conductores: [],
    reemplazos: [],
    taller: [],
    mantenimiento: [],
    tablas_faltantes: [],
    ordenes_operaciones: [],
    notas_generales: []
  });

  useEffect(() => {
    loadData();
    loadHandovers();
  }, [selectedDate]);

  const loadData = async () => {
    try {
      const [dData, vData, tData] = await Promise.all([
        firestoreService.getDrivers(),
        firestoreService.getVehicles(),
        firestoreService.getTables()
      ]);
      setDrivers(dData.filter(d => d.active));
      setVehicles(vData.filter(v => v.active));
      setTables(tData);
    } catch (error) {
      console.error('Error loading master data:', error);
    }
  };

  const loadHandovers = async () => {
    setLoading(true);
    try {
      const data = await firestoreService.getShiftHandovers(selectedDate);
      setHandovers(data.sort((a: any, b: any) => (b.hora || '').localeCompare(a.hora || '')));
    } catch (error) {
      console.error('Error loading handovers:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!profile) return;
    
    try {
      const handoverToSave = {
        ...newHandover,
        usuario_id: profile.id,
        usuario_nombre: profile.nombre,
        fecha: format(new Date(), 'yyyy-MM-dd'),
        hora: format(new Date(), 'HH:mm')
      };
      
      await firestoreService.createShiftHandover(handoverToSave);
      toast.success('Entrega de turno guardada correctamente');
      
      // Auto-notify with DETAILED MESSAGE
      let telegramMsg = `🔔 <b>ENTREGA DE TURNO</b>\n`;
      telegramMsg += `━━━━━━━━━━━━━━━━━━\n`;
      telegramMsg += `👤 <b>Despachador:</b> ${profile.nombre}\n`;
      telegramMsg += `📅 <b>Fecha:</b> ${handoverToSave.fecha}\n`;
      telegramMsg += `⏰ <b>Hora:</b> ${handoverToSave.hora}\n\n`;

      if (handoverToSave.conductores.length > 0) {
        telegramMsg += `👥 <b>CONDUCTORES NOVEDADES:</b>\n`;
        handoverToSave.conductores.forEach(c => {
          telegramMsg += `• ${c.nombre} (${c.estado}): ${c.observaciones || 'Sin obs'}\n`;
        });
        telegramMsg += `\n`;
      }

      if (handoverToSave.reemplazos.length > 0) {
        telegramMsg += `🔄 <b>REEMPLAZOS ACTIVOS:</b>\n`;
        handoverToSave.reemplazos.forEach(r => {
          telegramMsg += `• Móvil ${r.numero_interno} covers Tabla ${r.tabla_numero} (${r.zona})\n`;
          if (r.observaciones) telegramMsg += `  <i>Obs: ${r.observaciones}</i>\n`;
        });
        telegramMsg += `\n`;
      }

      if (handoverToSave.taller.length > 0) {
        telegramMsg += `🛠️ <b>VEHÍCULOS EN TALLER:</b>\n`;
        handoverToSave.taller.forEach(t => {
          telegramMsg += `• Móvil ${t.numero_interno} (${t.estado_taller.replace(/_/g, ' ')}): ${t.observaciones || 'Sin obs'}\n`;
        });
        telegramMsg += `\n`;
      }

      if (handoverToSave.tablas_faltantes.length > 0) {
        telegramMsg += `🚩 <b>TABLAS FALTANTES:</b>\n`;
        handoverToSave.tablas_faltantes.forEach(tf => {
          telegramMsg += `• Tabla ${tf.numero_tabla} (${tf.zona}): ${tf.observaciones || 'Sin obs'}\n`;
        });
        telegramMsg += `\n`;
      }

      if (handoverToSave.ordenes_operaciones.length > 0) {
        telegramMsg += `📝 <b>ORDENES DE OPERACIONES:</b>\n`;
        
        // Group by priority
        const high = handoverToSave.ordenes_operaciones.filter(o => o.prioridad === 'ALTA');
        const med = handoverToSave.ordenes_operaciones.filter(o => o.prioridad === 'MEDIA');
        const low = handoverToSave.ordenes_operaciones.filter(o => o.prioridad === 'BAJA' || !o.prioridad);

        if (high.length > 0) {
          telegramMsg += `🚨 <i>URGENTE:</i>\n`;
          high.forEach(o => telegramMsg += `  - ${o.descripcion}\n`);
        }
        if (med.length > 0) {
          telegramMsg += `⚠️ <i>MEDIANAMENTE URGENTE:</i>\n`;
          med.forEach(o => telegramMsg += `  - ${o.descripcion}\n`);
        }
        if (low.length > 0) {
          telegramMsg += `ℹ️ <i>LIGERAMENTE URGENTE:</i>\n`;
          low.forEach(o => telegramMsg += `  - ${o.descripcion}\n`);
        }
        telegramMsg += `\n`;
      }

      if (Array.isArray(handoverToSave.notas_generales) && handoverToSave.notas_generales.length > 0) {
        telegramMsg += `🗒️ <b>NOTAS GENERALES:</b>\n`;
        
        const high = handoverToSave.notas_generales.filter(n => n && n.prioridad === 'ALTA');
        const med = handoverToSave.notas_generales.filter(n => n && n.prioridad === 'MEDIA');
        const low = handoverToSave.notas_generales.filter(n => n && n.prioridad === 'BAJA');

        if (high.length > 0) {
          telegramMsg += `🚨 <i>ALTA:</i>\n`;
          high.forEach(n => telegramMsg += `  - ${n.descripcion}\n`);
        }
        if (med.length > 0) {
          telegramMsg += `⚠️ <i>MEDIA:</i>\n`;
          med.forEach(n => telegramMsg += `  - ${n.descripcion}\n`);
        }
        if (low.length > 0) {
          telegramMsg += `ℹ️ <i>BAJA:</i>\n`;
          low.forEach(n => telegramMsg += `  - ${n.descripcion}\n`);
        }
        telegramMsg += `\n`;
      }

      telegramMsg += `━━━━━━━━━━━━━━━━━━`;
      
      await notificationService.notifyNovedad(telegramMsg);
      
      setShowNewModal(false);
      loadHandovers();
      
      // Reset form
      setNewHandover({
        fecha: format(new Date(), 'yyyy-MM-dd'),
        hora: format(new Date(), 'HH:mm'),
        usuario_id: profile.id,
        usuario_nombre: profile.nombre,
        conductores: [],
        reemplazos: [],
        taller: [],
        mantenimiento: [],
        tablas_faltantes: [],
        ordenes_operaciones: [],
        notas_generales: []
      });
    } catch (error) {
      console.error('Error saving handover:', error);
      toast.error('Error al guardar la entrega de turno');
    }
  };

  // Helper to add items to arrays
  const addItem = (section: keyof Omit<ShiftHandoverType, 'id' | 'fecha' | 'hora' | 'usuario_id' | 'usuario_nombre'>, item: any) => {
    setNewHandover(prev => {
      const current = Array.isArray(prev[section]) ? (prev[section] as any[]) : [];
      return {
        ...prev,
        [section]: [...current, item]
      };
    });
  };

  const removeItem = (section: keyof Omit<ShiftHandoverType, 'id' | 'fecha' | 'hora' | 'usuario_id' | 'usuario_nombre'>, index: number) => {
    setNewHandover(prev => {
      const current = Array.isArray(prev[section]) ? (prev[section] as any[]) : [];
      return {
        ...prev,
        [section]: current.filter((_, i) => i !== index)
      };
    });
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-slate-900/50 p-6 rounded-3xl border border-slate-800 backdrop-blur-xl">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center shadow-lg shadow-blue-900/20">
            <ClipboardList className="w-6 h-6 text-blue-400" />
          </div>
          <div>
            <h2 className="text-2xl font-black text-white tracking-tighter uppercase">Entrega de Turno</h2>
            <p className="text-slate-500 text-xs font-bold uppercase tracking-widest">Bitácora de despacho y novedades</p>
          </div>
        </div>
        
        <div className="flex items-center gap-3 w-full md:w-auto">
          <div className="flex items-center gap-3 bg-slate-800 p-1.5 rounded-xl border-2 border-slate-700 shadow-inner group focus-within:border-blue-500/50 transition-all">
            <CalendarIcon className="w-5 h-5 text-blue-400 ml-2 group-hover:scale-110 transition-transform" />
            <input 
              type="date"
              className="bg-transparent border-none text-white text-sm font-black outline-none p-1 cursor-pointer [color-scheme:dark]"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
          </div>
          <button 
            onClick={() => setShowNewModal(true)}
            className="flex-1 md:flex-none bg-blue-600 hover:bg-blue-500 text-white px-6 py-3 rounded-xl flex items-center justify-center gap-2 text-sm font-black transition-all active:scale-95 shadow-lg shadow-blue-900/20"
          >
            <Plus className="w-5 h-5" />
            Nueva Entrega
          </button>
        </div>
      </div>

      {/* History List */}
      <div className="grid grid-cols-1 gap-6">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 bg-slate-900/20 rounded-3xl border border-slate-800/50">
            <Clock className="w-10 h-10 text-blue-500 animate-spin mb-4" />
            <p className="text-slate-400 font-medium">Cargando bitácora...</p>
          </div>
        ) : handovers.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 bg-slate-900/20 rounded-3xl border border-slate-800/50 border-dashed">
            <div className="w-16 h-16 rounded-full bg-slate-800 flex items-center justify-center mb-4">
              <History className="w-8 h-8 text-slate-600" />
            </div>
            <p className="text-slate-400 font-bold uppercase tracking-widest text-sm">No hay entregas registradas para este día</p>
            <button 
              onClick={() => setShowNewModal(true)}
              className="mt-4 text-blue-400 hover:text-blue-300 text-xs font-black uppercase tracking-widest transition-colors"
            >
              Crear la primera entrega del día
            </button>
          </div>
        ) : (
          handovers.map((handover) => (
            <div key={handover.id} className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-xl hover:border-slate-700 transition-all group">
              {/* Handover Header */}
              <div className="p-6 border-b border-slate-800 bg-slate-800/30 flex justify-between items-center">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-xl bg-blue-600/10 border border-blue-500/20 flex items-center justify-center">
                    <Clock className="w-5 h-5 text-blue-400" />
                  </div>
                  <div>
                    <h4 className="text-lg font-black text-white tracking-tighter uppercase">Entrega a las {handover.hora}</h4>
                    <p className="text-slate-500 text-[10px] font-bold uppercase tracking-widest">Despachador: {handover.usuario_nombre}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[10px] font-black uppercase tracking-widest">
                    Completado
                  </span>
                </div>
              </div>

              {/* Handover Content */}
              <div className="p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {/* Conductores */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-blue-400 mb-2">
                    <Users className="w-4 h-4" />
                    <span className="text-xs font-black uppercase tracking-widest">Conductores</span>
                  </div>
                  {Array.isArray(handover.conductores) && handover.conductores.length > 0 ? (
                    <div className="space-y-2">
                      {handover.conductores.map((c, i) => (
                        <div key={`cond-${handover.id}-${i}`} className="bg-slate-950 p-3 rounded-xl border border-slate-800 flex flex-col gap-1">
                          <div className="flex justify-between items-center">
                            <span className="text-xs font-bold text-white uppercase">{c.nombre}</span>
                            <span className={cn(
                              "text-[8px] font-black px-1.5 py-0.5 rounded uppercase",
                              c.estado === 'DISPONIBLE' ? "bg-emerald-500/20 text-emerald-400" : "bg-amber-500/20 text-amber-400"
                            )}>
                              {c.estado}
                            </span>
                          </div>
                          {c.observaciones && <p className="text-[10px] text-slate-500 italic">{c.observaciones}</p>}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[10px] text-slate-600 uppercase font-bold italic">Sin novedades de conductores</p>
                  )}
                </div>

                {/* Reemplazos */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-amber-400 mb-2">
                    <RefreshCw className="w-4 h-4" />
                    <span className="text-xs font-black uppercase tracking-widest">Reemplazos</span>
                  </div>
                  {Array.isArray(handover.reemplazos) && handover.reemplazos.length > 0 ? (
                    <div className="space-y-2">
                      {handover.reemplazos.map((r, i) => (
                        <div key={`reemp-${handover.id}-${i}`} className="bg-slate-950 p-3 rounded-xl border border-slate-800 flex flex-col gap-1">
                          <div className="flex justify-between items-center">
                            <span className="text-xs font-bold text-white uppercase">Móvil {r.numero_interno}</span>
                            <span className="text-[8px] font-black bg-blue-500/20 text-blue-400 px-1.5 py-0.5 rounded uppercase">
                              Tabla {r.tabla_numero}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-400 font-medium uppercase tracking-tighter">Zona: {r.zona}</p>
                          {r.observaciones && <p className="text-[10px] text-slate-500 italic">{r.observaciones}</p>}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[10px] text-slate-600 uppercase font-bold italic">Sin reemplazos activos</p>
                  )}
                </div>

                {/* Taller */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-rose-400 mb-2">
                    <Wrench className="w-4 h-4" />
                    <span className="text-xs font-black uppercase tracking-widest">En Taller</span>
                  </div>
                  {Array.isArray(handover.taller) && handover.taller.length > 0 ? (
                    <div className="space-y-2">
                      {handover.taller.map((t, i) => (
                        <div key={`taller-${handover.id}-${i}`} className="bg-slate-950 p-3 rounded-xl border border-slate-800 flex flex-col gap-1">
                          <div className="flex justify-between items-center">
                            <span className="text-xs font-bold text-white uppercase">Móvil {t.numero_interno}</span>
                            <span className="text-[8px] font-black bg-rose-500/20 text-rose-400 px-1.5 py-0.5 rounded uppercase">
                              {t.estado_taller?.replace(/_/g, ' ') || 'TALLER'}
                            </span>
                          </div>
                          {t.observaciones && <p className="text-[10px] text-slate-500 italic">{t.observaciones}</p>}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[10px] text-slate-600 uppercase font-bold italic">Sin vehículos en taller</p>
                  )}
                </div>

                {/* Mantenimiento */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-emerald-400 mb-2">
                    <CalendarIcon className="w-4 h-4" />
                    <span className="text-xs font-black uppercase tracking-widest">Mantenimiento</span>
                  </div>
                  {Array.isArray(handover.mantenimiento) && handover.mantenimiento.length > 0 ? (
                    <div className="space-y-2">
                      {handover.mantenimiento.map((m, i) => (
                        <div key={`mant-${handover.id}-${i}`} className="bg-slate-950 p-3 rounded-xl border border-slate-800 flex flex-col gap-1">
                          <div className="flex justify-between items-center">
                            <span className="text-xs font-bold text-white uppercase">Móvil {m.numero_interno}</span>
                            <span className="text-[8px] font-black bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded uppercase">
                              {m.fecha_programada}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-400 font-medium uppercase tracking-tighter">Zona: {m.zona}</p>
                          {m.observaciones && <p className="text-[10px] text-slate-500 italic">{m.observaciones}</p>}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[10px] text-slate-600 uppercase font-bold italic">Sin mantenimientos programados</p>
                  )}
                </div>

                {/* Tablas Faltantes */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-slate-400 mb-2">
                    <AlertTriangle className="w-4 h-4" />
                    <span className="text-xs font-black uppercase tracking-widest">Tablas Faltantes</span>
                  </div>
                  {Array.isArray(handover.tablas_faltantes) && handover.tablas_faltantes.length > 0 ? (
                    <div className="space-y-2">
                      {handover.tablas_faltantes.map((tf, i) => (
                        <div key={`falt-${handover.id}-${i}`} className="bg-slate-950 p-3 rounded-xl border border-slate-800 flex flex-col gap-1">
                          <div className="flex justify-between items-center">
                            <span className="text-xs font-bold text-white uppercase">Tabla {tf.numero_tabla}</span>
                            <span className="text-[8px] font-black bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded uppercase">
                              {tf.zona}
                            </span>
                          </div>
                          {tf.observaciones && <p className="text-[10px] text-slate-500 italic">{tf.observaciones}</p>}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[10px] text-slate-600 uppercase font-bold italic">Todas las tablas asignadas</p>
                  )}
                </div>

                {/* Ordenes de Operaciones */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-purple-400 mb-2">
                    <Zap className="w-4 h-4" />
                    <span className="text-xs font-black uppercase tracking-widest">Ordenes de Op.</span>
                  </div>
                  {Array.isArray(handover.ordenes_operaciones) && handover.ordenes_operaciones.length > 0 ? (
                    <div className="space-y-2">
                      {handover.ordenes_operaciones.map((o, i) => (
                        <div key={i} className={cn(
                          "p-3 rounded-xl border flex flex-col gap-1 transition-all",
                          o.prioridad === 'ALTA' ? "bg-rose-500/10 border-rose-500/20" :
                          o.prioridad === 'MEDIA' ? "bg-amber-500/10 border-amber-500/20" :
                          "bg-slate-950 border-slate-800"
                        )}>
                          <div className="flex justify-between items-center">
                            <span className={cn(
                              "text-[8px] font-black px-1.5 py-0.5 rounded uppercase",
                              o.prioridad === 'ALTA' ? "bg-rose-500/20 text-rose-500" :
                              o.prioridad === 'MEDIA' ? "bg-amber-500/20 text-amber-500" :
                              "bg-purple-500/20 text-purple-400"
                            )}>
                              {o.tipo?.replace(/_/g, ' ') || 'ORDEN'}
                            </span>
                            {o.prioridad && (
                              <span className={cn(
                                "text-[7px] font-black uppercase tracking-tighter",
                                o.prioridad === 'ALTA' ? "text-rose-400" :
                                o.prioridad === 'MEDIA' ? "text-amber-400" :
                                "text-slate-500"
                              )}>
                                {o.prioridad === 'ALTA' ? 'URGENTE' : o.prioridad === 'MEDIA' ? 'MEDIANA' : 'LEVE'}
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-slate-300 font-medium leading-relaxed">{o.descripcion}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[10px] text-slate-600 uppercase font-bold italic">Sin órdenes especiales</p>
                  )}
                </div>
              </div>

              {/* Notas Generales */}
              {handover.notas_generales && (Array.isArray(handover.notas_generales) ? handover.notas_generales.length > 0 : true) && (
                <div className="px-6 pb-6 pt-2 border-t border-slate-800/50">
                  <div className="flex items-center gap-2 text-blue-400 mb-3">
                    <FileText className="w-4 h-4" />
                    <span className="text-[10px] font-black uppercase tracking-widest">Notas Generales Detalladas</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {Array.isArray(handover.notas_generales) ? (
                      handover.notas_generales.map((n, i) => (
                        <div key={`nota-${handover.id}-${i}`} className={cn(
                          "p-3 rounded-xl border flex flex-col gap-1 transition-all",
                          n.prioridad === 'ALTA' ? "bg-rose-500/10 border-rose-500/20" :
                          n.prioridad === 'MEDIA' ? "bg-amber-500/10 border-amber-500/20" :
                          "bg-blue-500/5 border-blue-500/10"
                        )}>
                          <div className="flex justify-between items-center mb-1">
                            <span className={cn(
                              "text-[7px] font-black uppercase px-1.5 py-0.5 rounded",
                              n.prioridad === 'ALTA' ? "bg-rose-500/20 text-rose-500" :
                              n.prioridad === 'MEDIA' ? "bg-amber-500/20 text-amber-500" :
                              "bg-blue-500/20 text-blue-400"
                            )}>
                              {n.prioridad}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-300 font-medium leading-relaxed">{n.descripcion}</p>
                        </div>
                      ))
                    ) : (
                      // Handle legacy string format
                      <div className="col-span-full bg-blue-500/5 border border-blue-500/10 p-3 rounded-xl">
                        <p className="text-[10px] text-slate-300 leading-relaxed">{(handover.notas_generales as any).toString()}</p>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* New Handover Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-md p-4">
          <div className="bg-[#0f172a] border border-slate-800 w-full max-w-5xl rounded-[2.5rem] shadow-[0_0_100px_rgba(0,0,0,0.5)] overflow-hidden animate-in zoom-in duration-300 flex flex-col h-[90vh] max-h-[90vh]">
            {/* Header */}
            <div className="p-6 border-b border-slate-800 bg-[#0f172a]/50 backdrop-blur-xl flex justify-between items-center">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-2xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center">
                  <Plus className="w-5 h-5 text-blue-400" />
                </div>
                <div>
                  <h3 className="text-xl font-black text-white tracking-tighter uppercase">Nueva Entrega de Turno</h3>
                  <p className="text-slate-500 text-[10px] font-bold uppercase tracking-widest mt-0.5">Registrar novedades para el siguiente turno</p>
                </div>
              </div>
              <button 
                onClick={() => setShowNewModal(false)}
                className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-500 hover:text-white hover:border-slate-600 transition-all"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Content */}
            <div className="flex-1 overflow-y-auto p-6 space-y-8 custom-scrollbar">
              {/* Conductores Section */}
              <section className="space-y-4">
                <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                  <div className="flex items-center gap-2 text-blue-400">
                    <Users className="w-5 h-5" />
                    <h4 className="text-sm font-black uppercase tracking-widest">Conductores</h4>
                  </div>
                  <button 
                    onClick={() => addItem('conductores', { driver_id: '', nombre: '', estado: 'DISPONIBLE', observaciones: '' })}
                    className="text-[10px] font-black text-blue-400 hover:text-blue-300 uppercase tracking-widest flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> Agregar
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {newHandover.conductores.map((c, i) => (
                    <div key={i} className="bg-slate-900/50 p-4 rounded-2xl border border-slate-800 space-y-3 relative group">
                      <button 
                        onClick={() => removeItem('conductores', i)}
                        className="absolute top-2 right-2 p-1 text-slate-600 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-all"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <div className="grid grid-cols-2 gap-3">
                        <select 
                          className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
                          value={c.driver_id}
                          onChange={(e) => {
                            const driver = drivers.find(d => d.id === e.target.value);
                            const updated = [...newHandover.conductores];
                            updated[i] = { ...updated[i], driver_id: e.target.value, nombre: driver?.nombre || '' };
                            setNewHandover(prev => ({ ...prev, conductores: updated }));
                          }}
                        >
                          <option value="">Seleccionar Conductor</option>
                          {drivers.map(d => <option key={d.id} value={d.id}>{d.nombre}</option>)}
                        </select>
                        <select 
                          className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
                          value={c.estado}
                          onChange={(e) => {
                            const updated = [...newHandover.conductores];
                            updated[i] = { ...updated[i], estado: e.target.value as any };
                            setNewHandover(prev => ({ ...prev, conductores: updated }));
                          }}
                        >
                          <option value="DISPONIBLE">DISPONIBLE</option>
                          <option value="INCAPACITADO">INCAPACITADO</option>
                          <option value="LICENCIA">LICENCIA</option>
                          <option value="PERMISO">PERMISO</option>
                        </select>
                      </div>
                      <input 
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
                        placeholder="Observaciones..."
                        value={c.observaciones}
                        onChange={(e) => {
                          const updated = [...newHandover.conductores];
                          updated[i] = { ...updated[i], observaciones: e.target.value };
                          setNewHandover(prev => ({ ...prev, conductores: updated }));
                        }}
                      />
                    </div>
                  ))}
                </div>
              </section>

              {/* Reemplazos Section */}
              <section className="space-y-4">
                <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                  <div className="flex items-center gap-2 text-amber-400">
                    <RefreshCw className="w-5 h-5" />
                    <h4 className="text-sm font-black uppercase tracking-widest">Reemplazos</h4>
                  </div>
                  <button 
                    onClick={() => addItem('reemplazos', { vehicle_id: '', numero_interno: '', tabla_numero: '', zona: '', observaciones: '' })}
                    className="text-[10px] font-black text-amber-400 hover:text-amber-300 uppercase tracking-widest flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> Agregar
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {newHandover.reemplazos.map((r, i) => (
                    <div key={i} className="bg-slate-900/50 p-4 rounded-2xl border border-slate-800 space-y-3 relative group">
                      <button 
                        onClick={() => removeItem('reemplazos', i)}
                        className="absolute top-2 right-2 p-1 text-slate-600 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-all"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <div className="grid grid-cols-2 gap-3">
                        <select 
                          className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
                          value={r.vehicle_id}
                          onChange={(e) => {
                            const vehicle = vehicles.find(v => v.id === e.target.value);
                            const updated = [...newHandover.reemplazos];
                            updated[i] = { ...updated[i], vehicle_id: e.target.value, numero_interno: vehicle?.numero_interno || '' };
                            setNewHandover(prev => ({ ...prev, reemplazos: updated }));
                          }}
                        >
                          <option value="">Seleccionar Móvil</option>
                          {vehicles.map(v => (
                            <option 
                              key={v.id} 
                              value={v.id}
                              disabled={v.status === 'TALLER'}
                              style={{ color: v.status === 'TALLER' ? '#ef4444' : 'inherit' }}
                            >
                              {v.numero_interno} {v.status === 'TALLER' ? '(EN TALLER)' : ''}
                            </option>
                          ))}
                        </select>
                        <input 
                          className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
                          placeholder="Nº Tabla"
                          value={r.tabla_numero}
                          onChange={(e) => {
                            const updated = [...newHandover.reemplazos];
                            updated[i] = { ...updated[i], tabla_numero: e.target.value };
                            setNewHandover(prev => ({ ...prev, reemplazos: updated }));
                          }}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <select 
                          className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
                          value={r.zona}
                          onChange={(e) => {
                            const updated = [...newHandover.reemplazos];
                            updated[i] = { ...updated[i], zona: e.target.value };
                            setNewHandover(prev => ({ ...prev, reemplazos: updated }));
                          }}
                        >
                          <option value="">Zona</option>
                          <option value="MEDELLÍN NORTE">MEDELLÍN NORTE</option>
                          <option value="MEDELLÍN SUR">MEDELLÍN SUR</option>
                          <option value="RIONEGRO">RIONEGRO</option>
                          <option value="OTROS">OTROS</option>
                        </select>
                        <input 
                          className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
                          placeholder="Observaciones..."
                          value={r.observaciones}
                          onChange={(e) => {
                            const updated = [...newHandover.reemplazos];
                            updated[i] = { ...updated[i], observaciones: e.target.value };
                            setNewHandover(prev => ({ ...prev, reemplazos: updated }));
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Taller Section */}
              <section className="space-y-4">
                <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                  <div className="flex items-center gap-2 text-rose-400">
                    <Wrench className="w-5 h-5" />
                    <h4 className="text-sm font-black uppercase tracking-widest">En Taller</h4>
                  </div>
                  <button 
                    onClick={() => addItem('taller', { vehicle_id: '', numero_interno: '', estado_taller: 'NO_SALE', observaciones: '' })}
                    className="text-[10px] font-black text-rose-400 hover:text-rose-300 uppercase tracking-widest flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> Agregar
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {newHandover.taller.map((t, i) => (
                    <div key={i} className="bg-slate-900/50 p-4 rounded-2xl border border-slate-800 space-y-3 relative group">
                      <button 
                        onClick={() => removeItem('taller', i)}
                        className="absolute top-2 right-2 p-1 text-slate-600 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-all"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <div className="grid grid-cols-2 gap-3">
                        <select 
                          className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
                          value={t.vehicle_id}
                          onChange={(e) => {
                            const vehicle = vehicles.find(v => v.id === e.target.value);
                            const updated = [...newHandover.taller];
                            updated[i] = { ...updated[i], vehicle_id: e.target.value, numero_interno: vehicle?.numero_interno || '' };
                            setNewHandover(prev => ({ ...prev, taller: updated }));
                          }}
                        >
                          <option value="">Seleccionar Móvil</option>
                          {vehicles.map(v => (
                            <option 
                              key={v.id} 
                              value={v.id}
                              disabled={v.status === 'TALLER'}
                              style={{ color: v.status === 'TALLER' ? '#ef4444' : 'inherit' }}
                            >
                              {v.numero_interno} {v.status === 'TALLER' ? '(EN TALLER)' : ''}
                            </option>
                          ))}
                        </select>
                        <select 
                          className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
                          value={t.estado_taller}
                          onChange={(e) => {
                            const updated = [...newHandover.taller];
                            updated[i] = { ...updated[i], estado_taller: e.target.value as any };
                            setNewHandover(prev => ({ ...prev, taller: updated }));
                          }}
                        >
                          <option value="NO_SALE">NO SALE</option>
                          <option value="SALE_OTRO_TURNO">SALE OTRO TURNO</option>
                          <option value="SALE_RECORRIDO">SALE RECORRIDO</option>
                          <option value="SALE_DOBLE">SALE DOBLE</option>
                        </select>
                      </div>
                      <input 
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
                        placeholder="Observaciones..."
                        value={t.observaciones}
                        onChange={(e) => {
                          const updated = [...newHandover.taller];
                          updated[i] = { ...updated[i], observaciones: e.target.value };
                          setNewHandover(prev => ({ ...prev, taller: updated }));
                        }}
                      />
                    </div>
                  ))}
                </div>
              </section>

              {/* Mantenimiento Section */}
              <section className="space-y-4">
                <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                  <div className="flex items-center gap-2 text-emerald-400">
                    <CalendarIcon className="w-5 h-5" />
                    <h4 className="text-sm font-black uppercase tracking-widest">Mantenimiento Programado</h4>
                  </div>
                  <button 
                    onClick={() => addItem('mantenimiento', { vehicle_id: '', numero_interno: '', fecha_programada: format(new Date(), 'yyyy-MM-dd'), zona: '', observaciones: '' })}
                    className="text-[10px] font-black text-emerald-400 hover:text-emerald-300 uppercase tracking-widest flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> Agregar
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {newHandover.mantenimiento.map((m, i) => (
                    <div key={i} className="bg-slate-900/50 p-4 rounded-2xl border border-slate-800 space-y-3 relative group">
                      <button 
                        onClick={() => removeItem('mantenimiento', i)}
                        className="absolute top-2 right-2 p-1 text-slate-600 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-all"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <div className="grid grid-cols-2 gap-3">
                        <select 
                          className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
                          value={m.vehicle_id}
                          onChange={(e) => {
                            const vehicle = vehicles.find(v => v.id === e.target.value);
                            const updated = [...newHandover.mantenimiento];
                            updated[i] = { ...updated[i], vehicle_id: e.target.value, numero_interno: vehicle?.numero_interno || '' };
                            setNewHandover(prev => ({ ...prev, mantenimiento: updated }));
                          }}
                        >
                          <option value="">Seleccionar Móvil</option>
                          {vehicles.map(v => (
                            <option 
                              key={v.id} 
                              value={v.id}
                              disabled={v.status === 'TALLER'}
                              style={{ color: v.status === 'TALLER' ? '#ef4444' : 'inherit' }}
                            >
                              {v.numero_interno} {v.status === 'TALLER' ? '(EN TALLER)' : ''}
                            </option>
                          ))}
                        </select>
                        <input 
                          type="date"
                          className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-blue-500 [color-scheme:dark]"
                          value={m.fecha_programada}
                          onChange={(e) => {
                            const updated = [...newHandover.mantenimiento];
                            updated[i] = { ...updated[i], fecha_programada: e.target.value };
                            setNewHandover(prev => ({ ...prev, mantenimiento: updated }));
                          }}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <select 
                          className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
                          value={m.zona}
                          onChange={(e) => {
                            const updated = [...newHandover.mantenimiento];
                            updated[i] = { ...updated[i], zona: e.target.value };
                            setNewHandover(prev => ({ ...prev, mantenimiento: updated }));
                          }}
                        >
                          <option value="">Zona</option>
                          <option value="MEDELLÍN NORTE">MEDELLÍN NORTE</option>
                          <option value="MEDELLÍN SUR">MEDELLÍN SUR</option>
                          <option value="RIONEGRO">RIONEGRO</option>
                          <option value="OTROS">OTROS</option>
                        </select>
                        <input 
                          className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
                          placeholder="Observaciones..."
                          value={m.observaciones}
                          onChange={(e) => {
                            const updated = [...newHandover.mantenimiento];
                            updated[i] = { ...updated[i], observaciones: e.target.value };
                            setNewHandover(prev => ({ ...prev, mantenimiento: updated }));
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Tablas Faltantes Section */}
              <section className="space-y-4">
                <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                  <div className="flex items-center gap-2 text-slate-400">
                    <AlertTriangle className="w-5 h-5" />
                    <h4 className="text-sm font-black uppercase tracking-widest">Tablas Faltantes</h4>
                  </div>
                  <button 
                    onClick={() => addItem('tablas_faltantes', { numero_tabla: '', zona: '', observaciones: '' })}
                    className="text-[10px] font-black text-slate-400 hover:text-slate-300 uppercase tracking-widest flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> Agregar
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {newHandover.tablas_faltantes.map((tf, i) => (
                    <div key={i} className="bg-slate-900/50 p-4 rounded-2xl border border-slate-800 space-y-3 relative group">
                      <button 
                        onClick={() => removeItem('tablas_faltantes', i)}
                        className="absolute top-2 right-2 p-1 text-slate-600 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-all"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <div className="grid grid-cols-2 gap-3">
                        <input 
                          className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
                          placeholder="Nº Tabla"
                          value={tf.numero_tabla}
                          onChange={(e) => {
                            const updated = [...newHandover.tablas_faltantes];
                            updated[i] = { ...updated[i], numero_tabla: e.target.value };
                            setNewHandover(prev => ({ ...prev, tablas_faltantes: updated }));
                          }}
                        />
                        <select 
                          className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
                          value={tf.zona}
                          onChange={(e) => {
                            const updated = [...newHandover.tablas_faltantes];
                            updated[i] = { ...updated[i], zona: e.target.value };
                            setNewHandover(prev => ({ ...prev, tablas_faltantes: updated }));
                          }}
                        >
                          <option value="">Zona</option>
                          <option value="MEDELLÍN NORTE">MEDELLÍN NORTE</option>
                          <option value="MEDELLÍN SUR">MEDELLÍN SUR</option>
                          <option value="RIONEGRO">RIONEGRO</option>
                          <option value="OTROS">OTROS</option>
                        </select>
                      </div>
                      <input 
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
                        placeholder="Observaciones..."
                        value={tf.observaciones}
                        onChange={(e) => {
                          const updated = [...newHandover.tablas_faltantes];
                          updated[i] = { ...updated[i], observaciones: e.target.value };
                          setNewHandover(prev => ({ ...prev, tablas_faltantes: updated }));
                        }}
                      />
                    </div>
                  ))}
                </div>
              </section>

              {/* Ordenes de Operaciones Section */}
              <section className="space-y-4">
                <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                  <div className="flex items-center gap-2 text-purple-400">
                    <Zap className="w-5 h-5" />
                    <h4 className="text-sm font-black uppercase tracking-widest">Ordenes de Operaciones</h4>
                  </div>
                  <button 
                    onClick={() => addItem('ordenes_operaciones', { tipo: 'OTRO', descripcion: '', prioridad: 'BAJA' })}
                    className="text-[10px] font-black text-purple-400 hover:text-purple-300 uppercase tracking-widest flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> Agregar
                  </button>
                </div>
                <div className="space-y-4">
                  {newHandover.ordenes_operaciones.map((o, i) => (
                    <div key={i} className={cn(
                      "p-4 rounded-2xl border transition-all relative group",
                      o.prioridad === 'ALTA' ? "bg-rose-500/5 border-rose-500/20" :
                      o.prioridad === 'MEDIA' ? "bg-amber-500/5 border-amber-500/20" :
                      "bg-slate-900/50 border-slate-800"
                    )}>
                      <button 
                        onClick={() => removeItem('ordenes_operaciones', i)}
                        className="absolute top-4 right-4 p-1 text-slate-600 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-all"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Tipo de Orden</label>
                          <select 
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-purple-500"
                            value={o.tipo}
                            onChange={(e) => {
                              const updated = [...newHandover.ordenes_operaciones];
                              updated[i] = { ...updated[i], tipo: e.target.value as any };
                              setNewHandover(prev => ({ ...prev, ordenes_operaciones: updated }));
                            }}
                          >
                            <option value="PARAR_DESPACHOS">PARAR DESPACHOS</option>
                            <option value="CAPACITACION">CAPACITACION</option>
                            <option value="DESCARGOS">DESCARGOS</option>
                            <option value="OTRO">OTRO</option>
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Prioridad / Urgencia</label>
                          <select 
                            className={cn(
                              "w-full bg-slate-950 border rounded-lg px-3 py-2 text-xs font-bold outline-none",
                              o.prioridad === 'ALTA' ? "border-rose-500 text-rose-500" :
                              o.prioridad === 'MEDIA' ? "border-amber-500 text-amber-500" :
                              "border-slate-700 text-slate-400"
                            )}
                            value={o.prioridad}
                            onChange={(e) => {
                              const updated = [...newHandover.ordenes_operaciones];
                              updated[i] = { ...updated[i], prioridad: e.target.value as any };
                              setNewHandover(prev => ({ ...prev, ordenes_operaciones: updated }));
                            }}
                          >
                            <option value="ALTA">🚨 URGENTE</option>
                            <option value="MEDIA">⚠️ MEDIANA URGENCIA</option>
                            <option value="BAJA">ℹ️ LIGERAMENTE URGENTE</option>
                          </select>
                        </div>

                        <div className="md:col-span-2 space-y-1">
                          <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Detalle de la Orden</label>
                          <textarea 
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-purple-500 min-h-[60px]"
                            placeholder="Descripción de la orden..."
                            value={o.descripcion}
                            onChange={(e) => {
                              const updated = [...newHandover.ordenes_operaciones];
                              updated[i] = { ...updated[i], descripcion: e.target.value };
                              setNewHandover(prev => ({ ...prev, ordenes_operaciones: updated }));
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Notas Generales Section */}
              <section className="space-y-4">
                <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                  <div className="flex items-center gap-2 text-blue-400">
                    <FileText className="w-5 h-5" />
                    <h4 className="text-sm font-black uppercase tracking-widest">Notas Generales</h4>
                  </div>
                  <button 
                    onClick={() => addItem('notas_generales', { descripcion: '', prioridad: 'BAJA' })}
                    className="text-[10px] font-black text-blue-400 hover:text-blue-300 uppercase tracking-widest flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> Agregar Nota
                  </button>
                </div>
                
                <div className="space-y-4">
                  {newHandover.notas_generales.map((n, i) => (
                    <div key={i} className={cn(
                      "p-4 rounded-2xl border transition-all relative group shadow-sm",
                      n.prioridad === 'ALTA' ? "bg-rose-500/5 border-rose-500/20" :
                      n.prioridad === 'MEDIA' ? "bg-amber-500/5 border-amber-500/20" :
                      "bg-blue-500/5 border-blue-500/10"
                    )}>
                      <button 
                        onClick={() => removeItem('notas_generales', i)}
                        className="absolute top-4 right-4 p-1 text-slate-600 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-all"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>

                      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                        <div className="md:col-span-1 space-y-1">
                          <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Prioridad</label>
                          <select 
                            className={cn(
                              "w-full bg-slate-950 border rounded-lg px-3 py-2 text-xs font-bold outline-none",
                              n.prioridad === 'ALTA' ? "border-rose-500 text-rose-500" :
                              n.prioridad === 'MEDIA' ? "border-amber-500 text-amber-500" :
                              "border-blue-500/30 text-blue-400"
                            )}
                            value={n.prioridad}
                            onChange={(e) => {
                              const updated = [...newHandover.notas_generales];
                              updated[i] = { ...updated[i], prioridad: e.target.value as any };
                              setNewHandover(prev => ({ ...prev, notas_generales: updated }));
                            }}
                          >
                            <option value="ALTA">🚨 ALTA</option>
                            <option value="MEDIA">⚠️ MEDIA</option>
                            <option value="BAJA">ℹ️ BAJA</option>
                          </select>
                        </div>
                        <div className="md:col-span-3 space-y-1">
                          <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Contenido de la Nota</label>
                          <textarea 
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-blue-500 min-h-[60px]"
                            placeholder="Instrucción o comentario importante..."
                            value={n.descripcion}
                            onChange={(e) => {
                              const updated = [...newHandover.notas_generales];
                              updated[i] = { ...updated[i], descripcion: e.target.value };
                              setNewHandover(prev => ({ ...prev, notas_generales: updated }));
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}

                  {newHandover.notas_generales.length === 0 && (
                    <div className="text-center py-8 bg-slate-900/30 rounded-2xl border border-dashed border-slate-800">
                      <p className="text-slate-500 text-[10px] font-bold uppercase tracking-widest">Sin notas generales registradas</p>
                      <button 
                        onClick={() => addItem('notas_generales', { descripcion: '', prioridad: 'BAJA' })}
                        className="mt-2 text-blue-400 hover:text-blue-300 text-[10px] font-black uppercase tracking-widest"
                      >
                        + Agregar Nota
                      </button>
                    </div>
                  )}
                </div>
              </section>
            </div>

            {/* Footer */}
            <div className="p-6 border-t border-slate-800 bg-[#0f172a]/80 backdrop-blur-xl flex justify-end gap-3">
              <button 
                onClick={() => setShowNewModal(false)}
                className="px-6 py-3 rounded-xl text-slate-400 font-black uppercase tracking-widest text-xs hover:bg-slate-800 transition-all"
              >
                Cancelar
              </button>
              <button 
                onClick={handleSave}
                className="bg-blue-600 hover:bg-blue-500 text-white px-8 py-3 rounded-xl flex items-center gap-2 text-xs font-black uppercase tracking-widest transition-all active:scale-95 shadow-lg shadow-blue-900/20"
              >
                <Save className="w-4 h-4" />
                Guardar Entrega
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
