import React, { useState, useEffect } from 'react';
import { 
  Trophy, 
  Star, 
  Calendar, 
  Download, 
  RefreshCw, 
  ChevronRight, 
  User, 
  AlertCircle, 
  CheckCircle2, 
  XCircle,
  Crown,
  History,
  PlusCircle,
  X
} from 'lucide-react';
import { scoringService } from '../services/scoringService';
import { firestoreService } from '../services/firestoreService';
import { DriverScore, DriverScoreEvent, Driver, DriverRank } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { format, startOfMonth, endOfMonth, eachDayOfInterval } from 'date-fns';
import { es } from 'date-fns/locale';
import { cn } from '../lib/utils';
import { toast } from 'sonner';

export const DriverScoring: React.FC = () => {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), 'yyyy-MM'));
  const [ranking, setRanking] = useState<DriverScore[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [selectedDriver, setSelectedDriver] = useState<DriverScore | null>(null);
  const [driverEvents, setDriverEvents] = useState<DriverScoreEvent[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [showManualPanel, setShowManualPanel] = useState(false);
  
  // Manual Event Form
  const [manualDriverId, setManualDriverId] = useState('');
  const [manualType, setManualType] = useState<DriverScoreEvent['tipo']>('AYUDA_AFLUENCIA');
  const [manualDesc, setManualDesc] = useState('');
  const [savingManual, setSavingManual] = useState(false);

  useEffect(() => {
    loadData();
  }, [selectedMonth]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [rankingData, driversData] = await Promise.all([
        scoringService.getMonthRanking(selectedMonth),
        firestoreService.getDrivers()
      ]);
      
      const sortedDrivers = driversData
        .filter(d => d.active)
        .sort((a, b) => (a.nombre || '').localeCompare(b.nombre || ''));
        
      // Ensure ranking is sorted ALPHABETICALLY by driver name as requested
      // This ensures we always show real and sorted data, no simulations.
      const alphabeticalRanking = [...rankingData].sort((a, b) => 
        (a.driver_nombre || '').localeCompare(b.driver_nombre || '')
      );
      
      setRanking(alphabeticalRanking);
      setDrivers(sortedDrivers);
    } catch (error) {
      toast.error('Error al cargar ranking');
    } finally {
      setLoading(false);
    }
  };

  const handleExport = () => {
    if (ranking.length === 0) return;
    
    const headers = ['Posición', 'Conductor', 'Categoría', 'Estrellas', 'Puntos Totales', 'Servicios', 'A Tiempo', 'Tarde', 'Adelantado', 'Cancelaciones', 'Ayudas'];
    const rows = ranking.map((s, idx) => [
      idx + 1,
      s.driver_nombre,
      s.rank,
      s.estrellas,
      s.puntos_total,
      s.total_servicios,
      s.salidas_a_tiempo,
      s.salidas_tarde,
      s.salidas_adelantado,
      s.cancelaciones,
      s.ayudas_alta_afluencia
    ]);

    const csvContent = [headers, ...rows].map(e => e.join(",")).join("\n");
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `Ranking_Conductores_${selectedMonth}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDriverClick = async (score: DriverScore) => {
    setSelectedDriver(score);
    setLoadingEvents(true);
    try {
      const events = await scoringService.getDriverEvents(score.driver_id, selectedMonth);
      setDriverEvents(events);
    } catch (error) {
      toast.error('Error al cargar historial');
    } finally {
      setLoadingEvents(false);
    }
  };

  const handleRegisterManual = async () => {
    if (!manualDriverId) return toast.error('Selecciona un conductor');
    
    setSavingManual(true);
    try {
      const driver = drivers.find(d => d.id === manualDriverId);
      if (!driver) return;

      await scoringService.addManualEvent(
        manualDriverId,
        driver.nombre,
        manualType,
        manualDesc || `Evento manual: ${manualType}`,
        profile?.nombre || 'Admin'
      );

      toast.success('Evento registrado correctamente');
      setManualDesc('');
      setManualDriverId('');
      
      // Completely refresh data
      await loadData();
      
      // Also refresh the specific history if a driver was selected
      if (selectedDriver) {
        handleDriverClick(selectedDriver);
      }
    } catch (error) {
      toast.error('Error al registrar evento');
    } finally {
      setSavingManual(false);
    }
  };

  const getRankColor = (rank: DriverRank) => {
    switch (rank) {
      case 'ORO': return 'bg-amber-500/20 text-amber-400 border-amber-500/30';
      case 'PLATA': return 'bg-slate-400/20 text-slate-300 border-slate-400/30';
      case 'BRONCE': return 'bg-orange-600/20 text-orange-400 border-orange-600/30';
      case 'ALUMINIO': return 'bg-blue-900/20 text-blue-300 border-blue-800/30';
      default: return 'bg-slate-800 text-slate-400';
    }
  };

  const getRankIcon = (rank: DriverRank) => {
    switch (rank) {
      case 'ORO': return <Crown className="w-4 h-4 text-amber-400" />;
      case 'PLATA': return <Star className="w-4 h-4 text-slate-300" />;
      case 'BRONCE': return <Star className="w-4 h-4 text-orange-400" />;
      case 'ALUMINIO': return <Star className="w-4 h-4 text-blue-300" />;
    }
  };

  const top3 = ranking.slice(0, 3);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900/50 p-6 rounded-2xl border border-slate-800">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-blue-600/20 rounded-xl flex items-center justify-center border border-blue-600/30">
            <Trophy className="text-blue-400 w-6 h-6" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-white">Puntuación de Conductores</h2>
            <p className="text-slate-400 text-sm">Ranking mensual y sistema de méritos</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="pl-10 pr-4 py-2 bg-slate-800 border border-slate-700 rounded-xl text-white focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          <button
            onClick={handleExport}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl transition-all shadow-lg shadow-blue-600/20"
          >
            <Download className="w-4 h-4" />
            Exportar
          </button>
        </div>
      </div>

      {/* Podio - Only show if specifically wanted, but user asked for alphabetical order. 
          Usually a podio implies score sorting. I will keep it for top scores but 
          ensure the main table below is clearly alphabetical. */}
      {ranking.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-end pt-8">
          {/* We calculate top 3 by score for the podio regardless of table sort */}
          {(() => {
            const byScore = [...ranking].sort((a, b) => b.puntos_total - a.puntos_total);
            const top3ByScore = byScore.slice(0, 3);
            return (
              <>
                {/* 2nd Place */}
                {top3ByScore[1] && (
                  <div className="order-2 md:order-1 bg-slate-900/40 border border-slate-800 rounded-2xl p-6 flex flex-col items-center gap-4 relative overflow-hidden group hover:border-slate-400/30 transition-all">
                    <div className="absolute top-0 left-0 w-full h-1 bg-slate-400/50" />
                    <div className="w-16 h-16 bg-slate-800 rounded-full flex items-center justify-center border-2 border-slate-400 shadow-lg shadow-slate-400/10">
                      <span className="text-2xl font-black text-slate-300">2</span>
                    </div>
                    <div className="text-center">
                      <h3 className="font-bold text-white text-lg">{top3ByScore[1].driver_nombre}</h3>
                      <div className="flex items-center justify-center gap-1 mt-1">
                        {[...Array(top3ByScore[1].estrellas)].map((_, i) => (
                          <Star key={i} className="w-4 h-4 fill-slate-300 text-slate-300" />
                        ))}
                      </div>
                    </div>
                    <div className="text-2xl font-black text-slate-300">{top3ByScore[1].puntos_total} pts</div>
                  </div>
                )}

                {/* 1st Place */}
                {top3ByScore[0] && (
                  <div className="order-1 md:order-2 bg-slate-900/60 border border-amber-500/30 rounded-2xl p-8 flex flex-col items-center gap-4 relative overflow-hidden scale-110 shadow-2xl shadow-amber-500/10 group hover:border-amber-500 transition-all">
                    <div className="absolute top-0 left-0 w-full h-2 bg-amber-500" />
                    <div className="absolute -top-2 -right-2">
                      <Crown className="w-12 h-12 text-amber-500 rotate-12 opacity-20 group-hover:opacity-40 transition-all" />
                    </div>
                    <div className="w-20 h-20 bg-amber-500/20 rounded-full flex items-center justify-center border-4 border-amber-500 shadow-xl shadow-amber-500/20">
                      <Crown className="w-10 h-10 text-amber-500" />
                    </div>
                    <div className="text-center">
                      <h3 className="font-black text-white text-xl">{top3ByScore[0].driver_nombre}</h3>
                      <div className="flex items-center justify-center gap-1 mt-1">
                        {[...Array(top3ByScore[0].estrellas)].map((_, i) => (
                          <Star key={i} className="w-5 h-5 fill-amber-500 text-amber-500" />
                        ))}
                      </div>
                    </div>
                    <div className="text-3xl font-black text-amber-500">{top3ByScore[0].puntos_total} pts</div>
                  </div>
                )}

                {/* 3rd Place */}
                {top3ByScore[2] && (
                  <div className="order-3 bg-slate-900/40 border border-slate-800 rounded-2xl p-6 flex flex-col items-center gap-4 relative overflow-hidden group hover:border-orange-600/30 transition-all">
                    <div className="absolute top-0 left-0 w-full h-1 bg-orange-600/50" />
                    <div className="w-16 h-16 bg-slate-800 rounded-full flex items-center justify-center border-2 border-orange-600 shadow-lg shadow-orange-600/10">
                      <span className="text-2xl font-black text-orange-400">3</span>
                    </div>
                    <div className="text-center">
                      <h3 className="font-bold text-white text-lg">{top3ByScore[2].driver_nombre}</h3>
                      <div className="flex items-center justify-center gap-1 mt-1">
                        {[...Array(top3ByScore[2].estrellas)].map((_, i) => (
                          <Star key={i} className="w-4 h-4 fill-orange-600 text-orange-600" />
                        ))}
                      </div>
                    </div>
                    <div className="text-2xl font-black text-orange-400">{top3ByScore[2].puntos_total} pts</div>
                  </div>
                )}
              </>
            );
          })()}
        </div>
      )}

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">
        {/* Ranking Table */}
        <div className="xl:col-span-3 bg-slate-900/50 rounded-2xl border border-slate-800 overflow-hidden">
          <div className="p-6 border-b border-slate-800 flex items-center justify-between">
            <h3 className="font-bold text-white flex items-center gap-2">
              <Trophy className="w-5 h-5 text-blue-400" />
              Ranking Completo
            </h3>
          </div>
          
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-800/50 text-slate-400 text-xs uppercase tracking-wider">
                  <th className="px-6 py-4 font-black">Pos</th>
                  <th className="px-6 py-4 font-black">Conductor (A-Z)</th>
                  <th className="px-6 py-4 font-black">Categoría</th>
                  <th className="px-6 py-4 font-black text-center">Servicios</th>
                  <th className="px-6 py-4 font-black text-center">A Tiempo</th>
                  <th className="px-6 py-4 font-black text-center">Tarde</th>
                  <th className="px-6 py-4 font-black text-center">Puntos</th>
                  <th className="px-6 py-4 font-black"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-12 text-center">
                      <RefreshCw className="w-8 h-8 text-blue-500 animate-spin mx-auto mb-2" />
                      <p className="text-slate-500">Cargando ranking...</p>
                    </td>
                  </tr>
                ) : ranking.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-12 text-center text-slate-500">
                      No hay datos de puntuación para este mes.
                    </td>
                  </tr>
                ) : (
                  ranking.map((score, idx) => (
                    <tr 
                      key={score.id} 
                      onClick={() => handleDriverClick(score)}
                      className="hover:bg-slate-800/50 transition-colors cursor-pointer group"
                    >
                      <td className="px-6 py-4">
                        <span className={cn(
                          "w-8 h-8 rounded-lg flex items-center justify-center font-black text-sm",
                          idx === 0 ? "bg-amber-500 text-amber-950" :
                          idx === 1 ? "bg-slate-400 text-slate-900" :
                          idx === 2 ? "bg-orange-600 text-orange-950" :
                          "bg-slate-800 text-slate-400"
                        )}>
                          {idx + 1}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="font-bold text-white group-hover:text-blue-400 transition-colors">{score.driver_nombre}</div>
                      </td>
                      <td className="px-6 py-4">
                        <div className={cn(
                          "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border",
                          getRankColor(score.rank)
                        )}>
                          {getRankIcon(score.rank)}
                          {score.rank}
                          <div className="flex ml-1">
                            {[...Array(score.estrellas)].map((_, i) => (
                              <Star key={i} className="w-2.5 h-2.5 fill-current" />
                            ))}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-center font-medium text-slate-300">{score.total_servicios}</td>
                      <td className="px-6 py-4 text-center">
                        <span className="text-emerald-400 font-bold">{score.salidas_a_tiempo}</span>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className="text-rose-400 font-bold">{score.salidas_tarde}</span>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <div className="text-lg font-black text-white">{score.puntos_total}</div>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <ChevronRight className="w-5 h-5 text-slate-600 group-hover:text-blue-400 transition-all group-hover:translate-x-1" />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Sidebar: Manual Events & Info */}
        <div className="space-y-6">
          {/* Manual Event Panel */}
          {(profile?.role === 'admin' || profile?.role === 'operator') && (
            <div className="bg-slate-900/50 rounded-2xl border border-slate-800 p-6">
              <h3 className="font-bold text-white flex items-center gap-2 mb-6">
                <PlusCircle className="w-5 h-5 text-emerald-400" />
                Registrar Mérito/Falta
              </h3>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2">Conductor</label>
                  <select
                    value={manualDriverId}
                    onChange={(e) => setManualDriverId(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2 text-white outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Seleccionar...</option>
                    {drivers.map(d => (
                      <option key={d.id} value={d.id}>{d.nombre}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2">Evento de Mérito (Premio)</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-4">
                    <button
                      onClick={() => setManualType('AYUDA_REEMPLAZO')}
                      className={cn(
                        "flex items-center justify-between p-3 rounded-xl border text-[10px] font-bold transition-all",
                        manualType === 'AYUDA_REEMPLAZO' ? "bg-emerald-500/20 border-emerald-500 text-emerald-400" : "bg-slate-800 border-slate-700 text-slate-400 hover:border-slate-600"
                      )}
                    >
                      <span>Ayuda con reemplazos</span>
                      <span className="text-emerald-500">+50</span>
                    </button>
                    <button
                      onClick={() => setManualType('AYUDA_ADICIONAL')}
                      className={cn(
                        "flex items-center justify-between p-3 rounded-xl border text-[10px] font-bold transition-all",
                        manualType === 'AYUDA_ADICIONAL' ? "bg-emerald-500/20 border-emerald-500 text-emerald-400" : "bg-slate-800 border-slate-700 text-slate-400 hover:border-slate-600"
                      )}
                    >
                      <span>Ayuda con adicionales</span>
                      <span className="text-emerald-500">+25</span>
                    </button>
                    <button
                      onClick={() => setManualType('HONESTIDAD')}
                      className={cn(
                        "flex items-center justify-between p-3 rounded-xl border text-[10px] font-bold transition-all",
                        manualType === 'HONESTIDAD' ? "bg-emerald-500/20 border-emerald-500 text-emerald-400" : "bg-slate-800 border-slate-700 text-slate-400 hover:border-slate-600"
                      )}
                    >
                      <span>Honestidad</span>
                      <span className="text-emerald-500">+20</span>
                    </button>
                    <button
                      onClick={() => setManualType('DISPOSICION')}
                      className={cn(
                        "flex items-center justify-between p-3 rounded-xl border text-[10px] font-bold transition-all",
                        manualType === 'DISPOSICION' ? "bg-blue-500/20 border-blue-500 text-blue-400" : "bg-slate-800 border-slate-700 text-slate-400 hover:border-slate-600"
                      )}
                    >
                      <span>Disposición</span>
                      <span className="text-blue-500">+15</span>
                    </button>
                    <button
                      onClick={() => setManualType('REPORTA_INVALIDACION')}
                      className={cn(
                        "flex items-center justify-between p-3 rounded-xl border text-[10px] font-bold transition-all",
                        manualType === 'REPORTA_INVALIDACION' ? "bg-blue-500/20 border-blue-500 text-blue-400" : "bg-slate-800 border-slate-700 text-slate-400 hover:border-slate-600"
                      )}
                    >
                      <span>Reporta invalidación</span>
                      <span className="text-blue-500">+15</span>
                    </button>
                  </div>

                  <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2">Evento de Falla (Sanción)</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      onClick={() => setManualType('NEGO_COLABORAR')}
                      className={cn(
                        "flex items-center justify-between p-3 rounded-xl border text-[10px] font-bold transition-all",
                        manualType === 'NEGO_COLABORAR' ? "bg-rose-500/20 border-rose-500 text-rose-400" : "bg-slate-800 border-slate-700 text-slate-400 hover:border-slate-600"
                      )}
                    >
                      <span>Se negó a colaborar</span>
                      <span className="text-rose-500">-50</span>
                    </button>
                    <button
                      onClick={() => setManualType('INASISTENCIA')}
                      className={cn(
                        "flex items-center justify-between p-3 rounded-xl border text-[10px] font-bold transition-all",
                        manualType === 'INASISTENCIA' ? "bg-rose-500/20 border-rose-500 text-rose-400" : "bg-slate-800 border-slate-700 text-slate-400 hover:border-slate-600"
                      )}
                    >
                      <span>No llegó al turno</span>
                      <span className="text-rose-500">-40</span>
                    </button>
                    <button
                      onClick={() => setManualType('HUYE_TIQUETE')}
                      className={cn(
                        "flex items-center justify-between p-3 rounded-xl border text-[10px] font-bold transition-all",
                        manualType === 'HUYE_TIQUETE' ? "bg-rose-500/20 border-rose-500 text-rose-400" : "bg-slate-800 border-slate-700 text-slate-400 hover:border-slate-600"
                      )}
                    >
                      <span>Huye del tiquete</span>
                      <span className="text-rose-500">-35</span>
                    </button>
                    <button
                      onClick={() => setManualType('INCUMPLE_RUTA')}
                      className={cn(
                        "flex items-center justify-between p-3 rounded-xl border text-[10px] font-bold transition-all",
                        manualType === 'INCUMPLE_RUTA' ? "bg-rose-500/20 border-rose-500 text-rose-400" : "bg-slate-800 border-slate-700 text-slate-400 hover:border-slate-600"
                      )}
                    >
                      <span>Incumple ruta</span>
                      <span className="text-rose-500">-30</span>
                    </button>
                    <button
                      onClick={() => setManualType('MALA_RESPUESTA')}
                      className={cn(
                        "flex items-center justify-between p-3 rounded-xl border text-[10px] font-bold transition-all",
                        manualType === 'MALA_RESPUESTA' ? "bg-orange-500/20 border-orange-500 text-orange-400" : "bg-slate-800 border-slate-700 text-slate-400 hover:border-slate-600"
                      )}
                    >
                      <span>Mala respuesta</span>
                      <span className="text-orange-500">-20</span>
                    </button>
                    <button
                      onClick={() => setManualType('DEJA_PASAJEROS')}
                      className={cn(
                        "flex items-center justify-between p-3 rounded-xl border text-[10px] font-bold transition-all",
                        manualType === 'DEJA_PASAJEROS' ? "bg-orange-500/20 border-orange-500 text-orange-400" : "bg-slate-800 border-slate-700 text-slate-400 hover:border-slate-600"
                      )}
                    >
                      <span>Deja pasajeros</span>
                      <span className="text-orange-500">-20</span>
                    </button>
                    <button
                      onClick={() => setManualType('CAMBIO_TURNO_SIN_AUTORIZACION')}
                      className={cn(
                        "flex items-center justify-between p-3 rounded-xl border text-[10px] font-bold transition-all",
                        manualType === 'CAMBIO_TURNO_SIN_AUTORIZACION' ? "bg-orange-500/20 border-orange-500 text-orange-400" : "bg-slate-800 border-slate-700 text-slate-400 hover:border-slate-600"
                      )}
                    >
                      <span>Cambio turno sin autoriz.</span>
                      <span className="text-orange-500">-25</span>
                    </button>
                    <button
                      onClick={() => setManualType('TALLER_SIN_PROG')}
                      className={cn(
                        "flex items-center justify-between p-3 rounded-xl border text-[10px] font-bold transition-all",
                        manualType === 'TALLER_SIN_PROG' ? "bg-slate-500/20 border-slate-500 text-slate-400" : "bg-slate-800 border-slate-700 text-slate-400 hover:border-slate-600"
                      )}
                    >
                      <span>Taller sin programar</span>
                      <span className="text-slate-500">-15</span>
                    </button>
                    <button
                      onClick={() => setManualType('NO_CONTESTA')}
                      className={cn(
                        "flex items-center justify-between p-3 rounded-xl border text-[10px] font-bold transition-all",
                        manualType === 'NO_CONTESTA' ? "bg-slate-500/20 border-slate-500 text-slate-400" : "bg-slate-800 border-slate-700 text-slate-400 hover:border-slate-600"
                      )}
                    >
                      <span>No contesta tel.</span>
                      <span className="text-slate-500">-10</span>
                    </button>
                    <button
                      onClick={() => setManualType('LLENO_SIN_AVISO')}
                      className={cn(
                        "flex items-center justify-between p-3 rounded-xl border text-[10px] font-bold transition-all",
                        manualType === 'LLENO_SIN_AVISO' ? "bg-slate-500/20 border-slate-500 text-slate-400" : "bg-slate-800 border-slate-700 text-slate-400 hover:border-slate-600"
                      )}
                    >
                      <span>Viene lleno sin aviso</span>
                      <span className="text-slate-500">-10</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2">Descripción (Opcional)</label>
                  <textarea
                    value={manualDesc}
                    onChange={(e) => setManualDesc(e.target.value)}
                    placeholder="Detalles del evento..."
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2 text-white outline-none focus:ring-2 focus:ring-blue-500 h-20 resize-none"
                  />
                </div>

                <button
                  onClick={handleRegisterManual}
                  disabled={savingManual || !manualDriverId}
                  className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl transition-all shadow-lg shadow-emerald-600/20 disabled:opacity-50"
                >
                  {savingManual ? 'Registrando...' : 'Registrar Evento'}
                </button>
              </div>
            </div>
          )}

          {/* Scoring Info */}
          <div className="bg-slate-900/50 rounded-2xl border border-slate-800 p-6">
            <h3 className="font-bold text-white flex items-center gap-2 mb-4">
              <AlertCircle className="w-5 h-5 text-blue-400" />
              Sistema de Puntos
            </h3>
            <div className="space-y-3">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Salida a tiempo</span>
                <span className="text-emerald-400 font-bold">+10</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Salida adelantada</span>
                <span className="text-blue-400 font-bold">+5</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Salida tarde</span>
                <span className="text-rose-400 font-bold">-5</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Servicio completo</span>
                <span className="text-emerald-400 font-bold">+8</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Cancelación</span>
                <span className="text-rose-500 font-bold">-15</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Driver Detail Panel (Drawer) */}
      {selectedDriver && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setSelectedDriver(null)} />
          <div className="relative w-full max-w-md bg-slate-900 h-full shadow-2xl border-l border-slate-800 flex flex-col animate-in slide-in-from-right duration-300">
            <div className="p-6 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-blue-600/20 rounded-xl flex items-center justify-center border border-blue-600/30">
                  <User className="text-blue-400 w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-white">{selectedDriver.driver_nombre}</h3>
                  <p className="text-xs text-slate-500 uppercase tracking-widest font-black">Historial {selectedMonth}</p>
                </div>
              </div>
              <button 
                onClick={() => setSelectedDriver(null)}
                className="p-2 hover:bg-slate-800 rounded-lg text-slate-400 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 grid grid-cols-2 gap-4 border-b border-slate-800 bg-slate-800/30">
              <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-700/50">
                <div className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">Puntos Totales</div>
                <div className="text-2xl font-black text-white">{selectedDriver.puntos_total}</div>
              </div>
              <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-700/50">
                <div className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">Categoría</div>
                <div className="flex items-center gap-1">
                  <span className="text-sm font-bold text-blue-400">{selectedDriver.rank}</span>
                  <div className="flex">
                    {[...Array(selectedDriver.estrellas)].map((_, i) => (
                      <Star key={i} className="w-3 h-3 fill-blue-400 text-blue-400" />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4 custom-scrollbar">
              <h4 className="text-xs font-black text-slate-500 uppercase tracking-widest flex items-center gap-2">
                <History className="w-4 h-4" />
                Eventos Recientes
              </h4>

              {loadingEvents ? (
                <div className="flex flex-col items-center justify-center py-12">
                  <RefreshCw className="w-8 h-8 text-blue-500 animate-spin mb-2" />
                  <p className="text-slate-500 text-sm">Cargando eventos...</p>
                </div>
              ) : driverEvents.length === 0 ? (
                <div className="text-center py-12 text-slate-600 italic">
                  No hay eventos registrados este mes.
                </div>
              ) : (
                <div className="space-y-3">
                  {driverEvents.map((event) => (
                    <div key={event.id} className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-4 hover:border-slate-600 transition-all">
                      <div className="flex justify-between items-start mb-2">
                        <div className={cn(
                          "px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider",
                          event.puntos > 0 ? "bg-emerald-500/20 text-emerald-400" : "bg-rose-500/20 text-rose-400"
                        )}>
                          {event.tipo.replace(/_/g, ' ')}
                        </div>
                        <div className={cn(
                          "font-black",
                          event.puntos > 0 ? "text-emerald-400" : "text-rose-400"
                        )}>
                          {event.puntos > 0 ? '+' : ''}{event.puntos}
                        </div>
                      </div>
                      <p className="text-sm text-slate-300 mb-2">{event.descripcion}</p>
                      <div className="flex items-center justify-between text-[10px] text-slate-500 font-medium">
                        <span>{format(new Date(event.fecha + 'T12:00:00'), 'dd MMM yyyy', { locale: es })}</span>
                        <span>Por: {event.registrado_por}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
