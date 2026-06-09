import React, { useEffect, useState } from 'react';
import { firestoreService } from '../services/firestoreService';
import { History, User, Clock, FileText, AlertCircle, CheckCircle2, Trash2, Search, RefreshCw, UserCheck } from 'lucide-react';
import { format, parseISO, isValid } from 'date-fns';
import { es } from 'date-fns/locale';
import { cn } from '../lib/utils';
import { Novedad } from '../types';

export const NovedadesHistory: React.FC = () => {
  const [novedades, setNovedades] = useState<Novedad[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<string>('ALL');

  useEffect(() => {
    const fetchNovedades = async () => {
      try {
        const data = await firestoreService.getNovedades() as Novedad[];
        // Sort by date and time
        setNovedades(data.sort((a, b) => {
          const dateA = `${a.fecha}T${a.hora}`;
          const dateB = `${b.fecha}T${b.hora}`;
          return (dateB || '').localeCompare(dateA || '');
        }));
      } catch (error) {
        console.error('Error fetching novedades:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchNovedades();
  }, []);

  const getTipoIcon = (tipo: string) => {
    switch (tipo) {
      case 'CAMBIO_ESTADO': return <RefreshCw className="w-4 h-4 text-blue-400" />;
      case 'ASIGNACION': return <CheckCircle2 className="w-4 h-4 text-emerald-400" />;
      case 'ELIMINACION': return <Trash2 className="w-4 h-4 text-rose-400" />;
      case 'CONDUCTOR': return <UserCheck className="w-4 h-4 text-amber-400" />;
      default: return <AlertCircle className="w-4 h-4 text-slate-400" />;
    }
  };

  const getTipoLabel = (tipo: string) => {
    switch (tipo) {
      case 'CAMBIO_ESTADO': return 'Cambio de Estado';
      case 'ASIGNACION': return 'Asignación';
      case 'ELIMINACION': return 'Eliminación';
      case 'CONDUCTOR': return 'Conductor';
      default: return tipo;
    }
  };

  const filteredNovedades = novedades.filter(n => {
    const matchesSearch = n.descripcion.toLowerCase().includes(searchTerm.toLowerCase()) || 
                         n.usuario_nombre.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = filterType === 'ALL' || n.tipo === filterType;
    return matchesSearch && matchesType;
  });

  const formatDateTime = (fecha: string, hora: string) => {
    try {
      // If fecha is YYYY-MM-DD
      const [year, month, day] = fecha.split('-').map(Number);
      const [hours, minutes] = hora.split(':').map(Number);
      const date = new Date(year, month - 1, day, hours, minutes);
      if (!isValid(date)) return `${fecha} ${hora}`;
      return format(date, 'dd/MM/yyyy HH:mm', { locale: es });
    } catch (e) {
      return `${fecha} ${hora}`;
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="text-slate-400 font-mono text-sm animate-pulse">CARGANDO HISTORIAL DE NOVEDADES...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-700">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[#0f172a] p-6 rounded-3xl border border-slate-800/50 shadow-xl">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <div className="p-2 bg-blue-600/10 rounded-lg">
              <History className="w-5 h-5 text-blue-400" />
            </div>
            <h2 className="text-2xl font-black text-white tracking-tighter uppercase">Historial de Novedades</h2>
          </div>
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-[0.2em] ml-12">Registro centralizado de operaciones</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative group">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-focus-within:text-blue-400 transition-colors" />
            <input 
              type="text"
              placeholder="BUSCAR POR VEHÍCULO O USUARIO..."
              className="pl-10 pr-4 py-2 bg-slate-900/50 border border-slate-800 rounded-xl text-[11px] font-mono text-slate-300 outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/20 transition-all w-64 uppercase"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <div className="flex items-center gap-2 bg-slate-900/50 border border-slate-800 p-1 rounded-xl">
            <button 
              onClick={() => setFilterType('ALL')}
              className={cn(
                "px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all",
                filterType === 'ALL' ? "bg-blue-600 text-white shadow-lg shadow-blue-600/20" : "text-slate-500 hover:text-slate-300"
              )}
            >
              Todos
            </button>
            <button 
              onClick={() => setFilterType('ASIGNACION')}
              className={cn(
                "px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all",
                filterType === 'ASIGNACION' ? "bg-emerald-600 text-white shadow-lg shadow-emerald-600/20" : "text-slate-500 hover:text-slate-300"
              )}
            >
              Asignaciones
            </button>
            <button 
              onClick={() => setFilterType('CONDUCTOR')}
              className={cn(
                "px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all",
                filterType === 'CONDUCTOR' ? "bg-amber-600 text-white shadow-lg shadow-amber-600/20" : "text-slate-500 hover:text-slate-300"
              )}
            >
              Conductores
            </button>
            <button 
              onClick={() => setFilterType('CAMBIO_ESTADO')}
              className={cn(
                "px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all",
                filterType === 'CAMBIO_ESTADO' ? "bg-blue-600 text-white shadow-lg shadow-blue-600/20" : "text-slate-500 hover:text-slate-300"
              )}
            >
              Estados
            </button>
          </div>
        </div>
      </div>

      {/* Log Table */}
      <div className="bg-[#0f172a] rounded-3xl border border-slate-800/50 shadow-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-slate-900/50 border-bottom border-slate-800">
                <th className="px-6 py-4 text-left text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] border-b border-slate-800">Fecha y Hora</th>
                <th className="px-6 py-4 text-left text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] border-b border-slate-800">Tipo</th>
                <th className="px-6 py-4 text-left text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] border-b border-slate-800">Descripción</th>
                <th className="px-6 py-4 text-left text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] border-b border-slate-800">Usuario</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {filteredNovedades.length > 0 ? (
                filteredNovedades.map((n) => (
                  <tr key={n.id} className="hover:bg-slate-800/20 transition-colors group">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <Clock className="w-3.5 h-3.5 text-slate-600" />
                        <span className="text-[11px] font-mono font-bold text-slate-400">
                          {formatDateTime(n.fecha, n.hora)}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className={cn(
                        "inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-wider border",
                        n.tipo === 'ASIGNACION' ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" :
                        n.tipo === 'CAMBIO_ESTADO' ? "bg-blue-500/10 text-blue-400 border-blue-500/20" :
                        n.tipo === 'CONDUCTOR' ? "bg-amber-500/10 text-amber-400 border-amber-500/20" :
                        "bg-rose-500/10 text-rose-400 border-rose-500/20"
                      )}>
                        {getTipoIcon(n.tipo)}
                        {getTipoLabel(n.tipo)}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-1">
                        <span 
                          className="text-sm font-medium text-slate-200 group-hover:text-white transition-colors"
                          dangerouslySetInnerHTML={{ __html: n.descripcion.replace(/\n/g, '<br/>') }}
                        />
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center">
                          <User className="w-3 h-3 text-slate-500" />
                        </div>
                        <span className="text-[11px] font-bold text-slate-400">{n.usuario_nombre}</span>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="px-6 py-20 text-center">
                    <div className="flex flex-col items-center gap-3 opacity-20">
                      <FileText className="w-12 h-12 text-slate-500" />
                      <p className="text-sm font-mono uppercase tracking-widest">No se encontraron registros</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
