import React, { useState, useEffect, useRef } from 'react';
import { 
  collection, 
  query, 
  where, 
  onSnapshot,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  doc
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { 
  Plus, 
  Trash2, 
  Copy, 
  Save, 
  Search, 
  Calendar,
  X,
  ChevronRight,
  MoreVertical,
  CheckCircle2,
  AlertCircle,
  FileImage,
  Repeat,
  MapPin,
  Clock,
  Car,
  Settings2,
  Trash,
  Wrench,
  FileCode
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { format, addDays, startOfWeek, endOfWeek, isWithinInterval } from 'date-fns';
import { es } from 'date-fns/locale';
import { firestoreService } from '../services/firestoreService';
import { Rotation, RotationEntry, ScheduleTable, Vehicle, RotationTemplate } from '../types';
import { toast } from 'sonner';
import { toPng } from 'html-to-image';
import { cn } from '../lib/utils';
import { useAuth } from '../contexts/AuthContext';
import { PREDEFINED_ROTATIONS } from '../constants/predefinedRotations';
import { TableCombobox } from './TableCombobox';
import { VehicleCombobox } from './VehicleCombobox';
import { History as HistoryIcon, Palette } from 'lucide-react';

const HIGHLIGHT_COLORS = {
  0: { bg: 'transparent', label: 'Sin color' },
  1: { bg: '#bfd6ed', label: 'Azul Claro' },
  2: { bg: '#fff2cb', label: 'Amarillo' },
  3: { bg: '#c6dfb3', label: 'Verde Claro' },
} as const;

export const Rotaciones: React.FC = () => {
  const { profile } = useAuth();
  const [rotations, setRotations] = useState<Rotation[]>([]);
  const [tables, setTables] = useState<ScheduleTable[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [dateRange, setDateRange] = useState({
    start: format(startOfWeek(new Date()), 'yyyy-MM-dd'),
    end: format(endOfWeek(new Date()), 'yyyy-MM-dd')
  });
  
  const [showEditor, setShowEditor] = useState(false);
  const [showPresetsMenu, setShowPresetsMenu] = useState(false);
  const [editingRotation, setEditingRotation] = useState<Partial<Rotation> | null>(null);
  const rotationRef = useRef<HTMLDivElement>(null);
  const [saveLoading, setSaveLoading] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [historyTemplateTitle, setHistoryTemplateTitle] = useState('');
  const [historyData, setHistoryData] = useState<{ dates: string[], tables: string[], grid: Record<string, Record<string, string>> }>({ dates: [], tables: [], grid: {} });
  const [customTemplates, setCustomTemplates] = useState<RotationTemplate[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  useEffect(() => {
    const fetchTemplates = async () => {
      const fetched = await firestoreService.getRotationTemplates();
      setCustomTemplates(fetched);
    };
    fetchTemplates();
  }, [showEditor]); // Refresh templates when editor closes/opens

  useEffect(() => {
    if (!profile) return;

    setLoading(true);
    
    // Initial fetch for master data
    const fetchMasterData = async () => {
      try {
        const [fetchedTables, fetchedVehicles] = await Promise.all([
          firestoreService.getTables(),
          firestoreService.getVehicles()
        ]);
        setTables(fetchedTables);
        setVehicles(fetchedVehicles.filter(v => v.active));
      } catch (error) {
        console.error('Error loading master data in Rotaciones:', error);
      }
    };

    fetchMasterData();

    // Real-time listener for rotations
    const q = query(
      collection(db, 'rotations'),
      where('fecha', '>=', dateRange.start),
      where('fecha', '<=', dateRange.end)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetchedRotations = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Rotation));
      // Auto-migrate colors during fetch if needed
      const migrated = fetchedRotations.map(r => ({
        ...r,
        entries: r.entries.map(e => ({
          ...e,
          highlight_color: e.highlight_color !== undefined ? e.highlight_color : (e.is_highlighted ? 3 : 0)
        }))
      }));
      setRotations(migrated);
      setLoading(false);
    }, (error) => {
      console.error('Error in rotations snapshot:', error);
      toast.error('Error al sincronizar rotaciones');
      setLoading(false);
    });

    return () => unsubscribe();
  }, [profile, dateRange]);

  const loadData = async () => {
    setLoading(true);
    setTimeout(() => setLoading(false), 500);
  };

  const handleCreateNew = () => {
    setEditingRotation({
      title: '',
      fecha: format(addDays(new Date(), 1), 'yyyy-MM-dd'),
      zona: 'METRO',
      type: 'WEEK',
      novedades: [''],
      entries: [],
      created_at: new Date().toISOString()
    });
    setShowEditor(true);
  };

  const handleLoadTemplate = async (templateToUse: any) => {
    setLoading(true);
    try {
      const isCustom = !!templateToUse.id || !!templateToUse.updated_at;

      // 2. Fetch history for cyclical rotation
      const history = await firestoreService.getAppliedRotationsByTemplate(templateToUse.title);
      
      let nextOffset = 0;
      let vehicleOrder = templateToUse.vehicle_order || [];

      // If no vehicle_order in template (fallback to manual construction from entries)
      if (vehicleOrder.length === 0) {
        vehicleOrder = templateToUse.entries
          ? templateToUse.entries
              .filter((e: any) => e.numero_interno && e.numero_interno !== 'XXX' && !e.numero_interno.includes('DESCANSO'))
              .map((e: any) => e.numero_interno)
          : templateToUse.entries_base
              ?.filter((e: any) => !e.is_fixed && e.table_number !== 'XXX' && !e.numero_interno?.includes('DESCANSO'))
              .map((e: any) => e.numero_interno);
      }

      if (history.length > 0 && vehicleOrder.length > 0) {
        const lastRotation = history[history.length - 1];
        // Find the first non-fixed entry in the last rotation to determine current position
        const firstNonFixedEntry = lastRotation.entries.find(e => {
          // If template has is_fixed, use it. Otherwise, assume non-fixed if it's not XXX or DESCANSO
          if (templateToUse && templateToUse.entries_base) {
            const entryBase = templateToUse.entries_base.find((eb: any) => eb.table_number === e.table_number);
            return entryBase && !entryBase.is_fixed;
          }
          return e.numero_interno !== 'XXX' && !e.numero_interno?.includes('DESCANSO');
        });

        if (firstNonFixedEntry) {
          const currentIndex = vehicleOrder.indexOf(firstNonFixedEntry.numero_interno);
          if (currentIndex !== -1) {
            nextOffset = (currentIndex + 1) % vehicleOrder.length;
          } else {
            toast.warning('No se encontró el vehículo previo en la plantilla, iniciando desde el principio');
            nextOffset = 0;
          }
        }
      }

      // 3. Build entries
      let nonFixedIndex = 0;
      const entriesToUse = templateToUse.entries_base || templateToUse.entries;

      const matchedEntries = entriesToUse.map((entry: any) => {
        const tableNum = entry.table_number;
        
        // Try to find by ID first if available
        let table = entry.table_id ? tables.find(t => t.id === entry.table_id) : null;
        
        // Fallback to name matching
        if (!table) {
          table = tables.find(t => 
            t.numero_tabla.toLowerCase() === tableNum.toLowerCase() &&
            (t.zona?.toLowerCase() === templateToUse.zona?.toLowerCase() || !templateToUse.zona)
          );
        }
        
        const finalTable = table || tables.find(t => t.numero_tabla.toLowerCase() === tableNum.toLowerCase());

        let numeroInterno = entry.numero_interno || '';
        let isFixed = entry.is_fixed || numeroInterno === 'XXX' || numeroInterno.includes('DESCANSO') || !numeroInterno;

        if (!isFixed && vehicleOrder.length > 0) {
          numeroInterno = vehicleOrder[(nextOffset + nonFixedIndex) % vehicleOrder.length];
          nonFixedIndex++;
        }

        const vehicle = vehicles.find(v => v.numero_interno === numeroInterno);

        return {
          table_id: finalTable?.id || '',
          table_number: tableNum,
          vehicle_id: vehicle?.id || '',
          numero_interno: numeroInterno,
          hora: entry.hora || '',
          origen: entry.origen || '',
          destino: entry.destino || '',
          via: entry.via || '',
          highlight_color: entry.highlight_color !== undefined ? entry.highlight_color : (entry.is_highlighted ? 3 : 0)
        };
      });

      setEditingRotation({
        title: templateToUse.title,
        fecha: format(addDays(new Date(), 1), 'yyyy-MM-dd'),
        zona: templateToUse.zona,
        type: templateToUse.type,
        novedades: templateToUse.novedades || [''],
        taller_numero: templateToUse.taller_numero || '',
        entries: matchedEntries,
        created_at: new Date().toISOString()
      });

      setShowEditor(true);
      setShowPresetsMenu(false);
      toast.success(isCustom ? `Plantilla personalizada '${templateToUse.title}' cargada` : `Plantilla base '${templateToUse.title}' cargada`);
    } catch (error) {
      console.error('Error loading template:', error);
      toast.error('Error al cargar la plantilla');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveTemplate = async () => {
    if (!editingRotation?.title || !editingRotation.entries?.length) {
      toast.error('Datos insuficientes para guardar plantilla');
      return;
    }

    setSaveLoading(true);
    try {
      const vehicleOrder: string[] = [];
      const entriesBase = editingRotation.entries.map(e => {
        const isFixed = !e.numero_interno || e.numero_interno === 'XXX' || e.numero_interno.includes('DESCANSO');
        if (!isFixed) {
          vehicleOrder.push(e.numero_interno!);
        }
        return {
          table_id: e.table_id,
          table_number: e.table_number,
          hora: e.hora,
          origen: e.origen,
          destino: e.destino,
          via: e.via,
          highlight_color: (e.highlight_color || 0) as 0 | 1 | 2 | 3,
          is_fixed: isFixed
        };
      });

      const template: RotationTemplate = {
        title: editingRotation.title,
        zona: editingRotation.zona!,
        type: editingRotation.type!,
        novedades: editingRotation.novedades || [],
        taller_numero: editingRotation.taller_numero,
        vehicle_order: vehicleOrder,
        entries_base: entriesBase,
        updated_at: new Date().toISOString()
      };

      await firestoreService.saveRotationTemplate(template);
      toast.success('Plantilla guardada en Firestore');
      
      // Refresh templates list
      const fetched = await firestoreService.getRotationTemplates();
      setCustomTemplates(fetched);
    } catch (error) {
      console.error('Error saving template:', error);
      toast.error('Error al guardar plantilla');
    } finally {
      setSaveLoading(false);
    }
  };

  const handleLoadHistory = async (title: string) => {
    if (!title) return;
    setLoadingHistory(true);
    setHistoryTemplateTitle(title);
    try {
      const history = await firestoreService.getAppliedRotationsByTemplate(title);
      
      const dates = history.map(r => r.fecha).sort();
      const allTables = new Set<string>();
      const grid: Record<string, Record<string, string>> = {};

      history.forEach(r => {
        r.entries.forEach(e => {
          allTables.add(e.table_number);
          if (!grid[e.table_number]) grid[e.table_number] = {};
          grid[e.table_number][r.fecha] = e.numero_interno || '—';
        });
      });

      const sortedTables = Array.from(allTables).sort((a, b) => {
        const numA = parseInt(a);
        const numB = parseInt(b);
        if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
        return (a || '').localeCompare(b || '');
      });

      setHistoryData({
        dates,
        tables: sortedTables,
        grid
      });
    } catch (error) {
      console.error('Error loading history:', error);
      toast.error('Error al cargar historial');
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleEdit = (rotation: Rotation) => {
    setEditingRotation(rotation);
    setShowEditor(true);
  };

  const handleSave = async () => {
    if (!editingRotation?.title || !editingRotation.entries?.length) {
      toast.error('Por favor complete los campos obligatorios');
      return;
    }

    try {
      if (editingRotation.id) {
        await firestoreService.updateRotation(editingRotation.id, editingRotation);
        toast.success('Rotación actualizada');
      } else {
        await firestoreService.createRotation(editingRotation as Rotation);
        toast.success('Rotación guardada');
      }
      setShowEditor(false);
      loadData();
    } catch (error) {
      console.error('Error saving rotation:', error);
      toast.error('Error al guardar');
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('¿Eliminar esta rotación?')) return;
    try {
      await firestoreService.deleteRotation(id);
      toast.success('Rotación eliminada');
      loadData();
    } catch (error) {
      toast.error('Error al eliminar');
    }
  };

  const handleCopyImage = async () => {
    if (!rotationRef.current) return;
    
    try {
      const dataUrl = await toPng(rotationRef.current, { cacheBust: true });
      const blob = await fetch(dataUrl).then(res => res.blob());
      const item = new ClipboardItem({ 'image/png': blob });
      await navigator.clipboard.write([item]);
      toast.success('Imagen copiada al portapapeles');
    } catch (error) {
      console.error('Error copying image:', error);
      toast.error('Error al copiar imagen');
    }
  };

  const handleApplyToRodamiento = async (rotation: Rotation) => {
    if (!window.confirm(`¿Desea cargar esta rotación en el rodamiento del día ${format(new Date(rotation.fecha + 'T12:00:00'), 'dd/MM/yyyy')}? Esto reemplazará las asignaciones actuales de estas tablas.`)) {
      return;
    }

    const toastId = toast.loading('Cargando rotación en el rodamiento...');
    try {
      for (const entry of rotation.entries) {
        if (entry.vehicle_id && entry.table_id) {
          await firestoreService.assignVehicleToTable(
            entry.vehicle_id,
            entry.table_id,
            rotation.fecha,
            profile?.email || 'sistema'
          );
        }
      }
      
      // Mark as applied to make it historic/immutable
      await firestoreService.updateRotation(rotation.id!, { 
        ...rotation, 
        status: 'applied' 
      });

      toast.success('Rodamiento actualizado y rotación marcada como Histórica', { id: toastId });
    } catch (error) {
      console.error('Error applying rotation:', error);
      toast.error('Error al aplicar rotación', { id: toastId });
    }
  };

  const addEntry = () => {
    const newEntry: RotationEntry = {
      table_id: '',
      table_number: '',
      numero_interno: '',
      hora: '',
      origen: '',
      destino: '',
      via: '',
      is_highlighted: false
    };
    setEditingRotation(prev => ({
      ...prev,
      entries: [...(prev?.entries || []), newEntry]
    }));
  };

  const updateEntry = (index: number, field: keyof RotationEntry, value: any) => {
    const newEntries = [...(editingRotation?.entries || [])];
    
    if (field === 'table_id') {
      const table = tables.find(t => t.id === value);
      newEntries[index] = { 
        ...newEntries[index], 
        table_id: value, 
        table_number: table?.numero_tabla || '',
        // Auto-fill some fields if possible? Maybe not yet
      };
    } else if (field === 'vehicle_id') {
      const vehicle = vehicles.find(v => v.id === value);
      newEntries[index] = {
        ...newEntries[index],
        vehicle_id: value,
        numero_interno: vehicle?.numero_interno || ''
      };
    } else {
      newEntries[index] = { ...newEntries[index], [field]: value };
    }

    setEditingRotation(prev => ({ ...prev, entries: newEntries }));
  };

  const removeEntry = (index: number) => {
    const newEntries = editingRotation?.entries?.filter((_, i) => i !== index);
    setEditingRotation(prev => ({ ...prev, entries: newEntries }));
  };

  const clearAllEntries = () => {
    if (!editingRotation?.entries?.length) return;
    if (!window.confirm('¿Desea eliminar TODAS las filas de la tabla?')) return;
    setEditingRotation(prev => prev ? { ...prev, entries: [] } : prev);
    toast.info('Tabla vaciada');
  };

  const clearOnlyVehicles = () => {
    if (!editingRotation?.entries?.length) return;
    if (!window.confirm('¿Desea quitar todos los vehículos de la tabla? Horas y tablas se mantendrán.')) return;
    const cleared = (editingRotation?.entries || []).map(e => ({
      ...e,
      vehicle_id: '',
      numero_interno: ''
    }));
    setEditingRotation(prev => prev ? { ...prev, entries: cleared } : prev);
    toast.info('Vehículos removidos');
  };

  const addNovedad = () => {
    setEditingRotation(prev => ({
      ...prev,
      novedades: [...(prev?.novedades || []), '']
    }));
  };

  const updateNovedad = (index: number, value: string) => {
    const newNovedades = [...(editingRotation?.novedades || [])];
    newNovedades[index] = value;
    setEditingRotation(prev => ({ ...prev, novedades: newNovedades }));
  };

  const removeNovedad = (index: number) => {
    const newNovedades = editingRotation?.novedades?.filter((_, i) => i !== index);
    setEditingRotation(prev => ({ ...prev, novedades: newNovedades }));
  };

  const usedVehicleIds = editingRotation?.entries?.map(e => e.vehicle_id).filter(Boolean) as string[] || [];
  const usedTableIds = editingRotation?.entries?.map(e => e.table_id).filter(Boolean) as string[] || [];
  const isApplied = editingRotation?.status === 'applied';

  const filteredRotations = rotations
    .filter(r => 
      r.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.zona.toLowerCase().includes(searchTerm.toLowerCase())
    )
    .sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Repeat className="text-blue-500 w-6 h-6" />
            Rotaciones
          </h1>
          <p className="text-slate-400">Gestión de asignaciones fijas y programación de rodamiento</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <button 
              onClick={() => setShowPresetsMenu(!showPresetsMenu)}
              className="bg-slate-800 hover:bg-slate-700 text-white px-4 py-2 rounded-lg flex items-center gap-2 font-bold transition-all border border-slate-700"
            >
              <FileCode className="w-5 h-5 text-amber-500" />
              Cargar Plantilla
            </button>
            <AnimatePresence>
              {showPresetsMenu && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setShowPresetsMenu(false)} />
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.95, y: 10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: 10 }}
                    className="absolute right-0 mt-2 w-72 bg-slate-900 border border-slate-800 rounded-xl shadow-2xl z-20 py-2 overflow-hidden"
                  >
                    <div className="px-4 py-2 border-b border-slate-800">
                      <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Plantillas Disponibles</p>
                    </div>
                    <div className="max-h-[500px] overflow-y-auto">
                      {customTemplates.length > 0 && (
                        <>
                          <div className="px-4 py-2 bg-emerald-800/20">
                            <p className="text-[10px] font-black text-emerald-400 uppercase tracking-widest">Plantillas Guardadas (Firestore)</p>
                          </div>
                          {customTemplates.map((template, idx) => (
                            <button
                              key={`custom-${template.id || idx}`}
                              onClick={() => handleLoadTemplate(template)}
                              className="w-full text-left px-4 py-3 hover:bg-slate-800 flex items-start gap-3 transition-colors border-b border-slate-800/50 last:border-0"
                            >
                              <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-500 flex-shrink-0">
                                <Save className="w-4 h-4" />
                              </div>
                              <div>
                                <p className="text-xs font-bold text-white line-clamp-1">{template.title}</p>
                                <p className="text-[10px] text-slate-500 uppercase font-black tracking-tighter">{template.zona} • {template.type === 'WEEK' ? 'Semana' : 'FDS'}</p>
                              </div>
                            </button>
                          ))}
                        </>
                      )}

                      <div className="px-4 py-2 bg-slate-800/50">
                        <p className="text-[10px] font-black text-blue-400 uppercase tracking-widest">Lunes a Sábados</p>
                      </div>
                      {PREDEFINED_ROTATIONS.filter(p => p.type === 'WEEK').map((preset, idx) => (
                        <button
                          key={`week-${idx}`}
                          onClick={() => handleLoadTemplate(preset)}
                          className="w-full text-left px-4 py-3 hover:bg-slate-800 flex items-start gap-3 transition-colors border-b border-slate-800/50 last:border-0"
                        >
                          <div className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center text-slate-400 flex-shrink-0">
                            <Repeat className="w-4 h-4" />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-white line-clamp-1">{preset.title}</p>
                            <p className="text-[10px] text-slate-500 uppercase font-black tracking-tighter">{preset.zona}</p>
                          </div>
                        </button>
                      ))}

                      <div className="px-4 py-2 bg-slate-800/50 mt-2">
                        <p className="text-[10px] font-black text-amber-400 uppercase tracking-widest">Domingos y Festivos</p>
                      </div>
                      {PREDEFINED_ROTATIONS.filter(p => p.type === 'WEEKEND').map((preset, idx) => (
                        <button
                          key={`weekend-${idx}`}
                          onClick={() => handleLoadTemplate(preset)}
                          className="w-full text-left px-4 py-3 hover:bg-slate-800 flex items-start gap-3 transition-colors border-b border-slate-800/50 last:border-0"
                        >
                          <div className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center text-slate-400 flex-shrink-0">
                            <Repeat className="w-4 h-4" />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-white line-clamp-1">{preset.title}</p>
                            <p className="text-[10px] text-slate-500 uppercase font-black tracking-tighter">{preset.zona}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>
          <button 
            onClick={() => setShowHistory(true)}
            className="bg-slate-800 hover:bg-slate-700 text-white px-4 py-2 rounded-lg flex items-center gap-2 font-bold transition-all border border-slate-700"
          >
            <HistoryIcon className="w-5 h-5 text-emerald-500" />
            Historial
          </button>
          <button 
            onClick={handleCreateNew}
            className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg flex items-center gap-2 font-bold transition-all shadow-lg"
          >
            <Plus className="w-5 h-5" />
            Nueva Personalizada
          </button>
        </div>
      </div>

        <div className="bg-slate-900 border-2 border-blue-500/30 p-5 rounded-2xl flex flex-col md:flex-row items-center gap-6 shadow-xl shadow-blue-900/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-blue-500/10 flex items-center justify-center">
              <Calendar className="text-blue-500 w-6 h-6" />
            </div>
            <div>
              <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Consultar Periodo</p>
              <h2 className="text-sm font-bold text-white">Rango de Rotaciones</h2>
            </div>
          </div>
          
          <div className="flex-1 flex flex-col sm:flex-row items-center gap-3 w-full">
            <div className="relative flex-1 w-full">
              <input 
                type="date"
                value={dateRange.start}
                onChange={(e) => setDateRange(prev => ({ ...prev, start: e.target.value }))}
                className="w-full bg-slate-800 border border-slate-700 text-white text-xs font-bold p-3 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 transition-all appearance-none"
              />
              <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-500">
                <ChevronRight className="w-4 h-4 rotate-90" />
              </div>
            </div>
            <span className="text-slate-600 font-black text-xs uppercase">al</span>
            <div className="relative flex-1 w-full">
              <input 
                type="date"
                value={dateRange.end}
                onChange={(e) => setDateRange(prev => ({ ...prev, end: e.target.value }))}
                className="w-full bg-slate-800 border border-slate-700 text-white text-xs font-bold p-3 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 transition-all appearance-none"
              />
              <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-500">
                <ChevronRight className="w-4 h-4 rotate-90" />
              </div>
            </div>
          </div>
        </div>

        <div className="bg-slate-900/50 border border-slate-800 p-5 rounded-2xl flex items-center gap-4 md:col-span-2">
          <div className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center">
            <Search className="text-slate-400 w-5 h-5" />
          </div>
          <div className="flex-1">
            <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Filtrado Rápido</p>
            <input 
              type="text"
              placeholder="Buscar por título o zona..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="bg-transparent border-none text-white text-sm font-medium outline-none w-full mt-0.5"
            />
          </div>
        </div>

      <div className="flex flex-col sm:flex-row items-center justify-between bg-slate-900 border-2 border-slate-800 px-6 py-4 rounded-2xl shadow-xl gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-blue-600 flex items-center justify-center shadow-lg shadow-blue-900/40">
            <Calendar className="text-white w-6 h-6" />
          </div>
          <div>
            <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest leading-none mb-1">Periodo Actual</p>
            <p className="text-sm font-bold text-white">
              {rotations.length > 0 ? (
                <>
                  Del <span className="text-blue-400">{format(new Date(Math.min(...rotations.map(r => new Date(r.fecha).getTime())) + 12*60*60*1000), 'dd MMM')}</span> al <span className="text-blue-400">{format(new Date(Math.max(...rotations.map(r => new Date(r.fecha).getTime())) + 12*60*60*1000), 'dd MMM yyyy')}</span>
                </>
              ) : (
                "Sin rotaciones registradas"
              )}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-6 divide-x divide-slate-800">
          <div className="px-6 text-center">
            <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest leading-none mb-1">Total Rotaciones</p>
            <p className="text-xl font-black text-white">{rotations.length}</p>
          </div>
          <div className="pl-6 text-center">
            <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest leading-none mb-1">Zonas Activas</p>
            <p className="text-xl font-black text-blue-400">{new Set(rotations.map(r => r.zona)).size}</p>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between bg-slate-900/30 px-6 py-3 rounded-xl border border-slate-800 shadow-inner">
        <p className="text-slate-400 text-[10px] sm:text-xs font-medium">
          Mostrando <span className="text-blue-400 font-black text-sm">{filteredRotations.length}</span> rotaciones entre el <span className="text-white font-bold">{format(new Date(dateRange.start + 'T12:00:00'), 'dd/MM/yyyy')}</span> y el <span className="text-white font-bold">{format(new Date(dateRange.end + 'T12:00:00'), 'dd/MM/yyyy')}</span>
        </p>
        <div className="flex items-center gap-2">
          {searchTerm && (
            <span className="bg-blue-500/10 text-blue-400 text-[9px] sm:text-[10px] font-black px-2 py-1 rounded-lg uppercase flex items-center gap-1 border border-blue-500/20">
              Filtro: {searchTerm}
              <button 
                onClick={() => setSearchTerm('')}
                className="hover:text-white transition-colors cursor-pointer p-0.5"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-4">
          <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-slate-500 font-medium tracking-widest uppercase text-xs">Cargando rotaciones...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
          <AnimatePresence>
            {filteredRotations.map((rotation) => (
              <motion.div
                key={rotation.id}
                layout
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl hover:border-slate-700 transition-all group"
              >
                <div className="p-4 border-b border-slate-800 bg-slate-900/50 flex items-center justify-between">
                  <div>
                    <h3 className="text-white font-bold">{rotation.title}</h3>
                    <div className="flex items-center gap-2 mt-1">
                      <span className={cn(
                        "text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-widest",
                        rotation.type === 'WEEK' ? "bg-blue-500/20 text-blue-400" : "bg-purple-500/20 text-purple-400"
                      )}>
                        {rotation.type === 'WEEK' ? 'Semana' : 'Fin de Semana'}
                      </span>
                      {rotation.status === 'applied' && (
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-widest bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                          Histórico
                        </span>
                      )}
                      <span className="text-[10px] font-black text-slate-500 uppercase flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        {rotation.zona}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button 
                      onClick={() => handleEdit(rotation)}
                      className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-all"
                    >
                      <Settings2 className="w-4 h-4" />
                    </button>
                    {rotation.status !== 'applied' && (
                      <button 
                        onClick={() => handleDelete(rotation.id!)}
                        className="p-2 text-rose-500/50 hover:text-rose-500 hover:bg-rose-500/10 rounded-lg transition-all"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {format(new Date(rotation.fecha + 'T12:00:00'), 'EEEE, d MMMM', { locale: es })}
                    </span>
                    <span className="font-bold text-slate-300">{rotation.entries.length} Tablas</span>
                  </div>

                  <div className="space-y-1">
                    {rotation.entries.slice(0, 3).map((entry, idx) => (
                      <div key={idx} className="flex items-center justify-between p-2 rounded-lg bg-slate-800/30 text-xs">
                        <span className="text-slate-300 font-medium">T{entry.table_number}</span>
                        <span className="text-blue-400 font-bold">Móvil {entry.numero_interno}</span>
                        <span className="text-slate-500">{entry.hora}</span>
                      </div>
                    ))}
                    {rotation.entries.length > 3 && (
                      <p className="text-[10px] text-center text-slate-600 font-bold uppercase py-1">
                        + {rotation.entries.length - 3} tablas más
                      </p>
                    )}
                  </div>
                </div>

                <div className="p-3 bg-slate-800/50 flex items-center gap-2">
                  <button 
                    onClick={() => handleApplyToRodamiento(rotation)}
                    disabled={rotation.status === 'applied'}
                    className={cn(
                      "flex-1 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-lg",
                      rotation.status === 'applied' 
                        ? "bg-slate-700 text-slate-400 cursor-not-allowed shadow-none" 
                        : "bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-900/20"
                    )}
                  >
                    <Repeat className="w-4 h-4" />
                    {rotation.status === 'applied' ? 'Ya Cargado en Rodamiento' : 'Cargar Rodamiento'}
                  </button>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {/* Editor Modal */}
      {showEditor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 md:p-8 bg-slate-950/80 backdrop-blur-sm overflow-hidden">
          <motion.div 
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="bg-slate-900 border border-slate-800 w-full max-w-6xl h-full flex flex-col rounded-3xl shadow-2xl overflow-hidden"
          >
            <div className="p-6 border-b border-slate-800 flex items-center justify-between flex-shrink-0">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-blue-600/20 flex items-center justify-center text-blue-500">
                  <Repeat className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-white">
                    {isApplied ? 'Ver Rotación (Histórico)' : (editingRotation?.id ? 'Editar Rotación' : 'Nueva Rotación')}
                  </h2>
                  <p className="text-slate-400 text-sm">
                    {isApplied ? 'Esta rotación ya fue cargada y no puede modificarse' : 'Configure las tablas y novedades'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button 
                  onClick={handleCopyImage}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-4 py-2 rounded-xl flex items-center gap-2 font-bold transition-all"
                >
                  <Copy className="w-4 h-4" />
                  Copiar Imagen
                </button>
                {!isApplied && (
                  <>
                    <button 
                      onClick={handleSaveTemplate}
                      disabled={saveLoading}
                      className="bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white px-4 py-2 rounded-xl flex items-center gap-2 font-bold transition-all shadow-lg"
                    >
                      {saveLoading ? (
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      ) : (
                        <FileCode className="w-4 h-4" />
                      )}
                      Guardar Plantilla
                    </button>
                    <button 
                      onClick={handleSave}
                      className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl flex items-center gap-2 font-bold transition-all"
                    >
                      <Save className="w-4 h-4" />
                      Guardar
                    </button>
                  </>
                )}
                <button 
                  onClick={() => setShowEditor(false)}
                  className="bg-slate-800 hover:bg-red-500/20 text-slate-400 hover:text-red-500 p-2 rounded-xl transition-all"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 md:p-10 space-y-10 custom-scrollbar">
              {/* Header Info */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                <div className="md:col-span-2">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-2">Título de la Rotación</label>
                  <input 
                    type="text"
                    value={editingRotation?.title || ''}
                    disabled={isApplied}
                    onChange={(e) => setEditingRotation(prev => ({ ...prev, title: e.target.value }))}
                    placeholder="Ej: Líneas Metro - Lunes a Viernes"
                    className={cn(
                      "w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500 transition-all font-bold",
                      isApplied && "opacity-50 cursor-not-allowed"
                    )}
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-2">Fecha (Para Rodamiento)</label>
                  <input 
                    type="date"
                    value={editingRotation?.fecha || ''}
                    disabled={isApplied}
                    onChange={(e) => setEditingRotation(prev => ({ ...prev, fecha: e.target.value }))}
                    className={cn(
                      "w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500 transition-all",
                      isApplied && "opacity-50 cursor-not-allowed"
                    )}
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-2">Zona / Tipo</label>
                  <div className="flex flex-col gap-2">
                    <select 
                      value={editingRotation?.zona || ''}
                      disabled={isApplied}
                      onChange={(e) => setEditingRotation(prev => ({ ...prev, zona: e.target.value }))}
                      className={cn(
                        "w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-4 py-2 outline-none focus:ring-2 focus:ring-blue-500 transition-all font-bold",
                        isApplied && "opacity-50 cursor-not-allowed"
                      )}
                    >
                      <option value="METRO" className="bg-slate-900">Metro</option>
                      <option value="NORTE" className="bg-slate-900">Norte</option>
                      <option value="SUR" className="bg-slate-900">Sur</option>
                      <option value="RIONEGRO" className="bg-slate-900">Rionegro</option>
                      <option value="URBANO" className="bg-slate-900">Urbano</option>
                    </select>
                    <select 
                      value={editingRotation?.type || 'WEEK'}
                      disabled={isApplied}
                      onChange={(e) => setEditingRotation(prev => ({ ...prev, type: e.target.value as any }))}
                      className={cn(
                        "w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-4 py-2 outline-none focus:ring-2 focus:ring-blue-500 transition-all font-bold",
                        isApplied && "opacity-50 cursor-not-allowed"
                      )}
                    >
                      <option value="WEEK" className="bg-slate-900">Lunes a Viernes/Sábado</option>
                      <option value="WEEKEND" className="bg-slate-900">Domingo y Festivo</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Entries Table */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-white font-bold flex items-center gap-2">
                    <Settings2 className="w-5 h-5 text-blue-500" />
                    Asignación de Vehículos
                    {isApplied && (
                      <span className="ml-2 bg-emerald-500/10 text-emerald-500 text-[9px] font-black px-2 py-1 rounded border border-emerald-500/20 uppercase">
                        Solo Lectura (Histórico)
                      </span>
                    )}
                  </h3>
                  {!isApplied && (
                    <div className="flex items-center gap-2">
                      <button 
                        onClick={clearOnlyVehicles}
                        className="text-amber-400 hover:text-amber-300 text-[10px] font-black flex items-center gap-1 bg-amber-400/10 px-2 py-1.5 rounded-lg transition-all border border-amber-500/20"
                      >
                        <Trash className="w-3 h-3" />
                        Remover Móviles
                      </button>
                      <button 
                        onClick={clearAllEntries}
                        className="text-red-400 hover:text-red-300 text-[10px] font-black flex items-center gap-1 bg-red-400/10 px-2 py-1.5 rounded-lg transition-all border border-red-500/20"
                      >
                        <Trash2 className="w-3 h-3" />
                        Vaciar Tabla
                      </button>
                      <button 
                        onClick={addEntry}
                        className="text-blue-400 hover:text-blue-300 text-[10px] font-black flex items-center gap-1 bg-blue-400/10 px-3 py-2 rounded-lg transition-all border border-blue-500/20 shadow-lg shadow-blue-900/20"
                      >
                        <Plus className="w-4 h-4" />
                        Añadir Fila
                      </button>
                    </div>
                  )}
                </div>

                <div className="bg-slate-800/30 border border-slate-700 p-2 rounded-2xl overflow-x-auto">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="text-[10px] font-black text-slate-500 uppercase tracking-widest border-b border-slate-700">
                        <th className="px-3 py-3 text-left">Tabla</th>
                        <th className="px-3 py-3 text-left">Internal</th>
                        <th className="px-3 py-3 text-left w-32">Hora</th>
                        <th className="px-3 py-3 text-left">Origen</th>
                        <th className="px-3 py-3 text-left">Vía</th>
                        <th className="px-3 py-3 text-left">Destino</th>
                        <th className="px-3 py-3 text-center w-32">Destacar</th>
                        <th className="px-3 py-3 text-center w-12"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-700/50">
                      {editingRotation?.entries?.map((entry, idx) => (
                        <tr key={idx} className="group hover:bg-slate-700/20 transition-all">
                          <td className="px-3 py-2 w-64 min-w-[200px]">
                            <TableCombobox 
                              tables={tables}
                              value={entry.table_id}
                              onChange={(val) => updateEntry(idx, 'table_id', val)}
                              onClear={() => updateEntry(idx, 'table_id', '')}
                              excludeIds={usedTableIds.filter(id => id !== entry.table_id)}
                              placeholder="SEL. TABLA..."
                            />
                          </td>
                          <td className="px-3 py-2">
                            <VehicleCombobox 
                              vehicles={vehicles}
                              value={entry.vehicle_id || ''}
                              disabled={isApplied}
                              onChange={(val) => updateEntry(idx, 'vehicle_id', val)}
                              onClear={() => updateEntry(idx, 'vehicle_id', '')}
                              excludeIds={usedVehicleIds.filter(id => id !== entry.vehicle_id)}
                              placeholder="MÓVIL"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input 
                              type="text"
                              value={entry.hora}
                              disabled={isApplied}
                              placeholder="HH:mm AM"
                              onChange={(e) => updateEntry(idx, 'hora', e.target.value)}
                              className={cn(
                                "w-full bg-slate-900 text-white text-[10px] font-bold outline-none border border-slate-700 rounded p-1",
                                (entry.hora?.toUpperCase().includes('DESCANSO') || entry.hora?.toUpperCase().includes('DESCANSA')) && "text-rose-400 border-rose-500/30",
                                isApplied && "opacity-50 cursor-not-allowed"
                              )}
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input 
                              type="text"
                              value={entry.origen}
                              disabled={isApplied}
                              onChange={(e) => updateEntry(idx, 'origen', e.target.value)}
                              className={cn(
                                "w-full bg-slate-900 border border-slate-700 text-white rounded p-1 text-[10px] outline-none focus:border-blue-500/50 transition-all font-medium",
                                isApplied && "opacity-50 cursor-not-allowed"
                              )}
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input 
                              type="text"
                              value={entry.via}
                              disabled={isApplied}
                              onChange={(e) => updateEntry(idx, 'via', e.target.value)}
                              className={cn(
                                "w-full bg-slate-900 border border-slate-700 text-white rounded p-1 text-[10px] outline-none focus:border-blue-500/50 transition-all font-medium",
                                isApplied && "opacity-50 cursor-not-allowed"
                              )}
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input 
                              type="text"
                              value={entry.destino}
                              disabled={isApplied}
                              onChange={(e) => updateEntry(idx, 'destino', e.target.value)}
                              className={cn(
                                "w-full bg-slate-900 border border-slate-700 text-white rounded p-1 text-[10px] outline-none focus:border-blue-500/50 transition-all font-medium",
                                isApplied && "opacity-50 cursor-not-allowed"
                              )}
                            />
                          </td>
                          <td className="px-3 py-2 text-center">
                            <div className="flex items-center justify-center gap-1">
                              {[0, 1, 2, 3].map((colorIndex) => (
                                <button
                                  key={colorIndex}
                                  disabled={isApplied}
                                  onClick={() => updateEntry(idx, 'highlight_color', colorIndex)}
                                  className={cn(
                                    "w-4 h-4 rounded border transition-all relative overflow-hidden",
                                    colorIndex === 0 ? "border-slate-700 bg-slate-900" : "border-transparent",
                                    entry.highlight_color === colorIndex ? "ring-1 ring-blue-500 ring-offset-1 ring-offset-slate-900 overflow-visible" : "opacity-60 hover:opacity-100"
                                  )}
                                  style={{ backgroundColor: HIGHLIGHT_COLORS[colorIndex as keyof typeof HIGHLIGHT_COLORS].bg }}
                                  title={HIGHLIGHT_COLORS[colorIndex as keyof typeof HIGHLIGHT_COLORS].label}
                                >
                                  {colorIndex === 0 && <Palette className="w-2 h-2 text-slate-600 absolute inset-0 m-auto" />}
                                  {entry.highlight_color === colorIndex && (
                                    <div className="absolute -top-1 -right-1 w-2 h-2 bg-blue-500 rounded-full border border-slate-900" />
                                  )}
                                </button>
                              ))}
                            </div>
                          </td>
                          <td className="px-3 py-2">
                            {!isApplied && (
                              <button 
                                onClick={() => removeEntry(idx)}
                                className="p-1 text-slate-500 hover:text-red-500 rounded transition-all"
                              >
                                <Trash className="w-4 h-4" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!editingRotation?.entries?.length && (
                    <div className="py-20 text-center space-y-3">
                      <Repeat className="w-10 h-10 text-slate-700 mx-auto" />
                      <p className="text-slate-500 text-sm">No hay tablas asignadas aún</p>
                      <button onClick={addEntry} className="text-blue-500 hover:underline text-xs font-bold">Empieza añadiendo una</button>
                    </div>
                  )}
                </div>
              </div>

              {/* Novedades & Taller */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-white font-bold flex items-center gap-2">
                      <AlertCircle className="w-5 h-5 text-amber-500" />
                      Novedades (Múltiples Filas)
                    </h3>
                    <button 
                      onClick={addNovedad}
                      className="text-amber-500 hover:text-amber-400 text-xs font-bold flex items-center gap-1"
                    >
                      <Plus className="w-4 h-4" /> Añadir
                    </button>
                  </div>
                  <div className="space-y-2">
                    {editingRotation?.novedades?.map((nov, idx) => (
                      <div key={idx} className="flex gap-2">
                        <input 
                          type="text"
                          value={nov}
                          onChange={(e) => updateNovedad(idx, e.target.value)}
                          placeholder="Nota para el conductor..."
                          className="flex-1 bg-slate-800 border border-slate-700 text-white text-sm rounded-xl px-4 py-2 outline-none focus:ring-2 focus:ring-amber-500 transition-all"
                        />
                        <button 
                          onClick={() => removeNovedad(idx)}
                          className="p-2 text-slate-500 hover:text-red-500 transition-all"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-4">
                  <h3 className="text-white font-bold flex items-center gap-2">
                    <Wrench className="w-5 h-5 text-slate-400" />
                    Vehículos en Taller
                  </h3>
                  <textarea 
                    value={editingRotation?.taller_numero || ''}
                    onChange={(e) => setEditingRotation(prev => ({ ...prev, taller_numero: e.target.value }))}
                    placeholder="Escriba los números internos en taller..."
                    className="w-full bg-slate-800 border border-slate-700 text-white text-sm rounded-xl px-4 py-2 outline-none focus:ring-2 focus:ring-slate-500 transition-all h-24"
                  />
                </div>
              </div>

              {/* Preview Rendering for Image Capture */}
              <div className="space-y-4">
                <h3 className="text-white font-bold uppercase tracking-widest text-[10px] text-center">Vista Previa de Imagen</h3>
                <div className="bg-white overflow-hidden p-4 rounded-xl flex justify-center">
                  <div 
                    ref={rotationRef} 
                    className="w-[1000px] bg-white text-black font-sans shadow-lg select-none"
                    style={{ minHeight: '400px' }}
                  >
                    {/* Header */}
                    <div className="bg-[#001F3F] text-white p-2 text-center text-3xl font-black uppercase tracking-tighter">
                      {format(new Date(editingRotation?.fecha + 'T12:00:00'), 'dd/MM/yyyy')}
                    </div>
                    <div className="bg-[#003366] text-white p-2 text-center text-4xl font-black uppercase tracking-tighter border-t border-blue-900">
                      {editingRotation?.title || 'SIN TÍTULO'}
                    </div>
                    
                    {/* Table */}
                    <table className="w-full border-collapse border border-black text-sm">
                      <thead>
                        <tr className="bg-[#003366] text-white font-black text-lg">
                          <th className="border border-black px-2 py-4 w-1/6">Numero Tabla</th>
                          <th className="border border-black px-2 py-4 w-1/6">Numero Interno</th>
                          <th className="border border-black px-2 py-4 w-1/6">Hora de Salida</th>
                          <th className="border border-black px-2 py-4 w-1/6">Origen</th>
                          <th className="border border-black px-2 py-4 w-1/8">Via</th>
                          <th className="border border-black px-2 py-4 w-1/6">Destino</th>
                        </tr>
                      </thead>
                      <tbody className="text-center font-bold">
                        {editingRotation?.entries?.map((entry, idx) => (
                          <tr 
                            key={idx} 
                            style={{ backgroundColor: HIGHLIGHT_COLORS[(entry.highlight_color || 0) as keyof typeof HIGHLIGHT_COLORS].bg }}
                            className="text-2xl"
                          >
                            <td className="border border-black px-2 py-4">{entry.table_number || '---'}</td>
                            <td className="border border-black px-2 py-4" style={{ 
                              backgroundColor: !entry.numero_interno ? 'red' : undefined, 
                              color: !entry.numero_interno ? 'white' : 'inherit' 
                            }}>
                              {entry.numero_interno || 'XXX'}
                            </td>
                            <td className="border border-black px-2 py-4">{entry.hora || '---'}</td>
                            <td className="border border-black px-2 py-4">{entry.origen || '---'}</td>
                            <td className="border border-black px-2 py-4" style={{ backgroundColor: '#DBE5F1' }}>{entry.via || ''}</td>
                            <td className="border border-black px-2 py-4">{entry.destino || '---'}</td>
                          </tr>
                        ))}
                        {/* Taller Row */}
                        <tr className="bg-[#FB923C] text-black text-2xl font-black uppercase">
                          <td className="border border-black px-2 py-2">Taller</td>
                          <td colSpan={5} className="border border-black px-2 py-2 text-left italic">
                            {editingRotation?.taller_numero || ''}
                          </td>
                        </tr>
                        {/* Novedades Rows */}
                        {editingRotation?.novedades?.map((nov, idx) => (
                          <tr key={idx} className="bg-[#BDD7EE] text-black text-2xl font-black uppercase">
                            <td className="border border-black px-2 py-2">Novedad</td>
                            <td colSpan={5} className="border border-black px-2 py-2 text-left">
                              {nov}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
      {/* History Modal */}
      <AnimatePresence>
        {showHistory && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 md:p-8 bg-slate-950/90 backdrop-blur-md">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-slate-900 border border-slate-800 w-full max-w-7xl h-[90vh] flex flex-col rounded-3xl shadow-2xl overflow-hidden"
            >
              <div className="p-6 border-b border-slate-800 flex items-center justify-between flex-shrink-0">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-600/20 flex items-center justify-center text-emerald-500">
                    <HistoryIcon className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-white">Historial de Rotaciones</h2>
                    <p className="text-slate-400 text-sm">Registro histórico de asignaciones por plantilla</p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowHistory(false)}
                  className="bg-slate-800 hover:bg-red-500/20 text-slate-400 hover:text-red-500 p-2 rounded-xl transition-all"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              <div className="p-6 border-b border-slate-800 bg-slate-800/20 flex items-center gap-4">
                <div className="w-full max-w-sm">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-1">Seleccionar Plantilla</label>
                  <select 
                    value={historyTemplateTitle}
                    onChange={(e) => handleLoadHistory(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-4 py-2 outline-none focus:ring-2 focus:ring-emerald-500 transition-all font-bold"
                  >
                    <option value="">Seleccione una plantilla...</option>
                    {[...new Set([
                      ...PREDEFINED_ROTATIONS.map(p => p.title),
                      ...rotations.map(r => r.title),
                      ...customTemplates.map(t => t.title)
                    ])].sort().map(title => (
                      <option key={title} value={title} className="bg-slate-900">{title}</option>
                    ))}
                  </select>
                </div>
                <div className="text-slate-500 text-[10px] font-black uppercase tracking-widest mt-4">
                  {historyData.dates.length} Fechas encontradas
                </div>
              </div>

              <div className="flex-1 overflow-auto custom-scrollbar p-6">
                {loadingHistory ? (
                  <div className="flex flex-col items-center justify-center h-full gap-4">
                    <div className="w-10 h-10 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin"></div>
                    <p className="text-slate-500 font-medium uppercase tracking-widest text-xs">Cargando datos históricos...</p>
                  </div>
                ) : historyData.dates.length > 0 ? (
                  <div className="relative overflow-x-auto border border-slate-800 rounded-xl">
                    <table className="w-full text-left border-collapse">
                      <thead className="sticky top-0 z-10">
                        <tr className="bg-slate-800 font-black text-[10px] uppercase tracking-widest text-slate-400">
                          <th className="p-4 border-b border-slate-700 sticky left-0 z-20 bg-slate-800 w-24">Tabla</th>
                          {historyData.dates.map(date => (
                            <th key={date} className="p-4 border-b border-slate-700 min-w-[100px] text-center">
                              <div className="flex flex-col items-center">
                                <span>{format(new Date(date + 'T12:00:00'), 'dd/MM/yyyy')}</span>
                                <span className="text-[8px] text-slate-500">{format(new Date(date + 'T12:00:00'), 'EEEE', { locale: es })}</span>
                              </div>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {historyData.tables.map(tableNum => (
                          <tr key={tableNum} className="hover:bg-slate-800/30 transition-colors border-b border-slate-800/50">
                            <td className="p-4 font-black text-white sticky left-0 z-10 bg-slate-900/90 backdrop-blur-sm border-r border-slate-800">
                              {tableNum}
                            </td>
                            {historyData.dates.map(date => {
                              const vehicle = historyData.grid[tableNum]?.[date];
                              const isXXX = vehicle === 'XXX' || !vehicle || vehicle === '—';
                              const isDescanso = vehicle?.includes('DESCANSO');
                              return (
                                <td 
                                  key={date} 
                                  className={cn(
                                    "p-4 text-center font-bold text-sm",
                                    (isXXX || isDescanso) ? "bg-slate-800/20 text-slate-600" : "text-blue-400"
                                  )}
                                >
                                  {vehicle || '—'}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center h-full text-slate-500 gap-2">
                    <Repeat className="w-12 h-12 opacity-20" />
                    <p className="font-bold uppercase tracking-widest text-xs">No hay datos históricos aplicados para esta plantilla</p>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
