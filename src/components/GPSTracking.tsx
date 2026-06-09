import React, { useEffect, useState } from 'react';
import { 
  MapPin, 
  Navigation, 
  Activity, 
  Wifi, 
  WifiOff, 
  Search, 
  Filter,
  RefreshCw,
  Clock,
  Bus,
  ExternalLink,
  Zap
} from 'lucide-react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Vehicle, DailyOperation } from '../types';
import { format } from 'date-fns';
import { cn } from '../lib/utils';
import { toast } from 'sonner';
import { nimbusService } from '../services/nimbusService';
import { supabaseService } from '../services/supabaseService';

export const GPSTracking: React.FC = () => {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [operations, setOperations] = useState<DailyOperation[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedVehicle, setSelectedVehicle] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [geofenceEvents, setGeofenceEvents] = useState<any[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(false);

  const refreshData = async () => {
    setIsRefreshing(true);
    try {
      const today = format(new Date(), 'yyyy-MM-dd');
      
      // Fetch today's operations
      const qOps = query(collection(db, 'daily_operations'), where('fecha', '==', today));
      const opsSnap = await getDocs(qOps);
      const opsData = opsSnap.docs.map(doc => doc.data() as DailyOperation);
      setOperations(opsData);
    } catch (error) {
      console.error('Error refreshing GPS data:', error);
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    const today = format(new Date(), 'yyyy-MM-dd');
    
    // Fetch vehicles once
    const fetchVehicles = async () => {
      try {
        const snapshot = await getDocs(collection(db, 'vehicles'));
        const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Vehicle));
        setVehicles(data.sort((a, b) => (a.numero_interno || '').localeCompare(b.numero_interno || '', undefined, { numeric: true })));
        setLoading(false);
      } catch (error) {
        console.error('Error fetching vehicles:', error);
        setLoading(false);
      }
    };

    fetchVehicles();
    refreshData();

    // Auto-refresh every 2 minutes
    const interval = setInterval(refreshData, 2 * 60 * 1000);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (selectedVehicle) {
      fetchEvents();
    }
  }, [selectedVehicle]);

  const fetchEvents = async () => {
    const vehicle = vehicles.find(v => v.id === selectedVehicle);
    if (!vehicle?.nimbus_unit_id) return;

    setLoadingEvents(true);
    try {
      const today = format(new Date(), 'yyyy-MM-dd');
      const events = await nimbusService.getGeofenceEvents(today, vehicle.nimbus_unit_id);
      setGeofenceEvents(events);

      // Sync to Supabase in background
      if (events.length > 0) {
        events.forEach((event: any) => {
          supabaseService.syncNimbusEvent({
            ...event,
            vehicle_id: vehicle.id,
            numero_interno: vehicle.numero_interno,
            fecha: today
          }).catch(console.error);
        });
      }
    } catch (error) {
      console.error(error);
    } finally {
      setLoadingEvents(false);
    }
  };

  const filteredVehicles = vehicles.filter(v => 
    v.numero_interno.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (v.placa && v.placa.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const handleSyncAll = async () => {
    setSyncing(true);
    try {
      const today = format(new Date(), 'yyyy-MM-dd');
      const results = await nimbusService.syncOperations(today, operations);
      toast.success(`Sincronización completada: ${results.success} unidades actualizadas.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Error al sincronizar');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-black text-white tracking-tighter flex items-center gap-3">
            <Navigation className="w-8 h-8 text-amber-500" />
            Seguimiento GPS & Nimbus
          </h2>
          <p className="text-slate-500 text-xs font-bold uppercase tracking-[0.2em] mt-1">
            Monitoreo en tiempo real e integración con Wialon
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={refreshData}
            disabled={isRefreshing}
            className="flex items-center gap-2 px-4 py-3 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-2xl font-black uppercase text-xs tracking-widest transition-all disabled:opacity-50"
          >
            <RefreshCw className={cn("w-4 h-4", isRefreshing && "animate-spin")} />
            🔄 Actualizar
          </button>
          <button
            onClick={handleSyncAll}
            disabled={syncing}
            className="flex items-center gap-2 px-6 py-3 bg-amber-600 hover:bg-amber-500 text-white rounded-2xl font-black uppercase text-xs tracking-widest transition-all shadow-lg shadow-amber-600/20 disabled:opacity-50"
          >
            {syncing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
            Sincronizar Todo
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 h-[calc(100vh-250px)]">
        {/* Vehicle List Sidebar */}
        <div className="lg:col-span-4 bg-slate-900/50 border border-slate-800 rounded-[2.5rem] flex flex-col overflow-hidden">
          <div className="p-6 border-b border-slate-800 space-y-4">
            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
              <input 
                type="text"
                placeholder="Buscar móvil..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-12 pr-4 py-3 text-sm text-white outline-none focus:border-amber-500/50 transition-all"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] font-black text-slate-500 uppercase tracking-widest px-1">
              <span>Vehículos ({filteredVehicles.length})</span>
              <div className="flex gap-3">
                <span className="flex items-center gap-1 text-emerald-500">
                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  {filteredVehicles.filter(v => v.nimbus_unit_id).length} Vinculados
                </span>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-2">
            {filteredVehicles.map((vehicle) => {
              const isLinked = !!vehicle.nimbus_unit_id;
              const isSelected = selectedVehicle === vehicle.id;
              const op = operations.find(o => o.vehicle_id === vehicle.id);
              
              return (
                <button
                  key={vehicle.id}
                  onClick={() => setSelectedVehicle(vehicle.id || null)}
                  className={cn(
                    "w-full flex items-center justify-between p-4 rounded-2xl border transition-all text-left group",
                    isSelected 
                      ? "bg-amber-600/10 border-amber-500/50 shadow-lg shadow-amber-900/10" 
                      : "bg-slate-950/50 border-slate-800 hover:border-slate-700"
                  )}
                >
                  <div className="flex items-center gap-4">
                    <div className={cn(
                      "w-12 h-12 rounded-xl flex items-center justify-center font-black transition-all",
                      isSelected ? "bg-amber-500 text-white" : "bg-slate-800 text-slate-400 group-hover:bg-slate-700"
                    )}>
                      {vehicle.numero_interno}
                    </div>
                    <div>
                      <p className="text-sm font-black text-white uppercase tracking-tight">Móvil {vehicle.numero_interno}</p>
                      <p className="text-[10px] text-slate-500 font-bold font-mono">{vehicle.placa || 'SIN PLACA'}</p>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    {isLinked ? (
                      <Wifi className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <WifiOff className="w-4 h-4 text-slate-700" />
                    )}
                    <span className={cn(
                      "text-[8px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded",
                      op?.status === 'OPERATIVO' ? "bg-emerald-500/20 text-emerald-400" :
                      op?.status === 'RETRASADO' ? "bg-amber-500/20 text-amber-400" : "bg-slate-800 text-slate-500"
                    )}>
                      {op?.status || 'SIN TURNO'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Map Placeholder / Detail Area */}
        <div className="lg:col-span-8 space-y-6 flex flex-col">
          <div className="flex-1 bg-slate-900/50 border border-slate-800 rounded-[2.5rem] relative overflow-hidden group">
            {/* Mock Map Background */}
            <div className="absolute inset-0 opacity-20 pointer-events-none">
              <div className="absolute inset-0" style={{ 
                backgroundImage: 'radial-gradient(#334155 1px, transparent 1px)', 
                backgroundSize: '30px 30px' 
              }} />
            </div>

            {/* Map UI Elements */}
            <div className="absolute inset-0 flex items-center justify-center">
              {!selectedVehicle ? (
                <div className="text-center space-y-4 max-w-xs animate-in fade-in zoom-in duration-700">
                  <div className="w-20 h-20 bg-slate-800/50 rounded-full flex items-center justify-center mx-auto border border-slate-700">
                    <MapPin className="w-10 h-10 text-slate-600" />
                  </div>
                  <div>
                    <h3 className="text-lg font-black text-white uppercase tracking-tighter">Seleccione un vehículo</h3>
                    <p className="text-xs text-slate-500 font-medium leading-relaxed mt-2">
                      Haga clic en un móvil de la lista para ver su ubicación y estado de sincronización con Nimbus.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="relative w-full h-full p-8 flex flex-col">
                  {/* Mock Vehicle Marker */}
                  <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
                    <div className="relative">
                      <div className="absolute -inset-4 bg-amber-500/20 rounded-full animate-ping" />
                      <div className="relative w-12 h-12 bg-amber-500 rounded-2xl flex items-center justify-center shadow-2xl shadow-amber-500/50 border-2 border-white/20">
                        <Bus className="w-6 h-6 text-white" />
                      </div>
                      <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 whitespace-nowrap">
                        <span className="bg-slate-900 border border-slate-700 text-white text-[10px] font-black px-3 py-1 rounded-lg shadow-xl uppercase tracking-widest">
                          Móvil {vehicles.find(v => v.id === selectedVehicle)?.numero_interno}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Info Overlay */}
                  <div className="mt-auto grid grid-cols-1 md:grid-cols-3 gap-4 animate-in slide-in-from-bottom-8 duration-500">
                    <div className="bg-slate-950/90 backdrop-blur-md border border-slate-800 p-5 rounded-3xl">
                      <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Estado Nimbus</p>
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center">
                          <Activity className="w-5 h-5 text-emerald-500" />
                        </div>
                        <div>
                          <p className="text-sm font-black text-white">Sincronizado</p>
                          <p className="text-[10px] text-slate-500 font-bold">ID: {vehicles.find(v => v.id === selectedVehicle)?.nimbus_unit_id || 'N/A'}</p>
                        </div>
                      </div>
                    </div>

                    <div className="bg-slate-950/90 backdrop-blur-md border border-slate-800 p-5 rounded-3xl">
                      <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Última Posición</p>
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center">
                          <MapPin className="w-5 h-5 text-blue-500" />
                        </div>
                        <div>
                          <p className="text-sm font-black text-white">Vía Pontezuela</p>
                          <p className="text-[10px] text-slate-500 font-bold">Hace 2 minutos</p>
                        </div>
                      </div>
                    </div>

                    <div className="bg-slate-950/90 backdrop-blur-md border border-slate-800 p-5 rounded-3xl">
                      <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Operación Actual</p>
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-purple-500/10 flex items-center justify-center">
                          <Clock className="w-5 h-5 text-purple-500" />
                        </div>
                        <div>
                          <p className="text-sm font-black text-white">En Ruta</p>
                          <p className="text-[10px] text-slate-500 font-bold">Destino: Medellín</p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Geofence Events Timeline */}
                  <div className="mt-6 bg-slate-950/50 border border-slate-800 rounded-3xl p-6 flex-1 overflow-hidden flex flex-col">
                    <h4 className="text-xs font-black text-white uppercase tracking-widest mb-4 flex items-center gap-2">
                      <Activity className="w-4 h-4 text-amber-500" />
                      Eventos de Geocercas (Hoy)
                    </h4>
                    <div className="flex-1 overflow-y-auto space-y-3 pr-2 custom-scrollbar">
                      {loadingEvents ? (
                        <div className="flex items-center justify-center py-10">
                          <RefreshCw className="w-6 h-6 text-slate-700 animate-spin" />
                        </div>
                      ) : geofenceEvents.length > 0 ? (
                        geofenceEvents.map((event, idx) => (
                          <div key={idx} className="flex items-center justify-between p-3 bg-slate-900/50 border border-slate-800 rounded-xl">
                            <div className="flex items-center gap-3">
                              <div className={cn(
                                "w-2 h-2 rounded-full",
                                event.type === 'enter' ? "bg-emerald-500" : "bg-rose-500"
                              )} />
                              <div>
                                <p className="text-xs font-black text-white uppercase tracking-tight">{event.geofence}</p>
                                <p className="text-[9px] text-slate-500 font-bold uppercase tracking-widest">
                                  {event.type === 'enter' ? 'Entrada' : 'Salida'}
                                </p>
                              </div>
                            </div>
                            <span className="text-xs font-mono font-bold text-amber-500">{event.time}</span>
                          </div>
                        ))
                      ) : (
                        <div className="text-center py-10">
                          <p className="text-[10px] text-slate-600 font-black uppercase">Sin eventos registrados</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Map Controls */}
            <div className="absolute top-6 right-6 flex flex-col gap-2">
              <button className="p-3 bg-slate-900 border border-slate-800 rounded-2xl text-slate-400 hover:text-white hover:bg-slate-800 transition-all shadow-xl">
                <RefreshCw className="w-5 h-5" />
              </button>
              <button className="p-3 bg-slate-900 border border-slate-800 rounded-2xl text-slate-400 hover:text-white hover:bg-slate-800 transition-all shadow-xl">
                <ExternalLink className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Integration Status Footer */}
          <div className="bg-blue-600/10 border border-blue-500/20 p-6 rounded-[2.5rem] flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-blue-600/20 rounded-2xl flex items-center justify-center">
                <Zap className="w-6 h-6 text-blue-400" />
              </div>
              <div>
                <h4 className="text-sm font-black text-white uppercase tracking-widest">Conectividad con Nimbus Activa</h4>
                <p className="text-xs text-slate-400 font-medium">Los datos se están enviando a la API de Wialon cada vez que hay cambios en el rodamiento.</p>
              </div>
            </div>
            <button 
              onClick={() => window.open('https://nimbus.wialon.com', '_blank')}
              className="px-6 py-3 bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-black uppercase tracking-widest rounded-xl transition-all border border-slate-800"
            >
              Abrir Nimbus Web
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
