import React, { useEffect, useState } from 'react';
import { 
  Bus, 
  Search, 
  Plus, 
  X, 
  Edit2, 
  Trash2,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Zap
} from 'lucide-react';
import { firestoreService } from '../services/firestoreService';
import { nimbusService } from '../services/nimbusService';
import { Vehicle } from '../types';
import { cn } from '../lib/utils';
import { toast } from 'sonner';

export const Vehicles: React.FC = () => {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [formData, setFormData] = useState({
    numero_interno: '',
    placa: '',
    active: true,
    status: 'OPERATIVO' as 'OPERATIVO' | 'TALLER' | 'INACTIVO',
    nimbus_unit_id: ''
  });
  const [saving, setSaving] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [fetchingUnits, setFetchingUnits] = useState(false);
  const [availableUnits, setAvailableUnits] = useState<{id: number, name: string}[]>([]);

  useEffect(() => {
    fetchVehicles();
  }, []);

  const fetchVehicles = async () => {
    try {
      const data = await firestoreService.getVehicles();
      setVehicles(data.sort((a, b) => (a.numero_interno || '').localeCompare(b.numero_interno || '', undefined, { numeric: true })));
      setLoading(false);
    } catch (error) {
      console.error('Error fetching vehicles:', error);
      toast.error('Error al cargar vehículos');
    }
  };

  const handleOpenModal = (vehicle?: Vehicle) => {
    if (vehicle) {
      setEditingVehicle(vehicle);
      setFormData({
        numero_interno: vehicle.numero_interno,
        placa: vehicle.placa || '',
        active: vehicle.active,
        status: vehicle.status || 'OPERATIVO',
        nimbus_unit_id: vehicle.nimbus_unit_id || ''
      });
    } else {
      setEditingVehicle(null);
      setFormData({
        numero_interno: '',
        placa: '',
        active: true,
        status: 'OPERATIVO',
        nimbus_unit_id: ''
      });
    }
    setShowModal(true);
  };

  const handleSearchUnits = async () => {
    setFetchingUnits(true);
    const toastId = toast.loading("Buscando unidades en Wialon...");
    try {
      const config = await firestoreService.getNotificationConfig();
      if (!config?.nimbusToken) {
        toast.error("Debe configurar el Token de Nimbus en Ajustes primero", { id: toastId });
        return;
      }

      const units = await nimbusService.fetchUnits(config.nimbusToken);
      setAvailableUnits(units);
      if (units.length > 0) {
        toast.success(`Se encontraron ${units.length} unidades`, { id: toastId });
      } else {
        toast.warning("No se encontraron unidades asociadas a este token", { id: toastId });
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al buscar unidades", { id: toastId });
    } finally {
      setFetchingUnits(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingVehicle) {
        await firestoreService.updateVehicle(editingVehicle.id, formData);
        toast.success('Vehículo actualizado');
      } else {
        await firestoreService.createVehicle(formData);
        toast.success('Vehículo creado');
      }
      setShowModal(false);
      fetchVehicles();
    } catch (error) {
      console.error('Error saving vehicle:', error);
      toast.error('Error al guardar vehículo');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (id: string) => {
    setDeleteConfirm(id);
  };

  const executeDelete = async (id: string) => {
    try {
      await firestoreService.deleteVehicle(id);
      toast.success('Vehículo eliminado');
      fetchVehicles();
    } catch (error) {
      console.error('Error deleting vehicle:', error);
      toast.error('Error al eliminar vehículo');
    }
  };

  const filteredVehicles = vehicles.filter(v => 
    v.numero_interno.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (v.placa && v.placa.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  if (loading && vehicles.length === 0) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-black text-white tracking-tight flex items-center gap-3">
            <Bus className="w-8 h-8 text-blue-500" />
            Gestión de Vehículos
          </h2>
          <p className="text-slate-400 font-medium mt-1">Administre la flota de vehículos de la empresa.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={async () => {
              const toastId = toast.loading("Ingresando nuevos comodines...");
              try {
                await firestoreService.bootstrapWildcards();
                await fetchVehicles();
                toast.success("Comodines ingresados correctamente", { id: toastId });
              } catch (error) {
                toast.error("Error al ingresar comodines", { id: toastId });
              }
            }}
            className="flex items-center gap-2 px-6 py-3 bg-amber-600/20 hover:bg-amber-600 text-amber-500 hover:text-white rounded-2xl font-black uppercase text-[10px] tracking-widest transition-all border border-amber-600/30 active:scale-95 shadow-lg shadow-amber-900/10"
          >
            <Zap className="w-4 h-4" />
            Ingresar Comodines
          </button>
          <button
            onClick={() => handleOpenModal()}
            className="flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-2xl font-black uppercase text-xs tracking-widest transition-all shadow-lg shadow-blue-600/20 active:scale-95"
          >
            <Plus className="w-4 h-4" />
            Nuevo Vehículo
          </button>
        </div>
      </div>

      <div className="bg-slate-900/50 border border-slate-800 rounded-3xl overflow-hidden">
        <div className="p-6 border-b border-slate-800 bg-slate-900/30">
          <div className="relative max-w-md">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
            <input 
              type="text"
              placeholder="Buscar por número interno o placa..."
              className="w-full bg-slate-950 border-2 border-slate-800 rounded-2xl pl-12 pr-4 py-3 text-white outline-none focus:border-blue-500/50 transition-all"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800">
                <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-500">Número Interno</th>
                <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-500">Placa</th>
                <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-500">Estado</th>
                <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-500 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {filteredVehicles.map((vehicle) => (
                <tr key={vehicle.id} className="hover:bg-slate-800/30 transition-colors group">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-slate-800 flex items-center justify-center text-blue-400 font-black">
                        {vehicle.numero_interno}
                      </div>
                      <span className="text-white font-bold">Móvil {vehicle.numero_interno}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className="text-slate-300 font-mono font-bold uppercase">{vehicle.placa || '---'}</span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-col gap-1">
                      {vehicle.active ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-400 text-[10px] font-black uppercase tracking-wider border border-emerald-500/20 w-fit">
                          <CheckCircle2 className="w-3 h-3" />
                          Activo
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500/10 text-rose-400 text-[10px] font-black uppercase tracking-wider border border-rose-500/20 w-fit">
                          <XCircle className="w-3 h-3" />
                          Inactivo
                        </span>
                      )}
                      {vehicle.status === 'TALLER' && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-500/10 text-orange-400 text-[10px] font-black uppercase tracking-wider border border-orange-500/20 w-fit">
                          <AlertCircle className="w-3 h-3" />
                          En Taller
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-all">
                      <button 
                        onClick={() => handleOpenModal(vehicle)}
                        className="p-2 text-slate-400 hover:text-blue-400 hover:bg-blue-400/10 rounded-xl transition-all"
                        title="Editar"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => handleDelete(vehicle.id)}
                        className="p-2 text-slate-400 hover:text-rose-400 hover:bg-rose-400/10 rounded-xl transition-all"
                        title="Eliminar"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredVehicles.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-6 py-12 text-center">
                    <div className="flex flex-col items-center gap-2">
                      <AlertCircle className="w-8 h-8 text-slate-700" />
                      <p className="text-slate-500 font-medium">No se encontraron vehículos.</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-[2.5rem] overflow-hidden shadow-2xl">
            <div className="p-8">
              <div className="flex justify-between items-center mb-8">
                <div>
                  <h3 className="text-2xl font-black text-white tracking-tight">
                    {editingVehicle ? 'Editar Vehículo' : 'Nuevo Vehículo'}
                  </h3>
                  <p className="text-slate-500 text-sm font-medium mt-1">
                    Complete los datos del vehículo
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
                    Número Interno
                  </label>
                  <input 
                    type="text"
                    required
                    className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-5 py-4 text-white outline-none focus:border-blue-500/50 transition-all"
                    placeholder="Ej: 101"
                    value={formData.numero_interno}
                    onChange={(e) => setFormData({...formData, numero_interno: e.target.value})}
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-500 uppercase tracking-[0.2em] mb-2 ml-1">
                    Placa
                  </label>
                  <input 
                    type="text"
                    className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-5 py-4 text-white outline-none focus:border-blue-500/50 transition-all uppercase font-mono"
                    placeholder="Ej: ABC-123"
                    value={formData.placa}
                    onChange={(e) => setFormData({...formData, placa: e.target.value})}
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-500 uppercase tracking-[0.2em] mb-2 ml-1">
                    Estado Operativo
                  </label>
                  <select 
                    className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-5 py-4 text-white outline-none focus:border-blue-500/50 transition-all uppercase font-bold text-sm"
                    value={formData.status}
                    onChange={(e) => setFormData({...formData, status: e.target.value as any})}
                  >
                    <option value="OPERATIVO">OPERATIVO</option>
                    <option value="TALLER">EN TALLER</option>
                    <option value="INACTIVO">INACTIVO</option>
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2 ml-1">
                    <label className="block text-xs font-black text-slate-500 uppercase tracking-[0.2em]">
                      ID Unidad Nimbus (Wialon)
                    </label>
                    <button
                      type="button"
                      onClick={handleSearchUnits}
                      disabled={fetchingUnits}
                      className="text-[10px] font-black text-amber-500 uppercase tracking-widest hover:text-amber-400 transition-colors flex items-center gap-1"
                    >
                      <Zap className={cn("w-3 h-3", fetchingUnits && "animate-pulse")} />
                      {fetchingUnits ? 'Buscando...' : 'Buscar ID'}
                    </button>
                  </div>
                  <input 
                    type="text"
                    className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-5 py-4 text-white outline-none focus:border-amber-500/50 transition-all font-mono"
                    placeholder="Ej: 25487963"
                    value={formData.nimbus_unit_id}
                    onChange={(e) => setFormData({...formData, nimbus_unit_id: e.target.value})}
                  />
                  
                  {availableUnits.length > 0 && (
                    <div className="mt-2 p-2 bg-slate-950 border border-slate-800 rounded-xl space-y-1 max-h-40 overflow-y-auto custom-scrollbar">
                      <p className="text-[9px] font-black text-slate-600 uppercase tracking-widest mb-2 px-2">Resultados de Wialon:</p>
                      {availableUnits
                        .filter(u => 
                          u.name.toLowerCase().includes(formData.numero_interno.toLowerCase()) || 
                          u.name.toLowerCase().includes(formData.placa.toLowerCase()) ||
                          formData.numero_interno === ''
                        )
                        .map(unit => (
                        <button
                          key={unit.id}
                          type="button"
                          onClick={() => {
                            setFormData({ ...formData, nimbus_unit_id: unit.id.toString() });
                            setAvailableUnits([]);
                            toast.success(`ID ${unit.id} asignado a este móvil`);
                          }}
                          className={cn(
                            "w-full text-left px-3 py-2 rounded-lg border text-[10px] font-bold transition-all flex justify-between items-center",
                            formData.nimbus_unit_id === unit.id.toString()
                              ? "bg-amber-500/20 border-amber-500 text-amber-200"
                              : "bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700"
                          )}
                        >
                          <span>{unit.name}</span>
                          <span className="font-mono opacity-50">{unit.id}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  <p className="text-[9px] text-slate-600 mt-1 ml-1 font-medium italic">
                    * Requerido para sincronización automática con Nimbus.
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
                    Vehículo Activo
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
                    {saving ? 'Guardando...' : editingVehicle ? 'Actualizar' : 'Crear Vehículo'}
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
              <h3 className="text-xl font-black text-white mb-2">¿Eliminar Vehículo?</h3>
              <p className="text-slate-400 text-sm mb-8">
                ¿Está seguro de eliminar este vehículo? Esta acción es permanente y se perderá su historial de operaciones.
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
