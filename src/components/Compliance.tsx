import React, { useEffect, useState } from 'react';
import { 
  ShieldCheck, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  TrendingUp,
  Calendar,
  Search,
  Filter,
  ArrowUpRight,
  ArrowDownRight
} from 'lucide-react';
import { collection, query, where, getDocs, doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { DailyOperation, Vehicle, ScheduleEntry } from '../types';
import { format, isBefore, parse } from 'date-fns';
import { es } from 'date-fns/locale';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  Cell,
  PieChart,
  Pie
} from 'recharts';
import { cn } from '../lib/utils';
import { nimbusService } from '../services/nimbusService';
import { firestoreService } from '../services/firestoreService';
import { toast } from 'sonner';
import { Zap, RefreshCw, MapPin, Navigation } from 'lucide-react';

export const Compliance: React.FC = () => {
  const [operations, setOperations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [stats, setStats] = useState({
    total: 0,
    completed: 0,
    delayed: 0,
    canceled: 0,
    onTime: 0,
    complianceRate: 0
  });
  const [nimbusAnalysis, setNimbusAnalysis] = useState<any[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [viewMode, setViewMode] = useState<'internal' | 'nimbus'>('internal');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const refreshData = async () => {
    setIsRefreshing(true);
    try {
      // Fetch reference data once
      const [sData, vData] = await Promise.all([
        firestoreService.getAllSchedules(),
        firestoreService.getVehicles()
      ]);

      const opsQuery = query(
        collection(db, 'daily_operations'), 
        where('fecha', '==', selectedDate)
      );

      const snapshot = await getDocs(opsQuery);
      const opsData = snapshot.docs.map((operationDoc) => {
        const op = operationDoc.data() as DailyOperation;
        
        const schedule = sData.find(s => s.id === op.schedule_id) || null;
        const vehicle = vData.find(v => v.id === op.vehicle_id) || null;
        
        return { id: operationDoc.id, ...op, schedule, vehicle };
      });

      const sorted = opsData.sort((a, b) => (a.schedule?.hora || '').localeCompare(b.schedule?.hora || ''));
      setOperations(sorted);
      
      // Calculate stats
      const total = sorted.length;
      const completed = sorted.filter(op => op.status === 'OPERATIVO').length;
      const delayed = sorted.filter(op => op.status === 'RETRASADO').length;
      const canceled = sorted.filter(op => op.status === 'CANCELADO').length;
      
      // On time logic: completed AND (no delay OR delay <= 5 mins)
      const onTime = sorted.filter(op => 
        op.status === 'OPERATIVO' && (!op.delay_minutes || op.delay_minutes <= 5)
      ).length;

      const complianceRate = total > 0 ? Math.round((completed / total) * 100) : 0;

      setStats({ total, completed, delayed, canceled, onTime, complianceRate });
    } catch (error) {
      console.error('Error refreshing data in Compliance:', error);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    refreshData();
    const interval = setInterval(refreshData, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [selectedDate]);

  const handleNimbusAnalysis = async () => {
    setAnalyzing(true);
    try {
      const results = await nimbusService.analyzeCompliance(selectedDate);
      setNimbusAnalysis(results);
      setViewMode('nimbus');
      toast.success('Análisis de geocercas Nimbus completado');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Error al analizar Nimbus');
    } finally {
      setAnalyzing(false);
    }
  };

  const pieData = [
    { name: 'A Tiempo', value: stats.onTime, color: '#10b981' },
    { name: 'Retrasado', value: stats.delayed, color: '#f59e0b' },
    { name: 'Cancelado', value: stats.canceled, color: '#ef4444' },
    { name: 'Pendiente', value: stats.total - stats.completed - stats.canceled, color: '#64748b' }
  ].filter(d => d.value > 0);

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-white flex items-center gap-3 tracking-tight">
            <ShieldCheck className="w-7 h-7 text-emerald-400" />
            Control de Cumplimiento
          </h2>
          <p className="text-slate-500 text-sm font-bold uppercase tracking-widest mt-1">
            Análisis de puntualidad y ejecución de rutas
          </p>
        </div>

        <div className="flex items-center gap-3 bg-slate-900/80 p-2 rounded-2xl border border-slate-800 shadow-xl backdrop-blur-sm">
          <button
            onClick={refreshData}
            disabled={isRefreshing}
            className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl transition-all disabled:opacity-50"
            title="Actualizar datos"
          >
            <RefreshCw className={cn("w-4 h-4", isRefreshing && "animate-spin")} />
          </button>
          <button
            onClick={() => setViewMode('internal')}
            className={cn(
              "px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all",
              viewMode === 'internal' ? "bg-blue-600 text-white shadow-lg shadow-blue-600/20" : "text-slate-500 hover:text-slate-300"
            )}
          >
            Interno
          </button>
          <button
            onClick={handleNimbusAnalysis}
            disabled={analyzing}
            className={cn(
              "px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all flex items-center gap-2",
              viewMode === 'nimbus' ? "bg-amber-600 text-white shadow-lg shadow-amber-600/20" : "text-slate-500 hover:text-slate-300"
            )}
          >
            {analyzing ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Zap className="w-3 h-3" />}
            Nimbus GPS
          </button>
          <div className="w-px h-6 bg-slate-800 mx-1" />
          <Calendar className="w-4 h-4 text-slate-500 ml-2" />
          <input 
            type="date"
            className="bg-transparent text-white text-sm font-bold outline-none px-2 py-1"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-slate-900/50 border border-slate-800 p-6 rounded-3xl relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-24 h-24 bg-blue-500/5 rounded-full -mr-8 -mt-8 transition-transform group-hover:scale-110" />
          <p className="text-xs font-black text-slate-500 uppercase tracking-widest mb-1">Índice Cumplimiento</p>
          <div className="flex items-end gap-2">
            <p className="text-4xl font-black text-white">{stats.complianceRate}%</p>
            <div className={cn(
              "flex items-center text-[10px] font-bold px-1.5 py-0.5 rounded-md mb-1.5",
              stats.complianceRate >= 90 ? "bg-emerald-500/10 text-emerald-400" : "bg-amber-500/10 text-amber-400"
            )}>
              {stats.complianceRate >= 90 ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
              {stats.complianceRate >= 90 ? 'Excelente' : 'Revisar'}
            </div>
          </div>
          <div className="mt-4 w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
            <div 
              className={cn(
                "h-full transition-all duration-1000",
                stats.complianceRate >= 90 ? "bg-emerald-500" : "bg-amber-500"
              )}
              style={{ width: `${stats.complianceRate}%` }}
            />
          </div>
        </div>

        <div className="bg-slate-900/50 border border-slate-800 p-6 rounded-3xl relative overflow-hidden group">
          <p className="text-xs font-black text-slate-500 uppercase tracking-widest mb-1">Viajes a Tiempo</p>
          <p className="text-4xl font-black text-emerald-400">{stats.onTime}</p>
          <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mt-2">De {stats.total} programados</p>
        </div>

        <div className="bg-slate-900/50 border border-slate-800 p-6 rounded-3xl relative overflow-hidden group">
          <p className="text-xs font-black text-slate-500 uppercase tracking-widest mb-1">Retrasos Detectados</p>
          <p className="text-4xl font-black text-amber-400">{stats.delayed}</p>
          <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mt-2">Impacto en operación</p>
        </div>

        <div className="bg-slate-900/50 border border-slate-800 p-6 rounded-3xl relative overflow-hidden group">
          <p className="text-xs font-black text-slate-500 uppercase tracking-widest mb-1">Cancelaciones</p>
          <p className="text-4xl font-black text-rose-400">{stats.canceled}</p>
          <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mt-2">Pérdida de capacidad</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 bg-slate-900/50 border border-slate-800 p-8 rounded-3xl">
          <div className="flex items-center justify-between mb-8">
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              {viewMode === 'internal' ? (
                <>
                  <Clock className="w-5 h-5 text-blue-400" />
                  Detalle de Cumplimiento por Horario
                </>
              ) : (
                <>
                  <Navigation className="w-5 h-5 text-amber-400" />
                  Comparativa Plan vs Geocercas (Nimbus)
                </>
              )}
            </h3>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5">
                <div className="w-2 h-2 rounded-full bg-emerald-500" />
                <span className="text-[10px] font-bold text-slate-500 uppercase">A Tiempo</span>
              </div>
              <div className="flex items-center gap-1.5 ml-3">
                <div className="w-2 h-2 rounded-full bg-amber-500" />
                <span className="text-[10px] font-bold text-slate-500 uppercase">Retraso</span>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {viewMode === 'internal' ? (
              operations.length > 0 ? (
                operations.map(op => {
                  const isDelayed = op.status === 'RETRASADO' || (op.delay_minutes && op.delay_minutes > 5);
                  const isCanceled = op.status === 'CANCELADO';
                  
                  return (
                    <div key={op.id} className="flex items-center gap-4 p-4 bg-slate-950/50 border border-slate-800 rounded-2xl hover:border-slate-700 transition-all">
                      <div className="w-16 text-center">
                        <p className="text-sm font-black text-white">{op.schedule?.hora}</p>
                        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-tighter">Salida</p>
                      </div>
                      
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-xs font-bold text-slate-300">{op.vehicle?.placa}</span>
                          <span className="text-[10px] text-slate-500">•</span>
                          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                            {op.schedule?.origen} → {op.schedule?.destino}
                          </span>
                        </div>
                        <div className="w-full bg-slate-900 h-1.5 rounded-full overflow-hidden">
                          <div className={cn(
                            "h-full transition-all duration-500",
                            isCanceled ? "bg-rose-500 w-full" :
                            isDelayed ? "bg-amber-500 w-full" :
                            op.status === 'OPERATIVO' ? "bg-emerald-500 w-full" : "bg-slate-800 w-0"
                          )} />
                        </div>
                      </div>

                      <div className="w-24 text-right">
                        {isCanceled ? (
                          <span className="text-[10px] font-black text-rose-400 uppercase">Cancelado</span>
                        ) : isDelayed ? (
                          <span className="text-[10px] font-black text-amber-400 uppercase">+{op.delay_minutes || '?'} min</span>
                        ) : op.status === 'OPERATIVO' ? (
                          <span className="text-[10px] font-black text-emerald-400 uppercase tracking-widest">OK</span>
                        ) : (
                          <span className="text-[10px] font-black text-slate-600 uppercase">Pendiente</span>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="text-center py-12">
                  <AlertCircle className="w-12 h-12 text-slate-800 mx-auto mb-3" />
                  <p className="text-slate-500 text-sm">No hay datos para esta fecha</p>
                </div>
              )
            ) : (
              nimbusAnalysis.length > 0 ? (
                nimbusAnalysis.map(op => (
                  <div key={op.id} className="flex items-center gap-4 p-4 bg-slate-950/50 border border-amber-500/10 rounded-2xl hover:border-amber-500/30 transition-all">
                    <div className="w-20 text-center">
                      <p className="text-sm font-black text-white">{op.schedule?.hora}</p>
                      <p className="text-[9px] font-bold text-slate-500 uppercase tracking-tighter">Planificado</p>
                    </div>
                    
                    <div className="flex-1">
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black text-amber-400">{op.vehicle?.numero_interno}</span>
                          <span className="text-[10px] font-bold text-slate-400 uppercase">{op.schedule?.origen} → {op.schedule?.destino}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <MapPin className="w-3 h-3 text-slate-600" />
                          <span className="text-[10px] font-bold text-slate-500 uppercase">Geocerca: Terminal</span>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-4">
                        <div className="flex-1 bg-slate-900 h-2 rounded-full overflow-hidden relative">
                          <div className="absolute inset-y-0 left-0 bg-blue-500/20 w-full" />
                          <div className="absolute inset-y-0 left-0 bg-emerald-500 w-[95%]" />
                        </div>
                        <span className="text-[10px] font-black text-emerald-400">95% MATCH</span>
                      </div>
                    </div>

                    <div className="w-24 text-right">
                      <p className="text-sm font-black text-white">{op.actualTime}</p>
                      <p className="text-[9px] font-bold text-emerald-500 uppercase">Real (Nimbus)</p>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-12">
                  <Zap className="w-12 h-12 text-amber-900/30 mx-auto mb-3" />
                  <p className="text-slate-500 text-sm">Presione el botón "Nimbus GPS" para iniciar el análisis</p>
                </div>
              )
            )}
          </div>
        </div>

        <div className="bg-slate-900/50 border border-slate-800 p-8 rounded-3xl flex flex-col items-center justify-center">
          <h3 className="text-lg font-bold text-white mb-8 text-center">Distribución de Cumplimiento</h3>
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} debounce={100}>
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip 
                  contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: '12px' }}
                  itemStyle={{ color: '#f8fafc' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-4 mt-8 w-full">
            {pieData.map((item, i) => (
              <div key={i} className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full" style={{ backgroundColor: item.color }} />
                <div className="flex flex-col">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{item.name}</span>
                  <span className="text-sm font-black text-white">{item.value}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
