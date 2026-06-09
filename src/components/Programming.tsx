import React, { useEffect, useState } from 'react';
import { 
  Calendar, 
  MapPin, 
  Clock, 
  Plus, 
  Trash2, 
  Edit2, 
  Save, 
  X,
  ChevronRight,
  Search,
  AlertCircle,
  FileUp,
  Download
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { firestoreService } from '../services/firestoreService';
import { ScheduleTable, ScheduleEntry } from '../types';
import { toast } from 'sonner';
import { cn, compareTimes } from '../lib/utils';

const TimeInput: React.FC<{ value: string, onChange: (val: string) => void }> = ({ value, onChange }) => {
  const [hour, setHour] = useState(value ? parseInt(value.split(':')[0]) % 12 || 12 : 12);
  const [minute, setMinute] = useState(value ? parseInt(value.split(':')[1]) : 0);
  const [period, setPeriod] = useState(value && parseInt(value.split(':')[0]) >= 12 ? 'PM' : 'AM');

  useEffect(() => {
    const h24 = period === 'PM' ? (hour === 12 ? 12 : hour + 12) : (hour === 12 ? 0 : hour);
    const formatted = `${h24.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
    if (formatted !== value) {
      onChange(formatted);
    }
  }, [hour, minute, period]);

  return (
    <div className="flex items-center gap-2">
      <select 
        value={hour} 
        onChange={e => setHour(parseInt(e.target.value))}
        className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-3 text-white outline-none focus:border-blue-500/50 transition-all"
      >
        {Array.from({ length: 12 }, (_, i) => i + 1).map(h => (
          <option key={h} value={h}>{h}</option>
        ))}
      </select>
      <span className="text-slate-500 font-bold">:</span>
      <select 
        value={minute} 
        onChange={e => setMinute(parseInt(e.target.value))}
        className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-3 text-white outline-none focus:border-blue-500/50 transition-all"
      >
        {Array.from({ length: 60 }, (_, i) => i).map(m => (
          <option key={m} value={m}>{m.toString().padStart(2, '0')}</option>
        ))}
      </select>
      <div className="flex bg-slate-950 border border-slate-800 rounded-xl overflow-hidden ml-2">
        <button 
          type="button"
          onClick={() => setPeriod('AM')}
          className={cn("px-4 py-3 text-xs font-black transition-all", period === 'AM' ? "bg-blue-600 text-white" : "text-slate-500 hover:text-slate-300")}
        >
          AM
        </button>
        <button 
          type="button"
          onClick={() => setPeriod('PM')}
          className={cn("px-4 py-3 text-xs font-black transition-all", period === 'PM' ? "bg-blue-600 text-white" : "text-slate-500 hover:text-slate-300")}
        >
          PM
        </button>
      </div>
    </div>
  );
};

export const Programming: React.FC = () => {
  const [tables, setTables] = useState<ScheduleTable[]>([]);
  const [selectedTable, setSelectedTable] = useState<ScheduleTable | null>(null);
  const [schedules, setSchedules] = useState<ScheduleEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  
  const [isAddingSchedule, setIsAddingSchedule] = useState(false);
  const [isAddingTable, setIsAddingTable] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<ScheduleEntry | null>(null);
  const [editingTable, setEditingTable] = useState<ScheduleTable | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<{ id: string, type: 'table' | 'schedule' | 'clear_schedules', title?: string } | null>(null);
  const [newSchedule, setNewSchedule] = useState<Partial<ScheduleEntry>>({
    hora: '',
    origen: '',
    destino: '',
    via: ''
  });
  const [newTable, setNewTable] = useState<Partial<ScheduleTable>>({
    numero_tabla: '',
    descripcion: '',
    zona: ''
  });

  const [uniqueOrigins, setUniqueOrigins] = useState<string[]>([]);
  const [uniqueDestinations, setUniqueDestinations] = useState<string[]>([]);
  const [uniqueVias, setUniqueVias] = useState<string[]>([]);

  useEffect(() => {
    fetchTables();
    fetchAllSchedules();
  }, []);

  const fetchAllSchedules = async () => {
    try {
      const allSchedules = await firestoreService.getAllSchedules();
      const origins = Array.from(new Set(allSchedules.map(s => s.origen))).sort();
      const destinations = Array.from(new Set(allSchedules.map(s => s.destino))).sort();
      const vias = Array.from(new Set(allSchedules.map(s => s.via).filter(Boolean) as string[])).sort();
      
      setUniqueOrigins(origins);
      setUniqueDestinations(destinations);
      setUniqueVias(vias);
    } catch (error) {
      console.error('Error fetching unique values:', error);
    }
  };

  const fetchTables = async () => {
    try {
      const data = await firestoreService.getTables();
      // Sort by zone first, then by table number numerically
      const sorted = data.sort((a, b) => {
        const zoneCompare = (a.zona || '').localeCompare(b.zona || '');
        if (zoneCompare !== 0) return zoneCompare;
        return (a.numero_tabla || '').localeCompare(b.numero_tabla || '', undefined, { numeric: true });
      });
      setTables(sorted);
      setLoading(false);
    } catch (error) {
      console.error('Error fetching tables:', error);
      toast.error('Error al cargar tablas');
    }
  };

  const handleSelectTable = async (table: ScheduleTable) => {
    setSelectedTable(table);
    setLoading(true);
    try {
      const data = await firestoreService.getSchedules(table.id!);
      setSchedules(data.sort((a, b) => compareTimes(a.hora, b.hora)));
    } catch (error) {
      console.error('Error fetching schedules:', error);
      toast.error('Error al cargar horarios');
    } finally {
      setLoading(false);
    }
  };

  const handleAddSchedule = async () => {
    if (!selectedTable || !newSchedule.hora || !newSchedule.origen || !newSchedule.destino) {
      toast.error('Complete los campos obligatorios');
      return;
    }

    try {
      await firestoreService.createSchedule({
        ...newSchedule as ScheduleEntry,
        table_id: selectedTable.id!
      });
      toast.success('Horario añadido');
      setIsAddingSchedule(false);
      setNewSchedule({ hora: '', origen: '', destino: '', via: '' });
      handleSelectTable(selectedTable);
    } catch (error) {
      console.error('Error adding schedule:', error);
      toast.error('Error al añadir horario');
    }
  };

  const handleDeleteSchedule = (id: string) => {
    setDeleteConfirm({ id, type: 'schedule' });
  };

  const executeDeleteSchedule = async (id: string) => {
    try {
      await firestoreService.deleteSchedule(id);
      toast.success('Horario eliminado');
      if (selectedTable) handleSelectTable(selectedTable);
    } catch (error) {
      console.error('Error deleting schedule:', error);
      toast.error('Error al eliminar horario');
    }
  };

  const handleUpdateSchedule = async () => {
    if (!editingSchedule || !editingSchedule.hora || !editingSchedule.origen || !editingSchedule.destino) {
      toast.error('Complete los campos obligatorios');
      return;
    }

    try {
      const { id, ...data } = editingSchedule;
      await firestoreService.updateSchedule(id!, data);
      toast.success('Horario actualizado');
      setEditingSchedule(null);
      if (selectedTable) handleSelectTable(selectedTable);
    } catch (error) {
      console.error('Error updating schedule:', error);
      toast.error('Error al actualizar horario');
    }
  };

  const handleAddTable = async () => {
    if (!newTable.numero_tabla || !newTable.zona) {
      toast.error('Complete los campos obligatorios');
      return;
    }

    try {
      await firestoreService.createTable(newTable as Omit<ScheduleTable, 'id'>);
      toast.success('Tabla creada');
      setIsAddingTable(false);
      setNewTable({ numero_tabla: '', descripcion: '', zona: '' });
      fetchTables();
    } catch (error) {
      console.error('Error adding table:', error);
      toast.error('Error al crear tabla');
    }
  };

  const handleUpdateTable = async () => {
    if (!editingTable || !editingTable.numero_tabla || !editingTable.zona) {
      toast.error('Complete los campos obligatorios');
      return;
    }

    try {
      const { id, ...data } = editingTable;
      await firestoreService.updateTable(id!, data);
      toast.success('Tabla actualizada');
      setEditingTable(null);
      fetchTables();
      if (selectedTable?.id === id) {
        setSelectedTable({ ...selectedTable, ...data });
      }
    } catch (error) {
      console.error('Error updating table:', error);
      toast.error('Error al actualizar tabla');
    }
  };

  const handleDeleteTable = (id: string) => {
    const table = tables.find(t => t.id === id);
    setDeleteConfirm({ 
      id, 
      type: 'table', 
      title: table?.descripcion || `Tabla ${table?.numero_tabla}` 
    });
  };

  const executeDeleteTable = async (id: string) => {
    try {
      await firestoreService.deleteTable(id);
      toast.success('Tabla eliminada');
      setSelectedTable(null);
      fetchTables();
    } catch (error) {
      console.error('Error deleting table:', error);
      toast.error('Error al eliminar tabla');
    }
  };

  const handleDownloadTemplate = () => {
    const template = [
      { Hora: '05:00', Origen: 'La Ceja', Destino: 'Medellin', Via: 'Pontezuela' },
      { Hora: '06:30', Origen: 'La Ceja', Destino: 'Rionegro', Via: 'Directo' },
    ];
    const ws = XLSX.utils.json_to_sheet(template);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Plantilla Horarios');
    XLSX.writeFile(wb, 'Plantilla_Horarios.xlsx');
  };

  const handleBulkImport = async (e: React.ChangeEvent<HTMLInputElement>, targetTableId?: string) => {
    const file = e.target.files?.[0];
    const effectiveTableId = targetTableId || selectedTable?.id;
    
    if (!file) return;
    if (!effectiveTableId && !targetTableId) {
      // If no table is selected and no targetTableId provided, we'll check if the Excel has a 'Tabla' column
    }

    const formatExcelTime = (value: any): string => {
      if (typeof value === 'number') {
        const totalSeconds = Math.round(value * 24 * 3600);
        const hours = Math.floor(totalSeconds / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
      }
      return String(value);
    };

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const data = XLSX.utils.sheet_to_json(ws) as any[];

        if (data.length === 0) {
          toast.error('El archivo está vacío');
          return;
        }

        const loadingToast = toast.loading(`Procesando ${data.length} filas...`);
        
        let importedCount = 0;
        let skippedCount = 0;

        const promises = data.map(async (row) => {
          const rawHora = row.Hora || row.hora || '';
          const origen = row.Origen || row.origen || '';
          const destino = row.Destino || row.destino || '';
          const via = row.Via || row.via || '';
          const tableNum = row.Tabla || row.tabla || '';

          if (!rawHora || !origen || !destino) {
            skippedCount++;
            return null;
          }

          const hora = formatExcelTime(rawHora);
          let finalTableId = effectiveTableId;

          // If a table number is provided in the row, try to find the table ID
          if (tableNum) {
            const table = tables.find(t => t.numero_tabla === String(tableNum));
            if (table) {
              finalTableId = table.id;
            }
          }

          if (!finalTableId) {
            skippedCount++;
            return null;
          }

          await firestoreService.createSchedule({
            hora: hora,
            origen: String(origen),
            destino: String(destino),
            via: String(via),
            table_id: finalTableId
          });
          importedCount++;
          return true;
        });

        await Promise.all(promises);
        toast.dismiss(loadingToast);
        
        if (importedCount > 0) {
          toast.success(`${importedCount} horarios importados correctamente${skippedCount > 0 ? ` (${skippedCount} omitidos)` : ''}`);
          if (selectedTable) handleSelectTable(selectedTable);
        } else {
          toast.error('No se pudo importar ningún horario. Verifique el formato del archivo.');
        }
      } catch (error) {
        console.error('Error importing schedules:', error);
        toast.error('Error al procesar el archivo Excel');
      }
    };
    reader.readAsBinaryString(file);
    e.target.value = '';
  };

  const executeClearSchedules = async (tableId: string) => {
    try {
      const loadingToast = toast.loading('Eliminando horarios...');
      const promises = schedules.map(s => firestoreService.deleteSchedule(s.id!));
      await Promise.all(promises);
      toast.dismiss(loadingToast);
      toast.success('Todos los horarios han sido eliminados');
      handleSelectTable(selectedTable!);
    } catch (error) {
      console.error('Error clearing schedules:', error);
      toast.error('Error al eliminar horarios');
    }
  };

  const filteredTables = tables.filter(t => 
    t.descripcion?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    t.numero_tabla.includes(searchTerm) ||
    t.zona.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const groupedTables = filteredTables.reduce((acc, table) => {
    if (!acc[table.zona]) acc[table.zona] = [];
    acc[table.zona].push(table);
    return acc;
  }, {} as Record<string, ScheduleTable[]>);

  const sortedZones = Object.keys(groupedTables).sort();

  return (
    <div className="flex flex-col lg:flex-row gap-6 h-[calc(100vh-12rem)]">
      {/* Left Panel: Tables List */}
      <div className="w-full lg:w-80 flex flex-col bg-slate-900/50 border border-slate-800 rounded-3xl overflow-hidden">
        <div className="p-6 border-b border-slate-800">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <Calendar className="w-5 h-5 text-blue-400" />
              Tablas de Rodamiento
            </h3>
            <button 
              onClick={() => setIsAddingTable(true)}
              className="p-1.5 text-blue-400 hover:bg-blue-400/10 rounded-lg transition-all"
              title="Nueva Tabla"
            >
              <Plus className="w-5 h-5" />
            </button>
            <label className="cursor-pointer p-1.5 text-emerald-400 hover:bg-emerald-400/10 rounded-lg transition-all" title="Carga Masiva Global (Excel)">
              <FileUp className="w-5 h-5" />
              <input 
                type="file" 
                className="hidden" 
                accept=".xlsx, .xls, .csv"
                onChange={(e) => handleBulkImport(e)}
              />
            </label>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input 
              type="text"
              placeholder="Buscar tabla..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-4 py-2 text-sm text-slate-300 outline-none focus:border-blue-500/50 transition-all"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>
        
        <div className="flex-1 overflow-y-auto custom-scrollbar p-2">
          {sortedZones.map(zone => (
            <div key={zone} className="mb-4 last:mb-0">
              <div className="px-4 py-1.5 text-[10px] font-black uppercase tracking-[0.2em] text-blue-400/60 bg-blue-400/5 rounded-lg mb-2 flex items-center gap-2">
                <MapPin className="w-3 h-3" />
                {zone}
              </div>
              {groupedTables[zone].map(table => (
                <button
                  key={table.id}
                  onClick={() => handleSelectTable(table)}
                  className={cn(
                    "w-full flex items-center justify-between p-4 rounded-2xl transition-all mb-1 group",
                    selectedTable?.id === table.id 
                      ? "bg-blue-600/10 border border-blue-500/30 text-blue-400" 
                      : "hover:bg-slate-800/50 text-slate-400 border border-transparent"
                  )}
                >
                  <div className="flex flex-col items-start">
                    <span className="font-bold text-sm">{table.descripcion || `Tabla ${table.numero_tabla}`}</span>
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Tabla {table.numero_tabla}</span>
                  </div>
                  <ChevronRight className={cn(
                    "w-4 h-4 transition-transform",
                    selectedTable?.id === table.id ? "translate-x-1" : "opacity-0 group-hover:opacity-100"
                  )} />
                </button>
              ))}
            </div>
          ))}
          {filteredTables.length === 0 && (
            <div className="p-8 text-center">
              <p className="text-slate-500 text-sm italic">No se encontraron tablas</p>
            </div>
          )}
        </div>
      </div>

      {/* Right Panel: Schedules */}
      <div className="flex-1 bg-slate-900/50 border border-slate-800 rounded-3xl overflow-hidden flex flex-col">
        {selectedTable ? (
          <>
            <div className="p-6 border-b border-slate-800 flex justify-between items-center bg-slate-900/30">
              <div className="flex-1">
                <div className="flex items-center gap-3">
                  <h3 className="text-xl font-black text-white tracking-tight">
                    {selectedTable.descripcion}
                  </h3>
                  <button 
                    onClick={() => setEditingTable(selectedTable)}
                    className="p-1.5 text-slate-500 hover:text-blue-400 hover:bg-blue-400/10 rounded-lg transition-all"
                    title="Editar Tabla"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button 
                    onClick={() => setDeleteConfirm({ id: selectedTable.id!, type: 'table', title: selectedTable.descripcion })}
                    className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-400/10 rounded-lg transition-all"
                    title="Eliminar Tabla"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  {schedules.length > 0 && (
                    <button 
                      onClick={() => setDeleteConfirm({ id: selectedTable.id!, type: 'clear_schedules', title: selectedTable.descripcion })}
                      className="p-1.5 text-slate-500 hover:text-amber-400 hover:bg-amber-400/10 rounded-lg transition-all"
                      title="Limpiar todos los horarios"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <p className="text-xs text-slate-500 font-bold uppercase tracking-widest mt-1">
                  {selectedTable.zona} • {schedules.length} Viajes Programados
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleDownloadTemplate}
                  className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition-all"
                  title="Descargar Plantilla Excel"
                >
                  <Download className="w-5 h-5" />
                </button>
                <label className="cursor-pointer p-2 text-slate-400 hover:text-emerald-400 hover:bg-emerald-400/10 rounded-xl transition-all" title="Carga Masiva (Excel)">
                  <FileUp className="w-5 h-5" />
                  <input 
                    type="file" 
                    className="hidden" 
                    accept=".xlsx, .xls, .csv"
                    onChange={handleBulkImport}
                  />
                </label>
                <button
                  onClick={() => setIsAddingSchedule(true)}
                  className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-xl flex items-center gap-2 text-sm font-bold transition-all active:scale-95 shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  Nuevo Viaje
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
              {schedules.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {schedules.map(schedule => (
                    <div key={schedule.id} className="bg-slate-950/50 border border-slate-800 p-4 rounded-2xl group hover:border-slate-700 transition-all">
                      <div className="flex justify-between items-start mb-3">
                        <div className="flex items-center gap-2 bg-blue-600/10 px-3 py-1 rounded-lg border border-blue-500/20">
                          <Clock className="w-3.5 h-3.5 text-blue-400" />
                          <span className="text-sm font-black text-blue-400">{schedule.hora}</span>
                        </div>
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-all">
                          <button 
                            onClick={() => setEditingSchedule(schedule)}
                            className="p-2 text-slate-600 hover:text-blue-400 hover:bg-blue-400/10 rounded-lg transition-all"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button 
                            onClick={() => handleDeleteSchedule(schedule.id!)}
                            className="p-2 text-slate-600 hover:text-rose-400 hover:bg-rose-400/10 rounded-lg transition-all"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Origen:</span>
                          <span className="text-sm text-white font-medium">{schedule.origen}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Destino:</span>
                          <span className="text-sm text-white font-medium">{schedule.destino}</span>
                        </div>
                        {schedule.via && (
                          <div className="flex items-center gap-2 mt-2 pt-2 border-t border-slate-800/50">
                            <MapPin className="w-3.5 h-3.5 text-slate-500" />
                            <span className="text-xs text-slate-500 italic">Vía {schedule.via}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-20 text-center">
                  <div className="w-20 h-20 bg-slate-800/50 rounded-full flex items-center justify-center mb-4 border border-slate-700 border-dashed">
                    <AlertCircle className="w-10 h-10 text-slate-600" />
                  </div>
                  <h4 className="text-lg font-bold text-slate-400">Sin Horarios</h4>
                  <p className="text-sm text-slate-500 max-w-xs mt-2">
                    Esta tabla no tiene viajes configurados. Los vehículos asignados a esta tabla no aparecerán en el rodamiento diario.
                  </p>
                  <button
                    onClick={() => setIsAddingSchedule(true)}
                    className="mt-6 text-blue-400 hover:text-blue-300 font-bold text-sm flex items-center gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    Añadir el primer viaje
                  </button>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-12">
            <Calendar className="w-16 h-16 text-slate-800 mb-6" />
            <h3 className="text-xl font-bold text-slate-600">Seleccione una Tabla</h3>
            <p className="text-slate-500 max-w-sm mt-2">
              Elija una tabla del panel izquierdo para ver y gestionar sus horarios de salida.
            </p>
          </div>
        )}
      </div>

      {/* Add Schedule Modal */}
      {isAddingSchedule && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-3xl shadow-2xl p-8 animate-in zoom-in duration-200">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-black text-white">Nuevo Viaje</h3>
              <button onClick={() => setIsAddingSchedule(false)} className="text-slate-500 hover:text-white">
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1.5 tracking-widest">Hora de Salida</label>
                <TimeInput 
                  value={newSchedule.hora || '12:00'}
                  onChange={val => setNewSchedule(prev => ({ ...prev, hora: val }))}
                />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1.5 tracking-widest">Origen</label>
                <div className="relative group">
                  <input 
                    type="text"
                    list="origins-list"
                    placeholder="Ej: La Ceja"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white outline-none focus:border-blue-500/50 transition-all placeholder:text-slate-700"
                    value={newSchedule.origen}
                    onChange={e => setNewSchedule(prev => ({ ...prev, origen: e.target.value }))}
                  />
                  <datalist id="origins-list">
                    {uniqueOrigins.map(o => <option key={o} value={o} />)}
                  </datalist>
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1.5 tracking-widest">Destino</label>
                <div className="relative group">
                  <input 
                    type="text"
                    list="destinations-list"
                    placeholder="Ej: Medellin"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white outline-none focus:border-blue-500/50 transition-all placeholder:text-slate-700"
                    value={newSchedule.destino}
                    onChange={e => setNewSchedule(prev => ({ ...prev, destino: e.target.value }))}
                  />
                  <datalist id="destinations-list">
                    {uniqueDestinations.map(d => <option key={d} value={d} />)}
                  </datalist>
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1.5 tracking-widest">Vía (Opcional)</label>
                <div className="relative group">
                  <input 
                    type="text"
                    list="vias-list"
                    placeholder="Ej: Pontezuela"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white outline-none focus:border-blue-500/50 transition-all placeholder:text-slate-700"
                    value={newSchedule.via}
                    onChange={e => setNewSchedule(prev => ({ ...prev, via: e.target.value }))}
                  />
                  <datalist id="vias-list">
                    {uniqueVias.map(v => <option key={v} value={v} />)}
                  </datalist>
                </div>
              </div>

              <button
                onClick={handleAddSchedule}
                className="w-full py-4 bg-blue-600 hover:bg-blue-500 text-white font-black rounded-2xl transition-all active:scale-95 shadow-xl shadow-blue-900/20 mt-4"
              >
                Guardar Horario
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Schedule Modal */}
      {editingSchedule && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-3xl shadow-2xl p-8 animate-in zoom-in duration-200">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-black text-white">Editar Viaje</h3>
              <button onClick={() => setEditingSchedule(null)} className="text-slate-500 hover:text-white">
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1.5 tracking-widest">Hora de Salida</label>
                <TimeInput 
                  value={editingSchedule.hora}
                  onChange={val => setEditingSchedule(prev => prev ? ({ ...prev, hora: val }) : null)}
                />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1.5 tracking-widest">Origen</label>
                <div className="relative group">
                  <input 
                    type="text"
                    list="origins-list-edit"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white outline-none focus:border-blue-500/50 transition-all"
                    value={editingSchedule.origen}
                    onChange={e => setEditingSchedule(prev => prev ? ({ ...prev, origen: e.target.value }) : null)}
                  />
                  <datalist id="origins-list-edit">
                    {uniqueOrigins.map(o => <option key={o} value={o} />)}
                  </datalist>
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1.5 tracking-widest">Destino</label>
                <div className="relative group">
                  <input 
                    type="text"
                    list="destinations-list-edit"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white outline-none focus:border-blue-500/50 transition-all"
                    value={editingSchedule.destino}
                    onChange={e => setEditingSchedule(prev => prev ? ({ ...prev, destino: e.target.value }) : null)}
                  />
                  <datalist id="destinations-list-edit">
                    {uniqueDestinations.map(d => <option key={d} value={d} />)}
                  </datalist>
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1.5 tracking-widest">Vía (Opcional)</label>
                <div className="relative group">
                  <input 
                    type="text"
                    list="vias-list-edit"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white outline-none focus:border-blue-500/50 transition-all"
                    value={editingSchedule.via || ''}
                    onChange={e => setEditingSchedule(prev => prev ? ({ ...prev, via: e.target.value }) : null)}
                  />
                  <datalist id="vias-list-edit">
                    {uniqueVias.map(v => <option key={v} value={v} />)}
                  </datalist>
                </div>
              </div>

              <button
                onClick={handleUpdateSchedule}
                className="w-full py-4 bg-blue-600 hover:bg-blue-500 text-white font-black rounded-2xl transition-all active:scale-95 shadow-xl shadow-blue-900/20 mt-4"
              >
                Actualizar Horario
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Table Modal */}
      {editingTable && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-3xl shadow-2xl p-8 animate-in zoom-in duration-200">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-black text-white">Editar Tabla</h3>
              <button onClick={() => setEditingTable(null)} className="text-slate-500 hover:text-white">
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1.5 tracking-widest">Número de Tabla</label>
                <input 
                  type="text"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white outline-none focus:border-blue-500/50 transition-all"
                  value={editingTable.numero_tabla}
                  onChange={e => setEditingTable(prev => prev ? ({ ...prev, numero_tabla: e.target.value }) : null)}
                />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1.5 tracking-widest">Descripción</label>
                <input 
                  type="text"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white outline-none focus:border-blue-500/50 transition-all"
                  value={editingTable.descripcion || ''}
                  onChange={e => setEditingTable(prev => prev ? ({ ...prev, descripcion: e.target.value }) : null)}
                />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1.5 tracking-widest">Zona</label>
                <input 
                  type="text"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white outline-none focus:border-blue-500/50 transition-all"
                  value={editingTable.zona}
                  onChange={e => setEditingTable(prev => prev ? ({ ...prev, zona: e.target.value }) : null)}
                />
              </div>

              <button
                onClick={handleUpdateTable}
                className="w-full py-4 bg-blue-600 hover:bg-blue-500 text-white font-black rounded-2xl transition-all active:scale-95 shadow-xl shadow-blue-900/20 mt-4"
              >
                Actualizar Tabla
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Table Modal */}
      {isAddingTable && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-3xl shadow-2xl p-8 animate-in zoom-in duration-200">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-black text-white">Nueva Tabla</h3>
              <button onClick={() => setIsAddingTable(false)} className="text-slate-500 hover:text-white">
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1.5 tracking-widest">Número de Tabla</label>
                <input 
                  type="text"
                  placeholder="Ej: 101"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white outline-none focus:border-blue-500/50 transition-all placeholder:text-slate-700"
                  value={newTable.numero_tabla}
                  onChange={e => setNewTable(prev => ({ ...prev, numero_tabla: e.target.value }))}
                />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1.5 tracking-widest">Descripción</label>
                <input 
                  type="text"
                  placeholder="Ej: Rionegro Directo"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white outline-none focus:border-blue-500/50 transition-all placeholder:text-slate-700"
                  value={newTable.descripcion}
                  onChange={e => setNewTable(prev => ({ ...prev, descripcion: e.target.value }))}
                />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1.5 tracking-widest">Zona</label>
                <input 
                  type="text"
                  placeholder="Ej: Oriente"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white outline-none focus:border-blue-500/50 transition-all placeholder:text-slate-700"
                  value={newTable.zona}
                  onChange={e => setNewTable(prev => ({ ...prev, zona: e.target.value }))}
                />
              </div>

              <button
                onClick={handleAddTable}
                className="w-full py-4 bg-blue-600 hover:bg-blue-500 text-white font-black rounded-2xl transition-all active:scale-95 shadow-xl shadow-blue-900/20 mt-4"
              >
                Guardar Tabla
              </button>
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
              <h3 className="text-xl font-black text-white mb-2">¿Confirmar Eliminación?</h3>
              <p className="text-slate-400 text-sm mb-8">
                {deleteConfirm.type === 'table' 
                  ? `¿Está seguro de eliminar la TABLA COMPLETA "${deleteConfirm.title}"? Se perderán todos sus horarios asociados.`
                  : deleteConfirm.type === 'clear_schedules'
                  ? `¿Está seguro de eliminar TODOS los horarios de la tabla "${deleteConfirm.title}"? Esta acción no se puede deshacer.`
                  : `¿Está seguro de eliminar este viaje programado? Esta acción no se puede deshacer.`}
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
                    if (deleteConfirm.type === 'table') {
                      executeDeleteTable(deleteConfirm.id);
                    } else if (deleteConfirm.type === 'clear_schedules') {
                      executeClearSchedules(deleteConfirm.id);
                    } else {
                      executeDeleteSchedule(deleteConfirm.id);
                    }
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
