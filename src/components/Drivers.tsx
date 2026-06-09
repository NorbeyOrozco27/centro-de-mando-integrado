import React, { useEffect, useState } from 'react';
import { 
  Users, 
  Search, 
  Calendar, 
  Clock, 
  MapPin, 
  UserCheck, 
  UserMinus,
  AlertCircle,
  ChevronRight,
  Plus,
  X,
  Edit2,
  Trash2,
  Truck,
  MessageSquare
} from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { firestoreService } from '../services/firestoreService';
import { notificationService } from '../services/notificationService';
import { Driver, DailyOperation, ScheduleEntry, ScheduleTable, Vehicle } from '../types';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { cn } from '../lib/utils';
import { toast } from 'sonner';

export const Drivers: React.FC = () => {
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [selectedDriver, setSelectedDriver] = useState<Driver | null>(null);
  const [driverOperations, setDriverOperations] = useState<(DailyOperation & { schedule?: ScheduleEntry, table?: ScheduleTable, vehicle?: Vehicle })[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterResting, setFilterResting] = useState(false);
  const [selectedDate, setSelectedDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [showModal, setShowModal] = useState(false);
  const [editingDriver, setEditingDriver] = useState<Driver | null>(null);
  const [formData, setFormData] = useState({
    nombre: '',
    cedula: '',
    active: true,
    vehicle_titular_id: '',
    telegramChatId: '',
    tipo: 'TITULAR' as 'TITULAR' | 'RELEVANTE',
    isResting: false
  });
  const [saving, setSaving] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);

  useEffect(() => {
    fetchDrivers();
    fetchVehicles();
  }, []);

  const fetchVehicles = async () => {
    try {
      const data = await firestoreService.getVehicles();
      setVehicles(
        data
          .filter(v => v.active)
          .sort((a, b) => (a.numero_interno || '').localeCompare(b.numero_interno || '', undefined, { numeric: true }))
      );
    } catch (error) {
      console.error('Error fetching vehicles:', error);
    }
  };

  useEffect(() => {
    if (selectedDriver) {
      fetchDriverOperations(selectedDriver.id!);
    }
  }, [selectedDriver, selectedDate]);

  const fetchDrivers = async () => {
    try {
      const data = await firestoreService.getDrivers();
      setDrivers(data.sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '')));
      setLoading(false);
    } catch (error) {
      console.error('Error fetching drivers:', error);
      toast.error('Error al cargar conductores');
    }
  };

  const fetchDriverOperations = async (driverId: string) => {
    setLoading(true);
    try {
      const ops = await firestoreService.getOperationsByDriver(driverId, selectedDate);
      
      // Fetch all tables and vehicles once to avoid multiple calls
      const [allTables, allVehicles] = await Promise.all([
        firestoreService.getTables(),
        firestoreService.getVehicles()
      ]);

      // Enrich operations with schedule, table and vehicle info
      const enrichedOps = await Promise.all(ops.map(async (op) => {
        // Fetch the specific schedule entry
        let schedule = undefined;
        if (op.schedule_id) {
          const scheduleDoc = await getDoc(doc(db, 'schedules', op.schedule_id));
          schedule = scheduleDoc.exists() ? { id: scheduleDoc.id, ...scheduleDoc.data() } as ScheduleEntry : undefined;
        }
        
        let table = undefined;
        if (schedule) {
          table = allTables.find(t => t.id === schedule.table_id);
        }

        const vehicle = allVehicles.find(v => v.id === op.vehicle_id);

        return { ...op, schedule, table, vehicle };
      }));

      setDriverOperations(enrichedOps.sort((a, b) => (a.schedule?.hora || '').localeCompare(b.schedule?.hora || '')));
    } catch (error) {
      console.error('Error fetching driver operations:', error);
      toast.error('Error al cargar viajes del conductor');
    } finally {
      setLoading(false);
    }
  };

  const filteredDrivers = drivers.filter(d => {
    const matchesSearch = d.nombre.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         d.cedula.includes(searchTerm);
    const matchesResting = !filterResting || d.isResting;
    return matchesSearch && matchesResting;
  });

  const handleOpenModal = (driver?: Driver) => {
    if (driver) {
      setEditingDriver(driver);
      setFormData({
        nombre: driver.nombre,
        cedula: driver.cedula,
        active: driver.active,
        vehicle_titular_id: driver.vehicle_titular_id || '',
        telegramChatId: driver.telegramChatId || '',
        tipo: driver.tipo || 'TITULAR',
        isResting: driver.isResting || false
      });
    } else {
      setEditingDriver(null);
      setFormData({
        nombre: '',
        cedula: '',
        active: true,
        vehicle_titular_id: '',
        telegramChatId: '',
        tipo: 'TITULAR',
        isResting: false
      });
    }
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingDriver) {
        await firestoreService.updateDriver(editingDriver.id!, formData);
        toast.success('Conductor actualizado');
      } else {
        await firestoreService.createDriver(formData);
        toast.success('Conductor creado');
      }
      setShowModal(false);
      fetchDrivers();
    } catch (error) {
      console.error('Error saving driver:', error);
      toast.error('Error al guardar conductor');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (id: string) => {
    setDeleteConfirm(id);
  };

  const executeDelete = async (id: string) => {
    try {
      await firestoreService.deleteDriver(id);
      toast.success('Conductor eliminado');
      if (selectedDriver?.id === id) setSelectedDriver(null);
      fetchDrivers();
    } catch (error) {
      console.error('Error deleting driver:', error);
      toast.error('Error al eliminar conductor');
    }
  };

  const toggleResting = async (driver: Driver) => {
    try {
      const newResting = !driver.isResting;
      await firestoreService.updateDriver(driver.id!, { isResting: newResting });
      
      if (newResting) {
        toast.info(`Conductor en descanso. Recuerde asignar sus viajes a conductores relevantes.`);
        // Optional: Could trigger a reassignment flow here
      } else {
        toast.success('Conductor disponible');
      }

      fetchDrivers();
      if (selectedDriver?.id === driver.id) {
        setSelectedDriver({ ...driver, isResting: newResting });
      }
    } catch (error) {
      console.error('Error toggling resting:', error);
      toast.error('Error al cambiar estado de descanso');
    }
  };

  return (
    <div className="flex flex-col lg:flex-row gap-6 h-[calc(100vh-12rem)]">
      {/* Left Panel: Drivers List */}
      <div className="w-full lg:w-80 flex flex-col bg-slate-900/50 border border-slate-800 rounded-3xl overflow-hidden">
        <div className="p-6 border-b border-slate-800">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-blue-400" />
              Conductores
            </h3>
            <button 
              onClick={() => handleOpenModal()}
              className="p-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl transition-colors"
              title="Nuevo Conductor"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-col gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
              <input 
                type="text"
                placeholder="Buscar conductor..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-4 py-2 text-sm text-slate-300 outline-none focus:border-blue-500/50 transition-all"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <button
              onClick={() => setFilterResting(!filterResting)}
              className={cn(
                "w-full py-2 rounded-xl text-[10px] font-black uppercase tracking-[0.15em] transition-all border flex items-center justify-center gap-2",
                filterResting 
                  ? "bg-rose-500/10 border-rose-500/30 text-rose-500" 
                  : "bg-slate-950 border-slate-800 text-slate-500 hover:bg-slate-900"
              )}
            >
              <UserMinus className="w-3 h-3" />
              {filterResting ? 'Ver Todos' : 'Ver Solo Descansos'}
            </button>
          </div>
        </div>
        
        <div className="flex-1 overflow-y-auto custom-scrollbar p-2">
          {filteredDrivers.map(driver => (
            <button
              key={driver.id}
              onClick={() => setSelectedDriver(driver)}
              className={cn(
                "w-full flex items-center justify-between p-4 rounded-2xl transition-all mb-1 group",
                selectedDriver?.id === driver.id 
                  ? "bg-blue-600/10 border border-blue-500/30 text-blue-400" 
                  : "hover:bg-slate-800/50 text-slate-400 border border-transparent"
              )}
            >
              <div className="flex flex-col items-start">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm">{driver.nombre}</span>
                  {driver.isResting && (
                    <span className="bg-rose-500/20 text-rose-500 text-[8px] font-black px-1.5 py-0.5 rounded uppercase tracking-wider">
                      Descansa
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">CC: {driver.cedula}</span>
                  <span className={cn(
                    "text-[8px] font-black px-1.5 py-0.5 rounded uppercase tracking-wider",
                    driver.tipo === 'RELEVANTE' ? "bg-amber-500/10 text-amber-500" : "bg-blue-500/10 text-blue-500"
                  )}>
                    {driver.tipo || 'TITULAR'}
                  </span>
                </div>
              </div>
              <ChevronRight className={cn(
                "w-4 h-4 transition-transform",
                selectedDriver?.id === driver.id ? "translate-x-1" : "opacity-0 group-hover:opacity-100"
              )} />
            </button>
          ))}
          {filteredDrivers.length === 0 && (
            <div className="p-8 text-center">
              <p className="text-slate-500 text-sm italic">No se encontraron conductores</p>
            </div>
          )}
        </div>
      </div>

      {/* Right Panel: Driver Details & Trips */}
      <div className="flex-1 bg-slate-900/50 border border-slate-800 rounded-3xl overflow-hidden flex flex-col">
        {selectedDriver ? (
          <>
            <div className="p-6 border-b border-slate-800 bg-slate-900/30">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div>
                    <h3 className="text-2xl font-black text-white tracking-tight">
                      {selectedDriver.nombre}
                    </h3>
                    <div className="flex flex-wrap items-center gap-4 mt-2">
                      <span className={cn(
                        "text-xs font-black px-2 py-1 rounded-lg uppercase tracking-widest",
                        selectedDriver.tipo === 'RELEVANTE' ? "bg-amber-500/10 text-amber-500" : "bg-blue-500/10 text-blue-500"
                      )}>
                        {selectedDriver.tipo || 'TITULAR'}
                      </span>
                      <span className="text-xs text-slate-500 font-bold uppercase tracking-widest flex items-center gap-1">
                        CC: {selectedDriver.cedula}
                      </span>
                      {selectedDriver.telegramChatId && (
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-emerald-400 font-bold uppercase tracking-widest flex items-center gap-1">
                            <MessageSquare className="w-3 h-3" />
                            Telegram ID: {selectedDriver.telegramChatId}
                          </span>
                          <button
                            onClick={async () => {
                              const config = await firestoreService.getNotificationConfig();
                              if (!config?.telegramBotToken) {
                                toast.error("Debe configurar el Token del Bot en Ajustes primero.");
                                return;
                              }
                              const ok = await notificationService.sendTelegramMessage(
                                `🔔 <b>PRUEBA DE NOTIFICACIÓN</b>\n\nHola ${selectedDriver.nombre}, esta es una prueba de conexión desde el sistema de rodamiento.`,
                                { token: config.telegramBotToken, chat_id: selectedDriver.telegramChatId, isTest: true }
                              );
                              if (ok) toast.success(`Prueba enviada a ${selectedDriver.nombre}`);
                              else toast.error("Error al enviar. Verifique el ID y que el conductor haya iniciado el bot.");
                            }}
                            className="text-[8px] font-black bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-500 px-2 py-0.5 rounded uppercase tracking-tighter transition-all"
                          >
                            Probar
                          </button>
                        </div>
                      )}
                      {selectedDriver.vehicle_titular_id && (
                        <span className="text-xs text-blue-400 font-bold uppercase tracking-widest flex items-center gap-1">
                          <Truck className="w-3 h-3" />
                          Vehículo: {vehicles.find(v => v.id === selectedDriver.vehicle_titular_id)?.numero_interno || 'N/A'}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => toggleResting(selectedDriver)}
                      className={cn(
                        "px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all flex items-center gap-2 border",
                        selectedDriver.isResting 
                          ? "bg-rose-500/10 border-rose-500/30 text-rose-500 hover:bg-rose-500 hover:text-white" 
                          : "bg-emerald-500/10 border-emerald-500/30 text-emerald-500 hover:bg-emerald-500 hover:text-white"
                      )}
                    >
                      {selectedDriver.isResting ? <UserMinus className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
                      {selectedDriver.isResting ? 'Quitar Descanso' : 'Poner en Descanso'}
                    </button>
                    <div className="flex gap-2">
                      <button 
                        onClick={() => handleOpenModal(selectedDriver)}
                        className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl transition-colors"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => handleDelete(selectedDriver.id!)}
                        className="p-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 rounded-xl transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
                
                <div className="flex items-center gap-2 bg-slate-950 p-1.5 rounded-2xl border border-slate-800">
                  <input 
                    type="date"
                    className="bg-transparent text-white text-sm font-bold outline-none px-3 py-1.5"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
              <h4 className="text-xs font-black text-slate-500 uppercase tracking-[0.2em] mb-6 flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-400" />
                Viajes Programados para el {format(new Date(selectedDate + 'T12:00:00'), "d 'de' MMMM", { locale: es })}
              </h4>

              {driverOperations.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {driverOperations.map(op => (
                    <div key={op.id} className={cn(
                      "bg-slate-950/50 border p-5 rounded-3xl transition-all relative overflow-hidden group",
                      op.is_relevante ? "border-amber-500/30 bg-amber-500/5" : "border-slate-800 hover:border-slate-700"
                    )}>
                      {op.is_relevante && (
                        <div className="absolute top-0 right-0 bg-amber-500 text-black text-[8px] font-black px-2 py-0.5 rounded-bl-lg uppercase tracking-wider">
                          Relevante
                        </div>
                      )}
                      
                      <div className="flex justify-between items-start mb-4">
                        <div className="flex items-center gap-2 bg-blue-600/10 px-3 py-1.5 rounded-xl border border-blue-500/20">
                          <Clock className="w-4 h-4 text-blue-400" />
                          <span className="text-sm font-black text-blue-400">
                            {op.new_time || op.schedule?.hora}
                          </span>
                          {op.new_time && (
                            <span className="text-[10px] text-slate-500 line-through ml-1">{op.schedule?.hora}</span>
                          )}
                        </div>
                        <div className={cn(
                          "px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider",
                          op.status === 'OPERATIVO' ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" :
                          op.status === 'RETRASADO' ? "bg-amber-500/10 text-amber-400 border border-amber-500/20" :
                          op.status === 'CANCELADO' ? "bg-rose-500/10 text-rose-400 border border-rose-500/20" :
                          "bg-blue-500/10 text-blue-400 border border-blue-500/20"
                        )}>
                          {op.status}
                        </div>
                      </div>

                      <div className="space-y-3">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-xs font-black text-white">
                            {op.vehicle?.placa.slice(-3)}
                          </div>
                          <div>
                            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider leading-none mb-1">Vehículo</p>
                            <p className="text-sm text-white font-bold">{op.vehicle?.placa} - {op.vehicle?.numero_interno}</p>
                          </div>
                        </div>

                        <div className="pt-3 border-t border-slate-800/50">
                          <div className="flex items-center gap-2 mb-1">
                            <MapPin className="w-3.5 h-3.5 text-slate-500" />
                            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Ruta:</span>
                          </div>
                          <p className="text-sm text-white font-medium ml-5">
                            {op.schedule?.origen} → {op.schedule?.destino}
                          </p>
                          {op.schedule?.via && (
                            <p className="text-[10px] text-slate-500 italic ml-5 mt-0.5">Vía {op.schedule.via}</p>
                          )}
                        </div>

                        {op.table && (
                          <div className="pt-2">
                            <span className="text-[10px] font-black text-blue-400/60 uppercase tracking-widest bg-blue-400/5 px-2 py-0.5 rounded-md">
                              {op.table.descripcion} (T-{op.table.numero_tabla})
                            </span>
                          </div>
                        )}

                        {op.observations && (
                          <div className="mt-3 p-3 bg-slate-900/50 rounded-xl border border-slate-800/50">
                            <p className="text-[10px] font-bold text-slate-500 uppercase mb-1">Observaciones:</p>
                            <p className="text-xs text-slate-400 italic">{op.observations}</p>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-20 text-center">
                  <div className="w-20 h-20 bg-slate-800/50 rounded-full flex items-center justify-center mb-4 border border-slate-700 border-dashed">
                    <UserMinus className="w-10 h-10 text-slate-600" />
                  </div>
                  <h4 className="text-lg font-bold text-slate-400">Sin Viajes Asignados</h4>
                  <p className="text-sm text-slate-500 max-w-xs mt-2">
                    Este conductor no tiene viajes registrados para la fecha seleccionada.
                  </p>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-12">
            <Users className="w-16 h-16 text-slate-800 mb-6" />
            <h3 className="text-xl font-bold text-slate-600">Seleccione un Conductor</h3>
            <p className="text-slate-500 max-w-sm mt-2">
              Elija un conductor del panel izquierdo para ver su programación detallada, rutas y estado de cumplimiento.
            </p>
          </div>
        )}
      </div>
      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-[2.5rem] overflow-hidden shadow-2xl">
            <div className="p-8">
              <div className="flex justify-between items-center mb-8">
                <div>
                  <h3 className="text-2xl font-black text-white tracking-tight">
                    {editingDriver ? 'Editar Conductor' : 'Nuevo Conductor'}
                  </h3>
                  <p className="text-slate-500 text-sm font-medium mt-1">
                    Complete los datos del conductor
                  </p>
                </div>
                <button 
                  onClick={() => setShowModal(false)}
                  className="p-3 bg-slate-800 hover:bg-slate-700 text-slate-400 rounded-2xl transition-all"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-6">
                <div>
                  <label className="block text-xs font-black text-slate-500 uppercase tracking-[0.2em] mb-2 ml-1">
                    Tipo de Conductor
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setFormData({...formData, tipo: 'TITULAR'})}
                      className={cn(
                        "py-3 rounded-2xl font-black text-xs uppercase tracking-widest border transition-all",
                        formData.tipo === 'TITULAR' 
                          ? "bg-blue-600 border-blue-500 text-white" 
                          : "bg-slate-950 border-slate-800 text-slate-500 hover:bg-slate-900"
                      )}
                    >
                      Titular
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormData({...formData, tipo: 'RELEVANTE'})}
                      className={cn(
                        "py-3 rounded-2xl font-black text-xs uppercase tracking-widest border transition-all",
                        formData.tipo === 'RELEVANTE' 
                          ? "bg-amber-600 border-amber-500 text-white" 
                          : "bg-slate-950 border-slate-800 text-slate-500 hover:bg-slate-900"
                      )}
                    >
                      Relevante
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-500 uppercase tracking-[0.2em] mb-2 ml-1">
                    Nombre Completo
                  </label>
                  <input 
                    type="text"
                    required
                    className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-5 py-4 text-white outline-none focus:border-blue-500/50 transition-all"
                    placeholder="Ej: Juan Pérez"
                    value={formData.nombre}
                    onChange={(e) => setFormData({...formData, nombre: e.target.value})}
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-500 uppercase tracking-[0.2em] mb-2 ml-1">
                    Cédula
                  </label>
                  <input 
                    type="text"
                    required
                    className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-5 py-4 text-white outline-none focus:border-blue-500/50 transition-all"
                    placeholder="12345678"
                    value={formData.cedula}
                    onChange={(e) => setFormData({...formData, cedula: e.target.value})}
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-500 uppercase tracking-[0.2em] mb-2 ml-1">
                    Telegram Chat ID (Opcional)
                  </label>
                  <div className="relative">
                    <input 
                      type="text"
                      className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-5 py-4 text-white outline-none focus:border-blue-500/50 transition-all"
                      placeholder="Ej: 123456789"
                      value={formData.telegramChatId}
                      onChange={(e) => setFormData({...formData, telegramChatId: e.target.value})}
                    />
                    <div className="absolute right-4 top-1/2 -translate-y-1/2">
                       <MessageSquare className="w-5 h-5 text-slate-700" />
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-600 mt-2 ml-1 font-medium">
                    ID numérico para notificaciones personalizadas. El conductor debe iniciar el bot (<code>/start</code>) primero. Puede obtener su ID con <code>@userinfobot</code>.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-500 uppercase tracking-[0.2em] mb-2 ml-1">
                    Vehículo Titular (Opcional)
                  </label>
                  <select 
                    className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-5 py-4 text-white outline-none focus:border-blue-500/50 transition-all appearance-none"
                    value={formData.vehicle_titular_id}
                    onChange={(e) => setFormData({...formData, vehicle_titular_id: e.target.value})}
                  >
                    <option value="">Sin vehículo asignado</option>
                    {vehicles.map(v => (
                      <option 
                        key={v.id} 
                        value={v.id}
                        disabled={v.status === 'TALLER'}
                        style={{ color: v.status === 'TALLER' ? '#ef4444' : 'inherit' }}
                      >
                        Móvil {v.numero_interno} - {v.placa} {v.status === 'TALLER' ? '(EN TALLER)' : ''}
                      </option>
                    ))}
                  </select>
                  <p className="text-[10px] text-slate-600 mt-2 ml-1 font-medium">
                    Si asigna un vehículo, este conductor aparecerá automáticamente al programar la tabla.
                  </p>
                </div>

                <div className="flex items-center gap-3 p-4 bg-slate-950 border border-slate-800 rounded-2xl">
                  <input 
                    type="checkbox"
                    id="active"
                    className="w-5 h-5 rounded-lg bg-slate-900 border-slate-800 text-blue-600 focus:ring-blue-500/20"
                    checked={formData.active}
                    onChange={(e) => setFormData({...formData, active: e.target.checked})}
                  />
                  <label htmlFor="active" className="text-sm font-bold text-slate-300 cursor-pointer">
                    Conductor Activo
                  </label>
                </div>

                <div className="pt-4 flex gap-3">
                  <button 
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="flex-1 bg-slate-800 hover:bg-slate-700 text-white font-bold py-4 rounded-2xl transition-all"
                  >
                    Cancelar
                  </button>
                  <button 
                    type="submit"
                    disabled={saving}
                    className="flex-[2] bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-bold py-4 rounded-2xl shadow-lg shadow-blue-600/20 transition-all"
                  >
                    {saving ? 'Guardando...' : editingDriver ? 'Actualizar' : 'Crear Conductor'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-sm rounded-3xl shadow-2xl p-8 animate-in zoom-in duration-200">
            <div className="flex flex-col items-center text-center">
              <div className="w-16 h-16 bg-rose-500/10 rounded-full flex items-center justify-center mb-4 border border-rose-500/20">
                <AlertCircle className="w-8 h-8 text-rose-500" />
              </div>
              <h3 className="text-xl font-black text-white mb-2">¿Eliminar Conductor?</h3>
              <p className="text-slate-400 text-sm mb-8">
                ¿Está seguro de eliminar a este conductor? Esta acción es permanente y se perderá su historial de asignaciones.
              </p>
              <div className="flex gap-3 w-full">
                <button 
                  onClick={() => setDeleteConfirm(null)}
                  className="flex-1 py-3 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl transition-all"
                >
                  Cancelar
                </button>
                <button 
                  onClick={() => {
                    executeDelete(deleteConfirm);
                    setDeleteConfirm(null);
                  }}
                  className="flex-1 py-3 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl transition-all shadow-lg shadow-rose-900/20"
                >
                  Eliminar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
