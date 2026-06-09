import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { ReparticionTiempos } from './ReparticionTiempos';
import { TableCombobox } from './TableCombobox';
import { FilterInput } from './FilterInput';
import { 
  collection, 
  query, 
  where, 
  onSnapshot,
  getDocs,
  doc,
  getDoc,
  updateDoc
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { firestoreService } from '../services/firestoreService';
import { scoringService } from '../services/scoringService';
import { notificationService } from '../services/notificationService';
import { nimbusService } from '../services/nimbusService';
import { DailyOperation, Vehicle, ScheduleEntry, ScheduleTable, Driver, Novedad, RodamientoSnapshot, Rotation } from '../types';
import { format } from 'date-fns';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { 
  Search, 
  RefreshCw, 
  Zap,
  MapPin,
  Filter,
  Plus,
  Check,
  Trash2,
  X,
  Bus,
  Calendar as CalendarIcon,
  UserPlus,
  Settings2,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Monitor,
  Clock,
  Wrench,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  ArrowUpDown,
  ArrowRightLeft,
  MessageSquare,
  History,
  User,
  Save,
  Send,
  ShieldCheck,
  ShieldAlert,
  ExternalLink,
  Printer,
  Share2,
  MoreVertical,
  Filter as FilterIcon,
  UserCheck,
  UserMinus,
  FileSpreadsheet,
  Repeat
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn, compareTimes, generateWhatsAppLink } from '../lib/utils';
import { QuickActionModal } from './QuickActionModal';

import { useAuth } from '../contexts/AuthContext';
import { toast } from 'sonner';

const isWildcard = (num: string | undefined) => {
  if (!num) return true; // Si no hay número, falta vehículo
  const wildcards = ['0', '1111', '3333', '222', '2222', '333', '444', '4444', '555', '5555', '666', '6666', '777', '7777', '888', '8888', '999', '9999'];
  return wildcards.includes(num);
};




const VEHICLE_ORDERS: Record<string, string[]> = {
  'METRO': ['103', '112', '144', '173'],
  'LÍNEAS FIJAS': ['110', '115', '119', '129', '131', '135', '140'],
  'MEDELLÍN NORTE': ['102', '105', '106', '107', '108', '109', '113', '114', '116', '117', '118', '122', '123', '124', '125', '126', '127', '128', '130', '134', '136', '137', '139', '143', '145', '146', '147', '148', '149' , '157','176'],
  'MEDELLÍN SUR': ['151', '152', '153', '154', '155', '156', '158', '160', '161', '162', '163', '166', '170', '179', '180', '186', '187', '188', '189', '190', '191', '192', '195', '196', '198'],
  'RIONEGRO': ['197', '101', '121', '133', '138','104', '141', '111','142', '150', '159', '120', '164', '165', '167', '168', '132', '169', '172', '177', '178', '174', '181', '182', '183', '175', '184', '185',]
};

export const RodamientoTable: React.FC = () => {
  const { profile } = useAuth();
  const [rawOperations, setRawOperations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentDate, setCurrentDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [columnFilters, setColumnFilters] = useState({
    movil: '',
    hora: '',
    origen: '',
    destino: '',
    via: '',
    tabla: '',
    conductor: '',
    estado: ''
  });
  const [sortConfig, setSortConfig] = useState<{ key: string, direction: 'asc' | 'desc' | null }>({
    key: 'hora',
    direction: 'asc'
  });

  const handleSort = (key: string) => {
    setSortConfig(prev => {
      if (prev.key === key) {
        if (prev.direction === 'asc') return { key, direction: 'desc' };
        return { key: 'hora', direction: 'asc' }; // Reset to default
      }
      return { key, direction: 'asc' };
    });
  };

  const clearFilters = () => {
    setColumnFilters({
      movil: '',
      hora: '',
      origen: '',
      destino: '',
      via: '',
      tabla: '',
      conductor: '',
      estado: ''
    });
    setSearchTerm('');
  };
  
  // Assignment Modal State
  const [showReparticionModal, setShowReparticionModal] = useState(false);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [showQuickActionModal, setShowQuickActionModal] = useState(false);
  const [showTableActionsModal, setShowTableActionsModal] = useState(false);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [showDriverModal, setShowDriverModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showReplacementModal, setShowReplacementModal] = useState(false);
  const [replacementType, setReplacementType] = useState<'single' | 'double' | 'full'>('single');
  const [replacementVehicleId, setReplacementVehicleId] = useState('');
  const [replacementPassword, setReplacementPassword] = useState('');
  const [historyTab, setHistoryTab] = useState<'novedades' | 'snapshots'>('novedades');
  const [historyNovedades, setHistoryNovedades] = useState<Novedad[]>([]);
  const [historySnapshots, setHistorySnapshots] = useState<RodamientoSnapshot[]>([]);
  const [selectedSnapshot, setSelectedSnapshot] = useState<RodamientoSnapshot | null>(null);
  const [selectedOp, setSelectedOp] = useState<any>(null);
  const [newStatus, setNewStatus] = useState('OPERATIVO');
  const [observations, setObservations] = useState('');
  const [newTime, setNewTime] = useState('');
  const [noAfectaPuntaje, setNoAfectaPuntaje] = useState(false);
  const [notificationConfig, setNotificationConfig] = useState<{ 
    whatsappNumber: string, 
    telegramGroup: string,
    telegramBotToken?: string,
    telegramChatId?: string,
    autoNotify?: boolean
  } | null>(null);
  
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [tables, setTables] = useState<ScheduleTable[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [allSchedules, setAllSchedules] = useState<ScheduleEntry[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
  const [assigning, setAssigning] = useState(false);
  const [syncingNimbus, setSyncingNimbus] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [deleteOpConfirm, setDeleteOpConfirm] = useState<string | null>(null);
  const [showCanceled, setShowCanceled] = useState(false);
  
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
  const [isRefreshing, setIsRefreshing] = useState(false);

  const operations = useMemo(() => {
    return rawOperations.map((op) => {
      const vehicle = vehicles.find(v => v.id === op.vehicle_id) || null;
      const scheduleRaw = allSchedules.find(s => s.id === op.schedule_id) || null;
      
      const schedule = scheduleRaw ? {
        ...scheduleRaw,
        hora: op.new_time || scheduleRaw.hora
      } : null;

      const table = schedule?.table_id ? tables.find(t => t.id === schedule.table_id) || null : null;

      return { ...op, vehicle, schedule, table };
    }).sort((a, b) => compareTimes(a.schedule?.hora || '', b.schedule?.hora || ''));
  }, [rawOperations, vehicles, tables, allSchedules]);

  useEffect(() => {
    if (!profile || !currentDate) return;

    setLoading(true);
    const opsQuery = query(
      collection(db, 'daily_operations'), 
      where('fecha', '==', currentDate)
    );

    const unsubscribe = onSnapshot(opsQuery, (snapshot) => {
      const opsRaw = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setRawOperations(opsRaw);
      setLastUpdated(new Date());
      setLoading(false);
      setIsRefreshing(false);
    }, (error) => {
      console.error('Error in operations snapshot:', error);
      toast.error('Error al sincronizar operaciones');
      setLoading(false);
      setIsRefreshing(false);
    });

    return () => unsubscribe();
  }, [profile, currentDate]);

  const refreshOperations = useCallback(async () => {
    // onSnapshot handles this, but we can keep it for manual triggers or just indicate it's refreshing
    setIsRefreshing(true);
    setTimeout(() => setIsRefreshing(false), 500);
  }, []);

  const [rotationForDate, setRotationForDate] = useState<Rotation | null>(null);

  const handleApplyRotation = useCallback(async (rotationToApply: Rotation) => {
    if (assigning) return;
    const toastId = toast.loading(`Sincronizando rotación automática '${rotationToApply.title}'...`);
    try {
      setAssigning(true);
      const email = profile?.email || 'sistema';
      
      // Optimizamos obteniendo vehículos y conductores una sola vez
      const [vData, dData] = await Promise.all([
        firestoreService.getVehicles(),
        firestoreService.getDrivers()
      ]);

      for (const entry of rotationToApply.entries) {
        if (entry.vehicle_id && entry.table_id) {
          await firestoreService.assignVehicleToTable(entry.vehicle_id, entry.table_id, currentDate, email, vData, dData);
        }
      }

      // Procesa novedades si existen en la rotación
      if (rotationToApply.novedades && rotationToApply.novedades.length > 0) {
        for (const novText of rotationToApply.novedades) {
          if (novText.trim()) {
            await firestoreService.createNovedad({
              fecha: currentDate,
              hora: format(new Date(), 'HH:mm'),
              tipo: 'ROTACION',
              descripcion: `<b>Novedad en Rotación:</b> ${novText}`,
              usuario_id: profile?.id || 'unknown',
              usuario_nombre: email,
              created_at: new Date().toISOString()
            } as any);
          }
        }
      }

      // Marcar como aplicada para evitar duplicidad o ediciones posteriores inconsistentes
      if (rotationToApply.id) {
        await firestoreService.updateRotation(rotationToApply.id, {
          ...rotationToApply,
          status: 'applied'
        });
      }

      toast.success('Rotación aplicada automáticamente con éxito', { id: toastId });
      refreshOperations();
      setRotationForDate(null);
    } catch (error) {
      console.error('Error applying rotation:', error);
      toast.error('Error al aplicar rotación automática', { id: toastId });
    } finally {
      setAssigning(false);
    }
  }, [profile, currentDate, refreshOperations]);

  useEffect(() => {
    let isMounted = true;
    const checkRotation = async () => {
      // Solo si no hay operaciones ya cargadas para el día y no estamos cargando ni asignando
      if (operations.length === 0 && !loading && !isRefreshing && !assigning) {
        const rotation = await firestoreService.getRotationByDate(currentDate);
        if (!isMounted) return;

        if (rotation) {
          // Aplicación AUTOMÁTICA solo si está pendiente y el rodamiento está vacío
          if (rotation.status !== 'applied') {
            handleApplyRotation(rotation);
          }
          setRotationForDate(rotation);
        } else {
          setRotationForDate(null);
        }
      } else if (operations.length > 0) {
        setRotationForDate(null);
      }
    };
    checkRotation();
    return () => { isMounted = false; };
  }, [currentDate, operations.length, loading, isRefreshing, handleApplyRotation, assigning]);
  
  // Multi-selection for replacement
  const [selectedOpsForReplacement, setSelectedOpsForReplacement] = useState<string[]>([]);
  const [showMultiReplacementModal, setShowMultiReplacementModal] = useState(false);
  const [replacementDriverId, setReplacementDriverId] = useState('');
  
  // Multi-selection for status changes
  const [selectedOpsForStatus, setSelectedOpsForStatus] = useState<string[]>([]);
  const [bulkMode, setBulkMode] = useState<'replacement' | 'status' | null>(null);
  const [bulkStatus, setBulkStatus] = useState<'RETRASADO' | 'ADELANTADO'>('RETRASADO');
  const [bulkMinutes, setBulkMinutes] = useState(5);
  const [showMissingModal, setShowMissingModal] = useState(false);
  const [missingSearchTerm, setMissingSearchTerm] = useState('');
  const [missingOriginFilter, setMissingOriginFilter] = useState('');
  const [missingDestinoFilter, setMissingDestinoFilter] = useState('');
  
  // New Modal UI State
  const [activeTab, setActiveTab] = useState('METRO');
  const [vehicleSearch, setVehicleSearch] = useState('');
  const [driverSearch, setDriverSearch] = useState('');
  const [isRelevante, setIsRelevante] = useState(false);
  const [assignments, setAssignments] = useState<Record<string, string>>({});
  const [zoneFilter, setZoneFilter] = useState<string>('');

  const restingDriversOps = useMemo(() => {
    return operations.filter(op => {
      const driver = drivers.find(d => d.id === op.driver_id);
      return driver?.isResting === true;
    });
  }, [operations, drivers]);

  const renderVehicleIdentifier = (vehicle: Vehicle | null | undefined) => {
    if (!vehicle || !vehicle.numero_interno) {
      return (
        <span className="text-rose-500 font-black animate-pulse flex items-center gap-1">
          <AlertCircle className="w-3 h-3" />
          RODAMIENTO LIBRE
        </span>
      );
    }

    const isW = isWildcard(vehicle.numero_interno);
    if (isW) {
      return (
        <div className="flex flex-col items-center">
          <span className="text-amber-500 font-black flex items-center gap-1 text-xs">
            <Repeat className="w-3 h-3" />
            FALTA VEHÍCULO
          </span>
          <span className="text-[8px] text-amber-500/50 uppercase font-bold tracking-tighter">Rodamiento Libre ({vehicle.numero_interno})</span>
        </div>
      );
    }

    return (
      <span className="text-white font-black text-2xl tracking-tighter">
        {vehicle.numero_interno}
      </span>
    );
  };

  const handleFixRestingDrivers = async () => {
    if (restingDriversOps.length === 0) return;
    
    const relevantDrivers = drivers.filter(d => d.tipo === 'RELEVANTE' && !d.isResting);
    if (relevantDrivers.length === 0) {
      toast.error('No hay conductores RELEVANTES disponibles para el reemplazo.');
      return;
    }

    const firstRelevant = relevantDrivers[0];
    const toastId = toast.loading(`Reasignando ${restingDriversOps.length} viajes a ${firstRelevant.nombre}...`);

    try {
      const promises = restingDriversOps.map(op => 
        firestoreService.assignDriverToOperation(op.id, firstRelevant.id!, firstRelevant.nombre, true)
      );
      await Promise.all(promises);
      toast.success('Viajes reasignados correctamente', { id: toastId });
      refreshOperations();
    } catch (error) {
      toast.error('Error al reasignar viajes', { id: toastId });
    }
  };

  const missingSchedules = useMemo(() => {
    const assignedScheduleIds = new Set(operations.map(op => op.schedule_id));
    let filtered = allSchedules
      .filter(s => !assignedScheduleIds.has(s.id))
      .sort((a, b) => compareTimes(a.hora, b.hora));

    if (missingSearchTerm) {
      const term = missingSearchTerm.toLowerCase();
      filtered = filtered.filter(s => {
        const table = tables.find(t => t.id === s.table_id);
        return s.hora.toLowerCase().includes(term) || 
               (table?.numero_tabla || '').toLowerCase().includes(term) ||
               (table?.descripcion || '').toLowerCase().includes(term);
      });
    }

    if (missingOriginFilter) {
      const term = missingOriginFilter.toLowerCase();
      filtered = filtered.filter(s => s.origen.toLowerCase().includes(term));
    }

    if (missingDestinoFilter) {
      const term = missingDestinoFilter.toLowerCase();
      filtered = filtered.filter(s => s.destino.toLowerCase().includes(term));
    }

    return filtered;
  }, [allSchedules, operations, missingSearchTerm, missingOriginFilter, missingDestinoFilter, tables]);

  const filteredVehicles = useMemo(() => {
    let baseVehicles = vehicles;
    
    if (activeTab === 'OTROS') {
      const allCategorized = Object.values(VEHICLE_ORDERS).flat();
      baseVehicles = vehicles.filter(v => !allCategorized.includes(v.numero_interno));
    } else if (activeTab && VEHICLE_ORDERS[activeTab]) {
      const order = VEHICLE_ORDERS[activeTab];
      if (!Array.isArray(order)) return vehicles;

      baseVehicles = vehicles.filter(v => v && v.numero_interno && order.includes(v.numero_interno));
      
      // Sort according to the constant order
      baseVehicles = [...baseVehicles].sort((a, b) => {
        if (!a || !b || !a.numero_interno || !b.numero_interno) return 0;
        const indexA = order.indexOf(a.numero_interno);
        const indexB = order.indexOf(b.numero_interno);
        if (indexA === -1 && indexB === -1) return (a.numero_interno || '').localeCompare(b.numero_interno || '');
        if (indexA === -1) return 1;
        if (indexB === -1) return -1;
        return indexA - indexB;
      });
    }

    return baseVehicles.filter(v => v.numero_interno.includes(vehicleSearch));
  }, [vehicles, vehicleSearch, activeTab]);

  const handleTableChange = useCallback((vehicleId: string, tableId: string) => {
    setAssignments(prev => ({ ...prev, [vehicleId]: tableId }));
  }, []);

  useEffect(() => {
    const loadNotificationConfig = async () => {
      const config = await firestoreService.getNotificationConfig();
      if (config) setNotificationConfig(config);
    };
    loadNotificationConfig();
  }, []);

  useEffect(() => {
    if (showAssignModal) {
      // Clear assignments when modal opens
      setAssignments({});
    }
  }, [showAssignModal]);

  const zones = ['METRO', 'LÍNEAS FIJAS', 'MEDELLÍN NORTE', 'MEDELLÍN SUR', 'RIONEGRO', 'OTROS'];

  useEffect(() => {
    if (!profile) return;
    
    // Fetch master data and initial operations
    const loadData = async () => {
      try {
        const [vData, tData, dData, sData] = await Promise.all([
          firestoreService.getVehicles(),
          firestoreService.getTables(),
          firestoreService.getDrivers(),
          firestoreService.getAllSchedules()
        ]);
        
        // Fetch schedule counts for each table to show in the UI
        const tablesWithCounts = tData.map((table) => {
          const schedules = sData.filter(s => s.table_id === table.id);
          return { ...table, scheduleCount: schedules.length };
        });

        setVehicles(vData.sort((a, b) => (a.numero_interno || '').localeCompare(b.numero_interno || '')));
        setTables(tablesWithCounts.sort((a, b) => (a.numero_tabla || '').localeCompare(b.numero_tabla || '')));
        setDrivers(dData.sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '')));
        setAllSchedules(sData);

        // Initial fetch of operations
        await refreshOperations();
      } catch (error) {
        console.error('Error loading master data:', error);
        setLoading(false);
      }
    };

    loadData();

    // Auto-refresh every 3 minutes to reduce reads while keeping data relatively fresh
    const interval = setInterval(refreshOperations, 3 * 60 * 1000);

    return () => clearInterval(interval);
  }, [profile, currentDate, refreshOperations]);

  const handleAssign = async () => {
    const vehiclesToProcess = Object.entries(assignments);
    
    if (vehiclesToProcess.length === 0) {
      toast.error('No hay cambios pendientes');
      return;
    }

    setAssigning(true);
    try {
      const email = (profile as any)?.email || '';
      const promises = vehiclesToProcess.map(async ([vehicleId, tableId]) => {
        const vId = vehicleId as string;
        const tId = tableId as string;
        const sDate = selectedDate as string;
        
        const vehicle = vehicles.find(v => v.id === vId);

        if (tId === '') {
          // If tableId is empty, it means we want to CLEAR the assignment for this vehicle and date
          const existingOps = await firestoreService.getOperationsByVehicle(vId, sDate);
          if (existingOps.length > 0) {
            const deletePromises = existingOps.map(op => firestoreService.deleteOperation(op.id!));
            await Promise.all(deletePromises);
            
            await firestoreService.createNovedad({
              fecha: format(new Date(), 'yyyy-MM-dd'),
              hora: format(new Date(), 'HH:mm'),
              tipo: 'ASIGNACION',
              descripcion: `Eliminación de rodamiento: Vehículo ${vehicle?.numero_interno}`,
              usuario_id: profile?.id || 'unknown',
              usuario_nombre: profile?.nombre || 'Sistema'
            });
          }
          return;
        }

        const table = tables.find(t => t.id === tId);

        await firestoreService.assignVehicleToTable(vId, tId, sDate, email);
        
        // Notify driver if they have a telegramChatId
        const titularDriver = drivers.find(d => d.vehicle_titular_id === vId && d.active);
        if (titularDriver?.telegramChatId) {
          const schedules = allSchedules.filter(s => s.table_id === tId);
          const sortedSchedules = [...schedules].sort((a, b) => compareTimes(a.hora, b.hora));
          
          let scheduleList = "";
          sortedSchedules.forEach((s) => {
            scheduleList += `• <b>${s.hora}</b>: ${s.origen} → ${s.destino}${s.via ? ` (vía ${s.via})` : ''}\n`;
          });
          
          const message = `🚌 <b>HOLA ${titularDriver.nombre.toUpperCase()}</b>\n\n` +
            `Se te ha asignado un nuevo rodamiento para el día <b>${format(new Date(sDate + 'T12:00:00'), 'dd/MM/yyyy')}</b>:\n\n` +
            `📍 <b>TABLA:</b> ${table?.descripcion} (T-${table?.numero_tabla})\n` +
            `🚍 <b>MÓVIL:</b> ${vehicle?.numero_interno}\n\n` +
            `📋 <b>TU PROGRAMACIÓN:</b>\n${scheduleList}\n` +
            `¡Buen viaje! 🛣️`;
          
          await notificationService.sendTelegramMessage(message, { 
            chat_id: titularDriver.telegramChatId 
          });
        }

        await firestoreService.createNovedad({
          fecha: format(new Date(), 'yyyy-MM-dd'),
          hora: format(new Date(), 'HH:mm'),
          tipo: 'ASIGNACION',
          descripcion: `Asignación de rodamiento: Vehículo ${vehicle?.numero_interno} -> Tabla ${table?.descripcion}`,
          usuario_id: profile?.id || 'unknown',
          usuario_nombre: profile?.nombre || 'Sistema'
        });
      });
      
      await Promise.all(promises);
      
      // Save a snapshot of the newly loaded rodamiento
      const freshOps = await firestoreService.getDailyOperations(selectedDate);
      const cleanedOps = freshOps.map(op => {
        const vehicle = vehicles.find(v => v.id === op.vehicle_id);
        const schedule = allSchedules.find(s => s.id === op.schedule_id);
        const table = tables.find(t => t.id === schedule?.table_id);
        
        return { 
          ...op, 
          vehicle: vehicle ? { id: vehicle.id, numero_interno: vehicle.numero_interno, placa: vehicle.placa } : null,
          table: table ? { id: table.id, numero_tabla: table.numero_tabla, descripcion: table.descripcion } : null,
          schedule: schedule ? { id: schedule.id, hora: schedule.hora, origen: schedule.origen, destino: schedule.destino, via: schedule.via } : null
        };
      });

      await firestoreService.createSnapshot({
        fecha: selectedDate,
        timestamp: new Date().toISOString(),
        usuario_id: profile?.id || 'unknown',
        usuario_nombre: profile?.nombre || 'Sistema',
        operaciones: cleanedOps,
        total_vehiculos: vehiclesToProcess.length,
        total_tablas: Array.from(new Set(vehiclesToProcess.map(([_, tid]) => tid))).length
      });

      toast.success(`${vehiclesToProcess.length} rodamiento(s) actualizado(s)`);
      setCurrentDate(selectedDate);
      setShowAssignModal(false);
      setAssignments({});
    } catch (error: any) {
      console.error('Error assigning tables:', error);
      toast.error(error.message || 'Error al actualizar los rodamientos');
    } finally {
      setAssigning(false);
    }
  };

  const handleApplyReparticion = async (updatedOps: any[]) => {
    try {
      setLoading(true);
      // Solo actualizamos los que cambiaron (horaRecalculada o status CANCELADO)
      const updates = updatedOps.filter(op => op.horaRecalculada || op.status === 'CANCELADO');
      
      for (const op of updates) {
        await firestoreService.updateOperationStatus(
          op.id, 
          op.status, 
          op.observations || '', 
          op.new_time || ''
        );
      }
      
      setShowReparticionModal(false);
      toast.success(`${updates.length} turnos actualizados correctamente`);
      
      // Notify affected drivers
      const affectedDrivers = new Set(updates.map(op => op.driver_id).filter(id => !!id));
      for (const driverId of Array.from(affectedDrivers)) {
        const driver = drivers.find(d => d.id === driverId);
        if (driver?.telegramChatId) {
          // Get all operations for this driver today from the updated list
          const driverOps = updatedOps.filter(op => op.driver_id === driverId);
          const sortedOps = [...driverOps].sort((a, b) => compareTimes(a.new_time || a.schedule?.hora || '', b.new_time || b.schedule?.hora || ''));
          
          let scheduleList = "";
          sortedOps.forEach(op => {
             scheduleList += `• <b>${op.new_time || op.schedule?.hora}</b>: ${op.schedule?.origen} → ${op.schedule?.destino}${op.status === 'CANCELADO' ? ' ❌ (CANCELADO)' : ''}\n`;
          });

          const message = `🔄 <b>HOLA ${driver.nombre.toUpperCase()}</b>\n\n` +
            `Se ha realizado una <b>Repartición de Tiempos</b> y tu programación ha cambiado para hoy:\n\n` +
            `📋 <b>NUEVA PROGRAMACIÓN:</b>\n${scheduleList}\n` +
            `Por favor, verifica los nuevos horarios. ¡Buen viaje! 🛣️`;
          
          await notificationService.sendTelegramMessage(message, { 
            chat_id: driver.telegramChatId 
          });
        }
      }

      // General notification
      if (updates.length > 0) {
        await notificationService.sendTelegramMessage(
          `<b>🔄 REPARTICIÓN DE TIEMPOS APLICADA</b>\n` +
          `Se han recalculado <b>${updates.length}</b> frecuencias para el día de hoy.`
        );
      }
    } catch (error) {
      console.error('Error applying reparticion:', error);
      toast.error('Error al aplicar los cambios de repartición');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveSnapshot = async () => {
    if (operations.length === 0) {
      toast.error('No hay operaciones para guardar');
      return;
    }

    setAssigning(true);
    try {
      // Clean operations to avoid undefined and reduce size
      const cleanedOps = operations.map(op => ({
        id: op.id,
        fecha: op.fecha,
        vehicle_id: op.vehicle_id,
        schedule_id: op.schedule_id,
        driver_id: op.driver_id || null,
        responsable_nombre: op.responsable_nombre || null,
        status: op.status,
        observations: op.observations || null,
        // Include minimal enriched data for history viewing
        vehicle: op.vehicle ? { 
          id: op.vehicle.id, 
          numero_interno: op.vehicle.numero_interno, 
          placa: op.vehicle.placa 
        } : null,
        table: op.table ? { 
          id: op.table.id, 
          numero_tabla: op.table.numero_tabla, 
          descripcion: op.table.descripcion 
        } : null,
        schedule: op.schedule ? { 
          id: op.schedule.id, 
          hora: op.schedule.hora, 
          origen: op.schedule.origen, 
          destino: op.schedule.destino, 
          via: op.schedule.via 
        } : null
      }));

      await firestoreService.createSnapshot({
        fecha: currentDate,
        timestamp: new Date().toISOString(),
        usuario_id: profile?.id || 'unknown',
        usuario_nombre: profile?.nombre || 'Sistema',
        operaciones: cleanedOps,
        total_vehiculos: operations.length,
        total_tablas: Array.from(new Set(operations.map(op => op.table?.id))).filter(Boolean).length
      });

      toast.success('Snapshot del rodamiento guardado correctamente');
    } catch (error: any) {
      console.error('Error saving snapshot:', error);
      let errorMessage = 'Error al guardar el snapshot. Verifique la conexión.';
      
      try {
        const firestoreError = JSON.parse(error.message);
        if (firestoreError.error.includes('permission-denied')) {
          errorMessage = 'No tiene permisos para guardar snapshots. Contacte al administrador.';
        }
      } catch (e) {
        // Not a JSON error, use default
      }
      
      toast.error(errorMessage);
    } finally {
      setAssigning(false);
    }
  };

  const exportToPDF = (snapshot: RodamientoSnapshot) => {
    try {
      const doc = new jsPDF();
      
      // Header
      doc.setFontSize(22);
      doc.setTextColor(15, 23, 42);
      doc.text('Reporte de Rodamiento', 14, 22);
      
      doc.setFontSize(10);
      doc.setTextColor(100);
      
      let formattedDate = snapshot.fecha;
      try {
        formattedDate = format(new Date(snapshot.fecha + 'T00:00:00'), 'EEEE, d MMMM yyyy');
      } catch (e) {}

      let formattedTime = 'N/A';
      try {
        formattedTime = format(new Date(snapshot.timestamp), 'HH:mm:ss');
      } catch (e) {}

      doc.text(`Fecha: ${formattedDate}`, 14, 30);
      doc.text(`Generado por: ${snapshot.usuario_nombre || 'Sistema'}`, 14, 35);
      doc.text(`Hora de captura: ${formattedTime}`, 14, 40);
      
      // Stats
      doc.text(`Total Vehículos: ${snapshot.total_vehiculos || 0}`, 140, 30);
      doc.text(`Total Tablas: ${snapshot.total_tablas || 0}`, 140, 35);
      
      // Table
      const tableData = (snapshot.operaciones || [])
        .sort((a, b) => compareTimes(a.schedule?.hora || '', b.schedule?.hora || ''))
        .map(op => [
          op.vehicle?.numero_interno || 'N/A',
          op.schedule?.hora || 'N/A',
          op.schedule ? `${op.schedule.origen || ''} - ${op.schedule.destino || ''}` : 'N/A',
          op.schedule?.via || '',
          op.responsable_nombre || 'Sin asignar',
          op.status || 'N/A'
        ]);

      (doc as any).autoTable({
        startY: 50,
        head: [['Móvil', 'Hora', 'Ruta', 'Vía', 'Conductor', 'Estado']],
        body: tableData,
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
        styles: { fontSize: 8, cellPadding: 2 },
        alternateRowStyles: { fillColor: [245, 247, 250] },
      });

      const fileNameDate = snapshot.fecha || format(new Date(), 'yyyy-MM-dd');
      doc.save(`rodamiento_${fileNameDate}.pdf`);
      toast.success('PDF generado correctamente');
    } catch (error) {
      console.error('Error generating PDF:', error);
      toast.error('Error al generar el PDF. Verifique los datos del snapshot.');
    }
  };

  const exportAllSnapshotsToExcel = () => {
    try {
      if (historySnapshots.length === 0) {
        toast.error('No hay rodamientos guardados para exportar');
        return;
      }

      const allData: any[] = [];
      
      // Sort snapshots by time
      const sortedSnapshots = [...historySnapshots].sort((a, b) => (a.timestamp || '').localeCompare(b.timestamp || ''));
      
      sortedSnapshots.forEach(snapshot => {
        const timeStr = format(new Date(snapshot.timestamp), 'HH:mm:ss');
        (snapshot.operaciones || [])
          .sort((a, b) => compareTimes(a.schedule?.hora || '', b.schedule?.hora || ''))
          .forEach(op => {
            const isW = isWildcard(op.vehicle?.numero_interno);
            allData.push({
              'Cargado a las': timeStr,
              'Móvil': isW ? 'FALTA VEHÍCULO' : (op.vehicle?.numero_interno || 'N/A'),
              'Hora': op.schedule?.hora || 'N/A',
              'Origen': op.schedule?.origen || '',
              'Destino': op.schedule?.destino || '',
              'Vía': op.schedule?.via || '',
              'Tabla': isW ? `RODAMIENTO LIBRE ${op.table?.descripcion || 'S/T'}` : (op.table?.descripcion || 'S/T'),
              'Conductor': op.responsable_nombre || 'Sin asignar',
              'Estado': op.status || 'N/A',
              'Observaciones': op.observations || ''
            });
          });
      });

      const ws = XLSX.utils.json_to_sheet(allData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Historial Rodamientos");
      
      XLSX.writeFile(wb, `historial_rodamientos_${currentDate}.xlsx`);
      toast.success('Historial completo generado correctamente');
    } catch (error) {
      console.error('Error exporting all snapshots:', error);
      toast.error('Error al generar el Excel del historial');
    }
  };

  const exportAllNovedadesToExcel = () => {
    try {
      if (historyNovedades.length === 0) {
        toast.error('No hay novedades para exportar');
        return;
      }

      const data = historyNovedades.map(n => ({
        'Hora': n.hora,
        'Tipo': n.tipo,
        'Descripción': n.descripcion.replace(/<[^>]*>/g, ''), // Remove HTML tags
        'Usuario': n.usuario_nombre
      }));

      const ws = XLSX.utils.json_to_sheet(data);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Novedades");
      
      XLSX.writeFile(wb, `novedades_${currentDate}.xlsx`);
      toast.success('Excel de novedades generado correctamente');
    } catch (error) {
      console.error('Error exporting novedades:', error);
      toast.error('Error al generar el Excel de novedades');
    }
  };

  const exportToExcel = (snapshot?: RodamientoSnapshot) => {
    try {
      const sourceOps = snapshot ? snapshot.operaciones : operations;
      const tableData = (sourceOps || [])
        .sort((a, b) => compareTimes(a.schedule?.hora || '', b.schedule?.hora || ''))
        .map(op => {
          const isW = isWildcard(op.vehicle?.numero_interno);
          return {
            'Móvil': isW ? 'FALTA VEHÍCULO' : (op.vehicle?.numero_interno || 'N/A'),
            'Hora': op.schedule?.hora || 'N/A',
            'Origen': op.schedule?.origen || '',
            'Destino': op.schedule?.destino || '',
            'Vía': op.schedule?.via || '',
            'Tabla': isW ? `RODAMIENTO LIBRE ${op.table?.descripcion || 'S/T'}` : (op.table?.descripcion || 'S/T'),
            'Conductor': op.responsable_nombre || 'Sin asignar',
            'Estado': op.status || 'N/A',
            'Observaciones': op.observations || ''
          };
        });

      const ws = XLSX.utils.json_to_sheet(tableData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Rodamiento");
      
      const fileNameDate = snapshot?.fecha || currentDate || format(new Date(), 'yyyy-MM-dd');
      XLSX.writeFile(wb, `rodamiento_${fileNameDate}.xlsx`);
      toast.success('Excel generado correctamente');
    } catch (error) {
      console.error('Error generating Excel:', error);
      toast.error('Error al generar el Excel.');
    }
  };

  const handleReplacement = async () => {
    if (!selectedOp || !replacementVehicleId) {
      toast.error('Seleccione un vehículo de reemplazo');
      return;
    }

    if (replacementPassword !== '1234') { // Placeholder password
      toast.error('Contraseña de seguridad incorrecta');
      return;
    }

    setAssigning(true);
    try {
      const replacementVehicle = vehicles.find(v => v.id === replacementVehicleId);
      const originalVehicle = vehicles.find(v => v.id === selectedOp.vehicle_id);
      
      let opsToUpdate: any[] = [];

      if (replacementType === 'single') {
        opsToUpdate = [selectedOp];
      } else if (replacementType === 'double') {
        // Find the return trip
        const returnTrip = operations.find(op => 
          op.vehicle_id === selectedOp.vehicle_id &&
          op.schedule?.origen === selectedOp.schedule?.destino &&
          op.schedule?.destino === selectedOp.schedule?.origen &&
          (op.schedule?.hora || '') > (selectedOp.schedule?.hora || '')
        );
        opsToUpdate = [selectedOp];
        if (returnTrip) opsToUpdate.push(returnTrip);
      } else if (replacementType === 'full') {
        // Find all remaining trips for this vehicle
        opsToUpdate = operations.filter(op => 
          op.vehicle_id === selectedOp.vehicle_id &&
          (op.schedule?.hora || '') >= (selectedOp.schedule?.hora || '')
        );
      }

      const promises = opsToUpdate.map(async (op) => {
        const opRef = doc(db, 'daily_operations', op.id);
        const desc = `<b>REEMPLAZO DE VEHÍCULO (${replacementType.toUpperCase()})</b>\n` +
          `❌ <b>Anterior:</b> ${originalVehicle?.numero_interno} (${originalVehicle?.placa})\n` +
          `✅ <b>Nuevo:</b> ${replacementVehicle?.numero_interno} (${replacementVehicle?.placa})\n` +
          `⏰ <b>Viaje:</b> ${op.schedule?.hora}\n` +
          `📍 <b>Ruta:</b> ${op.schedule?.origen} → ${op.schedule?.destino}\n` +
          `👤 <b>Conductor:</b> ${op.responsable_nombre || 'Sin asignar'}\n` +
          `👤 <b>Usuario:</b> ${profile?.nombre || 'Sistema'}`;
        
        await updateDoc(opRef, {
          vehicle_id: replacementVehicleId,
          status: 'REEMPLAZADO',
          observations: `Reemplazo por vehículo ${replacementVehicle?.numero_interno}. Original: ${originalVehicle?.numero_interno}. Tipo: ${replacementType.toUpperCase()}`
        });

        // Log novelty for each operation
        await firestoreService.createNovedad({
          fecha: format(new Date(), 'yyyy-MM-dd'),
          hora: format(new Date(), 'HH:mm'),
          tipo: 'CAMBIO_ESTADO',
          descripcion: desc,
          usuario_id: profile?.id || 'unknown',
          usuario_nombre: profile?.nombre || 'Sistema',
          operacion_id: op.id
        });

        // Personalized notification to driver
        if (op.driver_id) {
          const driver = drivers.find(d => d.id === op.driver_id);
          if (driver?.telegramChatId) {
            const message = `⚠️ <b>CAMBIO DE VEHÍCULO</b>\n\n` +
              `Hola <b>${driver.nombre.toUpperCase()}</b>, se ha realizado un cambio de vehículo para tu operación de las <b>${op.schedule?.hora}</b>:\n\n` +
              `❌ <b>ANTERIOR:</b> ${originalVehicle?.numero_interno} (${originalVehicle?.placa})\n` +
              `✅ <b>NUEVO:</b> ${replacementVehicle?.numero_interno} (${replacementVehicle?.placa})\n\n` +
              `Por favor, dirígete al nuevo vehículo asignado. ¡Buen viaje! 🛣️`;
            
            await notificationService.sendTelegramMessage(message, { 
              chat_id: driver.telegramChatId 
            });
          }
        }

        // Auto-notify
        await notificationService.notifyNovedad(desc);
      });

      await Promise.all(promises);
      toast.success(`Reemplazo ${replacementType.toUpperCase()} completado con éxito`);
      setShowReplacementModal(false);
      setSelectedOp(null);
      setReplacementVehicleId('');
      setReplacementPassword('');
    } catch (error) {
      console.error('Error in replacement:', error);
      toast.error('Error al procesar el reemplazo');
    } finally {
      setAssigning(false);
    }
  };

  const handleAssignDriver = async (driverId: string, manualRelevante?: boolean) => {
    if (!selectedOp) return;
    
    setAssigning(true);
    try {
      const driver = drivers.find(d => d.id === driverId);
      if (!driver) return;
      
      // Automate isRelevante if not manually specified
      let finalRelevante = manualRelevante !== undefined ? manualRelevante : isRelevante;
      
      // If not manually set, check if driver is titular of the vehicle
      if (manualRelevante === undefined && !isRelevante) {
        if (driver.vehicle_titular_id && driver.vehicle_titular_id !== selectedOp.vehicle_id) {
          finalRelevante = true;
        }
      }
      
      await firestoreService.assignDriverToOperation(selectedOp.id, driverId, driver.nombre, finalRelevante);
      
      const desc = `<b>ASIGNACIÓN DE CONDUCTOR</b>\n` +
        `🚍 <b>Móvil:</b> ${selectedOp.vehicle?.numero_interno} (${selectedOp.vehicle?.placa || 'N/A'})\n` +
        `⏰ <b>Hora:</b> ${selectedOp.schedule?.hora}\n` +
        `📍 <b>Ruta:</b> ${selectedOp.schedule?.origen} → ${selectedOp.schedule?.destino}\n` +
        `👤 <b>Conductor:</b> ${driver?.nombre}\n` +
        `⚠️ <b>Tipo:</b> ${finalRelevante ? 'RELEVANTE' : 'TITULAR'}\n` +
        `👤 <b>Usuario:</b> ${profile?.nombre || 'Sistema'}`;

      // Log novelty
      await firestoreService.createNovedad({
        fecha: format(new Date(), 'yyyy-MM-dd'),
        hora: format(new Date(), 'HH:mm'),
        tipo: 'CONDUCTOR',
        descripcion: desc,
        usuario_id: profile?.id || 'unknown',
        usuario_nombre: profile?.nombre || 'Sistema',
        operacion_id: selectedOp.id
      });

      // Auto-notify
      await notificationService.notifyNovedad(desc);

      // Personalized notification to driver
      if (driver.telegramChatId) {
        // Fetch all operations for this driver on this date to show their full schedule
        const tableId = selectedOp.schedule?.table_id;
        let scheduleList = "";
        
        if (tableId) {
          const tableSchedules = allSchedules.filter(s => s.table_id === tableId);
          const sortedSchedules = [...tableSchedules].sort((a, b) => (a.hora || '').localeCompare(b.hora || ''));
          sortedSchedules.forEach((s) => {
            scheduleList += `• <b>${s.hora}</b>: ${s.origen} → ${s.destino}${s.via ? ` (vía ${s.via})` : ''}\n`;
          });
        } else {
          scheduleList = `• <b>${selectedOp.new_time || selectedOp.schedule?.hora}</b>: ${selectedOp.schedule?.origen} → ${selectedOp.schedule?.destino}${selectedOp.schedule?.via ? ` (vía ${selectedOp.schedule.via})` : ''}\n`;
        }

        const message = `👋 <b>HOLA ${driver.nombre.toUpperCase()}</b>\n\n` +
          `Se te ha asignado una nueva operación para el día <b>${format(new Date(selectedDate + 'T12:00:00'), 'dd/MM/yyyy')}</b>:\n\n` +
          `🚍 <b>MÓVIL:</b> ${selectedOp.vehicle?.numero_interno} (${selectedOp.vehicle?.placa})\n` +
          `${finalRelevante ? '⚠️ <b>TIPO:</b> RELEVANTE\n' : ''}\n` +
          `📋 <b>TU PROGRAMACIÓN COMPLETA:</b>\n${scheduleList}\n` +
          `Por favor, confirma tu disponibilidad en la aplicación. ¡Buen viaje! 🛣️`;
        
        await notificationService.sendTelegramMessage(message, { 
          chat_id: driver.telegramChatId 
        });
      }

      toast.success('Conductor asignado correctamente');
      setShowDriverModal(false);
      setSelectedOp(null);
      setDriverSearch('');
      setIsRelevante(false);
    } catch (error) {
      console.error('Error assigning driver:', error);
      toast.error('Error al asignar conductor');
    } finally {
      setAssigning(false);
    }
  };

  const fetchHistory = async () => {
    try {
      // Fetch Novedades (One-time)
      const qNovedades = query(
        collection(db, 'novedades'),
        where('fecha', '==', currentDate)
      );
      
      const novedadesSnap = await getDocs(qNovedades);
      const dataNovs = novedadesSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Novedad));
      setHistoryNovedades(dataNovs.sort((a, b) => (b.hora || '').localeCompare(a.hora || '')));

      // Fetch Snapshots (One-time)
      const qSnapshots = query(
        collection(db, 'rodamiento_snapshots'),
        where('fecha', '==', currentDate)
      );

      const snapshotsSnap = await getDocs(qSnapshots);
      const dataSnaps = snapshotsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as RodamientoSnapshot));
      setHistorySnapshots(dataSnaps.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || '')));
      
    } catch (error) {
      console.error('Error fetching history:', error);
    }
  };

  useEffect(() => {
    if (showHistoryModal) {
      fetchHistory();
    }
  }, [showHistoryModal, currentDate]);
  const handleUpdateStatus = async () => {
    if (!selectedOp) return;
    setAssigning(true);
    try {
      const email = (profile as any)?.email || '';
      const isCancelledExempt = newStatus === 'CANCELADO' && noAfectaPuntaje;
      await firestoreService.updateOperationStatus(
        selectedOp.id, 
        newStatus, 
        observations, 
        newTime, 
        isCancelledExempt
      );
      
      const desc = `<b>CAMBIO DE ESTADO</b>\n` +
        `🚍 <b>Móvil:</b> ${selectedOp.vehicle?.numero_interno}\n` +
        `📍 <b>Ruta:</b> ${selectedOp.schedule?.origen} → ${selectedOp.schedule?.destino}\n` +
        `📋 <b>Tabla:</b> ${selectedOp.table?.descripcion || 'N/A'}\n` +
        `👤 <b>Conductor:</b> ${selectedOp.responsable_nombre || 'Sin asignar'}\n` +
        `🔄 <b>Estado:</b> ${selectedOp.status} → ${newStatus}\n` +
        `${isCancelledExempt ? `ℹ️ <b>Exento de penalidad:</b> SÍ\n` : ''}` +
        `${newTime ? `⏰ <b>Nueva Hora:</b> ${newTime}\n` : ''}` +
        `${observations ? `📝 <b>Observaciones:</b> ${observations}\n` : ''}` +
        `👤 <b>Usuario:</b> ${profile?.nombre || 'Sistema'}`;

      await firestoreService.createNovedad({
        fecha: format(new Date(), 'yyyy-MM-dd'),
        hora: format(new Date(), 'HH:mm'),
        tipo: 'CAMBIO_ESTADO',
        descripcion: desc,
        usuario_id: profile?.id || 'unknown',
        usuario_nombre: profile?.nombre || 'Sistema',
        operacion_id: selectedOp.id
      });

      // Auto-notify
      await notificationService.notifyNovedad(desc);

      // SCORING INTEGRATION - Real-time scoring for terminal statuses
      if (selectedOp.driver_id && ['OPERATIVO', 'CANCELADO', 'ADELANTADO', 'RETRASADO'].includes(newStatus)) {
        // We fetch the updated op to be sure we have latest data
        const updatedDoc = await getDoc(doc(db, 'daily_operations', selectedOp.id));
        if (updatedDoc.exists()) {
          const updatedOp = { id: updatedDoc.id, ...updatedDoc.data() } as DailyOperation;
          await scoringService.scoreOperation(updatedOp);
        }
      }

      // Personalized notification to driver
      if (selectedOp.driver_id) {
        const driver = drivers.find(d => d.id === selectedOp.driver_id);
        if (driver?.telegramChatId) {
          let personalMsg = `⚠️ <b>ACTUALIZACIÓN DE TU OPERACIÓN</b>\n\n` +
            `Hola <b>${driver.nombre.toUpperCase()}</b>, se ha realizado un cambio en tu operación de las <b>${selectedOp.schedule?.hora}</b>:\n\n` +
            `🚍 <b>MÓVIL:</b> ${selectedOp.vehicle?.numero_interno}\n` +
            `📍 <b>RUTA:</b> ${selectedOp.schedule?.origen} → ${selectedOp.schedule?.destino}\n` +
            `🔄 <b>ESTADO:</b> ${newStatus}\n`;

          if (isCancelledExempt) {
            personalMsg += `ℹ️ <b>EXENTO DE PENALIZACIÓN:</b> SÍ (no afectará tu puntaje) \n`;
          }

          if (newTime) {
            personalMsg += `⏰ <b>NUEVA HORA:</b> ${newTime}\n`;
          }
          
          if (observations) {
            personalMsg += `📝 <b>OBSERVACIONES:</b> ${observations}\n`;
          }

          personalMsg += `\nPor favor, ten en cuenta estos cambios. ¡Buen viaje! 🛣️`;
          
          await notificationService.sendTelegramMessage(personalMsg, { 
            chat_id: driver.telegramChatId 
          });
        }
      }

      toast.success('Estado actualizado correctamente');
      setShowStatusModal(false);
      setSelectedOp(null);
      setObservations('');
      setNewTime('');
      setNoAfectaPuntaje(false);
    } catch (error) {
      console.error('Error updating status:', error);
      toast.error('Error al actualizar el estado');
    } finally {
      setAssigning(false);
    }
  };

  const handleDeleteOperation = (opId: string) => {
    setDeleteOpConfirm(opId);
  };

  const executeDeleteOperation = async (opId: string) => {
    try {
      const opToDelete = operations.find(op => op.id === opId);
      const desc = `Eliminación de rodamiento: Vehículo ${opToDelete?.vehicle?.numero_interno}`;
      
      await firestoreService.deleteOperation(opId);
      
      await firestoreService.createNovedad({
        fecha: format(new Date(), 'yyyy-MM-dd'),
        hora: format(new Date(), 'HH:mm'),
        tipo: 'ELIMINACION',
        descripcion: desc,
        usuario_id: profile?.id || 'unknown',
        usuario_nombre: profile?.nombre || 'Sistema',
        operacion_id: opId
      });

      // Auto-notify
      await notificationService.notifyNovedad(desc);

      toast.success('Rodamiento eliminado');
      setShowStatusModal(false);
    } catch (error) {
      console.error('Error deleting operation:', error);
      toast.error('Error al eliminar');
    }
  };

  const executeClearDay = async () => {
    setLoading(true);
    try {
      // 1. Fetch all operations for this day to ensure we delete everything
      const ops = await firestoreService.getDailyOperations(currentDate);
      const opPromises = ops.map(op => firestoreService.deleteOperation(op.id));
      
      // 2. Fetch all novedades for this day
      const novs = await firestoreService.getNovedades(currentDate);
      const novPromises = novs.map(nov => firestoreService.deleteNovedad(nov.id));

      // 3. Fetch all snapshots for this day
      const snaps = await firestoreService.getSnapshots(currentDate);
      const snapPromises = snaps.map(snap => firestoreService.deleteSnapshot(snap.id));
      
      await Promise.all([...opPromises, ...novPromises, ...snapPromises]);
      
      toast.success('Rodamiento, novedades e historial del día eliminados correctamente');
      setShowClearConfirm(false);
      refreshOperations();
    } catch (error) {
      console.error('Error clearing day:', error);
      toast.error('Error al eliminar el rodamiento');
    } finally {
      setLoading(false);
    }
  };

  const handleSyncNimbus = async () => {
    if (operations.length === 0) {
      toast.error('No hay operaciones para sincronizar');
      return;
    }

    setSyncingNimbus(true);
    try {
      const results = await nimbusService.syncOperations(currentDate, operations);
      if (results.failed === 0) {
        toast.success(`Sincronización exitosa: ${results.success} unidades actualizadas en Nimbus`);
      } else {
        toast.warning(`Sincronización parcial: ${results.success} exitosas, ${results.failed} fallidas`);
        results.details.forEach(detail => console.error(detail));
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Error al sincronizar con Nimbus');
    } finally {
      setSyncingNimbus(false);
    }
  };

  const getBadgeStyle = (text: any) => {
    const t = (text as string)?.toUpperCase() || '';
    if (t.includes('CEJA')) return 'bg-emerald-600 text-white border-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.3)]';
    if (t.includes('MEDELLIN') || t.includes('NORTE') || t.includes('SUR')) return 'bg-blue-600 text-white border-blue-400 shadow-[0_0_10px_rgba(37,99,235,0.3)]';
    if (t.includes('RIONEGRO')) return 'bg-violet-600 text-white border-violet-400 shadow-[0_0_10px_rgba(139,92,246,0.3)]';
    if (t.includes('UNION')) return 'bg-rose-600 text-white border-rose-400 shadow-[0_0_10px_rgba(225,29,72,0.3)]';
    if (t.includes('ABEJORRAL')) return 'bg-amber-500 text-white border-amber-300 shadow-[0_0_10px_rgba(245,158,11,0.3)]';
    return 'bg-slate-700 text-slate-200 border-slate-500';
  };

  const getTableBadgeStyle = (text: any) => {
    const t = (text as string)?.toUpperCase() || '';
    if (t.includes('MEDIO')) return 'bg-indigo-600 text-white shadow-[0_0_8px_rgba(79,70,229,0.4)]';
    if (t.includes('TABLA 17')) return 'bg-orange-600 text-white shadow-[0_0_8px_rgba(234,88,12,0.4)]';
    if (t.includes('TABLA 23')) return 'bg-yellow-500 text-black font-black shadow-[0_0_8px_rgba(234,179,8,0.4)]';
    if (t.includes('TABLA 3')) return 'bg-cyan-600 text-white shadow-[0_0_8px_rgba(8,145,178,0.4)]';
    return 'bg-slate-600 text-white';
  };

  const getStatusIcon = (status: string) => {
    switch (status?.toUpperCase()) {
      case 'OPERATIVO': return <CheckCircle2 className="w-4 h-4" />;
      case 'RETRASADO':
      case 'ATRASADO':
        return <Clock className="w-4 h-4" />;
      case 'ADELANTADO': return <Zap className="w-4 h-4" />;
      case 'CANCELADO': return <AlertTriangle className="w-4 h-4" />;
      case 'TALLER': return <Wrench className="w-4 h-4" />;
      case 'DEMORADO': return <Clock className="w-4 h-4 text-orange-400" />;
      case 'ADICIONAL': return <Plus className="w-4 h-4 text-purple-400" />;
      default: return <Zap className="w-4 h-4" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status?.toUpperCase()) {
      case 'OPERATIVO': return 'text-white bg-emerald-600 border-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.4)]';
      case 'RETRASADO': 
      case 'ATRASADO':
        return 'text-white bg-amber-500 border-amber-300 shadow-[0_0_10px_rgba(245,158,11,0.4)]';
      case 'ADELANTADO': return 'text-white bg-sky-500 border-sky-300 shadow-[0_0_10px_rgba(14,165,233,0.4)]';
      case 'CANCELADO': return 'text-white bg-rose-600 border-rose-400 shadow-[0_0_10px_rgba(225,29,72,0.4)]';
      case 'TALLER': return 'text-white bg-slate-600 border-slate-400 shadow-[0_0_10px_rgba(71,85,105,0.4)]';
      case 'DEMORADO': return 'text-white bg-orange-500 border-orange-300 shadow-[0_0_10px_rgba(249,115,22,0.4)]';
      case 'ADICIONAL': return 'text-white bg-purple-600 border-purple-400 shadow-[0_0_10px_rgba(168,85,247,0.4)]';
      default: return 'text-slate-400 bg-slate-400/10 border-slate-400/20';
    }
  };

  const filteredOps = operations.filter(op => {
    const search = searchTerm.toLowerCase().trim();
    const isOpWildcard = isWildcard(op.vehicle?.numero_interno);
    const matchesSearch = !search || (
      (search.includes('libre') && (isOpWildcard || !op.vehicle_id)) ||
      op.vehicle?.numero_interno?.toLowerCase().includes(search) ||
      op.schedule?.origen?.toLowerCase().includes(search) ||
      op.schedule?.destino?.toLowerCase().includes(search) ||
      op.table?.descripcion?.toLowerCase().includes(search) ||
      (op.responsable_nombre || '').toLowerCase().includes(search)
    );

    const matchesColumnFilters = 
      (!columnFilters.movil || (
        (columnFilters.movil.toLowerCase().trim().includes('libre') && (isOpWildcard || !op.vehicle_id)) ||
        op.vehicle?.numero_interno?.toLowerCase().includes(columnFilters.movil.toLowerCase().trim())
      )) &&
      (!columnFilters.hora || (op.new_time || op.schedule?.hora || '').toLowerCase().includes(columnFilters.hora.toLowerCase().trim())) &&
      (!columnFilters.origen || op.schedule?.origen?.toLowerCase().includes(columnFilters.origen.toLowerCase().trim())) &&
      (!columnFilters.destino || op.schedule?.destino?.toLowerCase().includes(columnFilters.destino.toLowerCase().trim())) &&
      (!columnFilters.via || op.schedule?.via?.toLowerCase().includes(columnFilters.via.toLowerCase().trim())) &&
      (!columnFilters.tabla || (op.table?.descripcion || '').toLowerCase().includes(columnFilters.tabla.toLowerCase().trim())) &&
      (!columnFilters.conductor || (op.responsable_nombre || '').toLowerCase().includes(columnFilters.conductor.toLowerCase().trim())) &&
      (!columnFilters.estado || (op.status || '').toLowerCase() === columnFilters.estado.toLowerCase());

    const matchesZone = !zoneFilter || (
      (op.table?.zona || '').toUpperCase().includes(zoneFilter.toUpperCase()) || 
      (zoneFilter === 'NORTE' && (op.table?.zona || '').toUpperCase().includes('NORTE')) ||
      (zoneFilter === 'SUR' && (op.table?.zona || '').toUpperCase().includes('SUR'))
    );

    const matchesCanceled = showCanceled || op.status !== 'CANCELADO';
    return matchesSearch && matchesColumnFilters && matchesCanceled && matchesZone;
  });

  // FilterInput has been moved to separate file

  const sortedOps = useMemo(() => {
    if (!sortConfig.key || !sortConfig.direction) return filteredOps;

    return [...filteredOps].sort((a, b) => {
      let valA: any = '';
      let valB: any = '';

      if (sortConfig.key === 'movil') {
        valA = a.vehicle?.numero_interno || '';
        valB = b.vehicle?.numero_interno || '';
        const numA = parseInt(valA);
        const numB = parseInt(valB);
        if (!isNaN(numA) && !isNaN(numB)) {
          return sortConfig.direction === 'asc' ? numA - numB : numB - numA;
        }
      } else if (sortConfig.key === 'hora') {
        valA = a.new_time || a.schedule?.hora || '';
        valB = b.new_time || b.schedule?.hora || '';
        return sortConfig.direction === 'asc' ? compareTimes(valA, valB) : compareTimes(valB, valA);
      }

      if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
      if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });
  }, [filteredOps, sortConfig]);

  const cancelBulkMode = () => {
    setBulkMode(null);
    setSelectedOpsForReplacement([]);
    setSelectedOpsForStatus([]);
  };

  const handleBulkStatusChange = async () => {
    if (selectedOpsForStatus.length === 0) {
      toast.error('Selecciona al menos un turno');
      return;
    }

    const toastId = toast.loading(`Aplicando ${bulkStatus} de ${bulkMinutes} min a ${selectedOpsForStatus.length} turnos...`);

    try {
      const promises = selectedOpsForStatus.map(async (opId) => {
        const op = operations.find(o => o.id === opId);
        if (!op) return;

        const horaBase = op.new_time || op.schedule?.hora || '00:00';
        const [h, m] = horaBase.split(':').map(Number);
        const totalMins = h * 60 + m + (bulkStatus === 'RETRASADO' ? bulkMinutes : -bulkMinutes);
        const newH = Math.floor(((totalMins % 1440) + 1440) % 1440 / 60);
        const newM = ((totalMins % 1440) + 1440) % 1440 % 60;
        const adjustedTime = `${String(newH).padStart(2,'0')}:${String(newM).padStart(2,'0')}`;

        await firestoreService.updateOperationStatus(
          opId,
          bulkStatus,
          `Cambio masivo: ${bulkStatus} ${bulkMinutes} min`,
          adjustedTime
        );

        const desc = `<b>CAMBIO MASIVO (${bulkStatus})</b>\n` +
          `🚍 <b>Móvil:</b> ${op.vehicle?.numero_interno}\n` +
          `📍 <b>Ruta:</b> ${op.schedule?.origen} → ${op.schedule?.destino}\n` +
          `🔄 <b>Estado:</b> ${op.status} → ${bulkStatus}\n` +
          `⏰ <b>Nueva Hora:</b> ${adjustedTime}\n` +
          `📝 <b>Motivo:</b> Ajuste masivo de ${bulkMinutes} min\n` +
          `👤 <b>Usuario:</b> ${profile?.nombre || 'Sistema'}`;

        await firestoreService.createNovedad({
          fecha: format(new Date(), 'yyyy-MM-dd'),
          hora: format(new Date(), 'HH:mm'),
          tipo: 'CAMBIO_ESTADO',
          descripcion: desc,
          usuario_id: profile?.id || 'unknown',
          usuario_nombre: profile?.nombre || 'Sistema',
          operacion_id: opId
        });

        // Notify general group
        await notificationService.notifyNovedad(desc);

        // Notify driver if possible
        if (op.driver_id) {
          const driver = drivers.find(d => d.id === op.driver_id);
          if (driver?.telegramChatId) {
            const personalMsg = `⚠️ <b>ACTUALIZACIÓN MASIVA</b>\n\n` +
              `Hola <b>${driver.nombre.toUpperCase()}</b>, se ha aplicado un ${bulkStatus.toLowerCase()} de <b>${bulkMinutes} min</b> a tu operación de las <b>${op.schedule?.hora}</b>:\n\n` +
              `🚍 <b>MÓVIL:</b> ${op.vehicle?.numero_interno}\n` +
              `📍 <b>RUTA:</b> ${op.schedule?.origen} → ${op.schedule?.destino}\n` +
              `⏰ <b>NUEVA HORA:</b> ${adjustedTime}\n\n` +
              `Por favor, ajusta tu salida. ¡Buen viaje! 🛣️`;
            
            await notificationService.sendTelegramMessage(personalMsg, { chat_id: driver.telegramChatId });
          }
        }
      });

      await Promise.all(promises);
      toast.success(`${selectedOpsForStatus.length} turnos actualizados`, { id: toastId });
      cancelBulkMode();
      refreshOperations();
    } catch (error) {
      toast.error('Error al aplicar cambio masivo', { id: toastId });
    }
  };

  const handleMultiReplacement = async () => {
    if (selectedOpsForReplacement.length === 0 || !replacementVehicleId) {
      toast.error('Seleccione operaciones y un vehículo de reemplazo');
      return;
    }

    setAssigning(true);
    try {
      const replacementVehicle = vehicles.find(v => v.id === replacementVehicleId);
      
      const promises = selectedOpsForReplacement.map(async (opId) => {
        const op = operations.find(o => o.id === opId);
        if (!op) return;

        const originalVehicle = vehicles.find(v => v.id === op.vehicle_id);
        
        const desc = `<b>REEMPLAZO MULTIPLE</b>\n` +
          `❌ <b>Anterior:</b> ${originalVehicle?.numero_interno}\n` +
          `✅ <b>Nuevo:</b> ${replacementVehicle?.numero_interno}\n` +
          `⏰ <b>Hora:</b> ${op.schedule?.hora}\n` +
          `👤 <b>Conductor:</b> ${op.responsable_nombre || 'Sin asignar'}\n` +
          `👤 <b>Usuario:</b> ${profile?.nombre || 'Sistema'}`;
        
        await updateDoc(doc(db, 'daily_operations', opId), {
          vehicle_id: replacementVehicleId,
          status: 'REEMPLAZADO',
          observations: `Reemplazo múltiple por vehículo ${replacementVehicle?.numero_interno}.`
        });

        if (replacementDriverId) {
          const driver = drivers.find(d => d.id === replacementDriverId);
          if (driver) {
            await firestoreService.assignDriverToOperation(opId, replacementDriverId, driver.nombre, true);
          }
        }

        await firestoreService.createNovedad({
          fecha: format(new Date(), 'yyyy-MM-dd'),
          hora: format(new Date(), 'HH:mm'),
          tipo: 'CAMBIO_ESTADO',
          descripcion: desc,
          usuario_id: profile?.id || 'unknown',
          usuario_nombre: profile?.nombre || 'Sistema',
          operacion_id: opId
        });

        // Notify general group
        await notificationService.notifyNovedad(desc);

        // Notify driver if possible
        if (op.driver_id) {
          const driver = drivers.find(d => d.id === op.driver_id);
          if (driver?.telegramChatId) {
            const personalMsg = `🔄 <b>REEMPLAZO DE VEHÍCULO</b>\n\n` +
              `Hola <b>${driver.nombre.toUpperCase()}</b>, se ha realizado un reemplazo en tu operación de las <b>${op.schedule?.hora}</b>:\n\n` +
              `❌ <b>ANTERIOR:</b> ${originalVehicle?.numero_interno}\n` +
              `✅ <b>NUEVO:</b> ${replacementVehicle?.numero_interno}\n` +
              `📍 <b>RUTA:</b> ${op.schedule?.origen} → ${op.schedule?.destino}\n\n` +
              `Por favor, dirígete al nuevo vehículo. ¡Buen viaje! 🛣️`;
            
            await notificationService.sendTelegramMessage(personalMsg, { chat_id: driver.telegramChatId });
          }
        }
      });

      await Promise.all(promises);
      toast.success(`Reemplazo completado para ${selectedOpsForReplacement.length} viajes`);
      setShowMultiReplacementModal(false);
      cancelBulkMode();
      refreshOperations();
    } catch (error) {
      console.error('Error in multi replacement:', error);
      toast.error('Error al procesar el reemplazo múltiple');
    } finally {
      setAssigning(false);
    }
  };

  const isCatalogLoading = vehicles.length === 0 || tables.length === 0 || allSchedules.length === 0;

  if (loading || isCatalogLoading) {
    return (
      <div className="flex flex-col items-center justify-center p-20 gap-4 min-h-[400px]">
        <div className="w-12 h-12 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin"></div>
        <p className="text-slate-500 font-black animate-pulse tracking-widest uppercase text-[10px]">Sincronizando Tablero Principal...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-in fade-in duration-500 pb-20">
      {/* Zone Filter Tabs */}
      <div className="flex flex-wrap gap-2 mb-2 bg-slate-900/30 p-2 rounded-2xl border border-slate-800 items-center justify-between">
        <div className="flex flex-wrap gap-2">
          {['', 'NORTE', 'SUR', 'RIONEGRO', 'METRO', 'LÍNEAS FIJAS'].map((zone) => (
            <button
              key={zone}
              onClick={() => setZoneFilter(zone)}
              className={cn(
                "px-4 py-2 rounded-xl text-xs font-black transition-all uppercase tracking-tighter border",
                zoneFilter === zone 
                  ? "bg-blue-600 border-blue-500 text-white shadow-lg shadow-blue-600/20" 
                  : "bg-slate-900 border-slate-700 text-slate-500 hover:bg-slate-800 hover:text-slate-300"
              )}
            >
              {zone || 'TODOS'}
            </button>
          ))}
        </div>
        <button 
          onClick={clearFilters}
          className="text-[10px] font-black text-slate-500 hover:text-white uppercase tracking-widest px-3 py-2 flex items-center gap-1 transition-colors"
        >
          <X className="w-3 h-3" /> Limpiar Filtros
        </button>
      </div>

      {rotationForDate && operations.length === 0 && !isRefreshing && (
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-blue-600/20 border border-blue-500 p-4 rounded-2xl flex flex-col md:flex-row items-center justify-between gap-4 shadow-xl shadow-blue-900/10"
        >
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-blue-600 flex items-center justify-center text-white shadow-lg">
              <Repeat className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-white font-bold">Rotación Programada Detectada</h3>
              <p className="text-blue-300 text-sm">Hay una rotación guardada para el día {format(new Date(currentDate + 'T12:00:00'), 'dd/MM/yyyy')}: <b>{rotationForDate.title}</b></p>
            </div>
          </div>
          <button 
            onClick={() => handleApplyRotation(rotationForDate)}
            className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-xl font-black uppercase text-xs tracking-widest transition-all shadow-lg shadow-blue-900/20 active:scale-95 flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4" />
            Cargar Rodamiento Ahora
          </button>
        </motion.div>
      )}

      {/* Toolbar */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {restingDriversOps.length > 0 && (
            <button
              onClick={handleFixRestingDrivers}
              className="bg-rose-600 hover:bg-rose-500 text-white px-4 py-2 rounded-lg flex items-center gap-2 text-sm font-black transition-all active:scale-95 shadow-lg shadow-rose-900/20 mr-2"
              title="Reasignar viajes de conductores en descanso"
            >
              <UserMinus className="w-4 h-4" />
              Fix Resting ({restingDriversOps.length})
            </button>
          )}

          <button 
            onClick={() => setShowAssignModal(true)}
            className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg flex items-center gap-2 text-sm font-black transition-all active:scale-95 shadow-lg shadow-blue-900/20"
          >
            <Plus className="w-4 h-4" />
            Asignar Tabla
          </button>

          <button 
            onClick={() => setShowTableActionsModal(true)}
            className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-4 py-2 rounded-lg flex items-center gap-2 text-sm font-black transition-all border border-slate-700 shadow-lg"
          >
            <Settings2 className="w-4 h-4 text-blue-400" />
            Más Opciones
          </button>
          
          <a 
            href="/?monitor=true&advisor=true" 
            target="_blank" 
            rel="noopener noreferrer"
            className="bg-amber-600/20 hover:bg-amber-600 text-amber-500 hover:text-white px-4 py-2 rounded-lg flex items-center gap-2 text-sm font-black transition-all border border-amber-600/30 shadow-lg shadow-amber-900/10"
            title="Abrir pantalla de TV con controles de asesora"
          >
            <Monitor className="w-4 h-4" />
            TV Control
          </a>
          
          <div className="flex items-center gap-3 bg-slate-900/50 p-1.5 rounded-xl border border-slate-700 shadow-inner">
            <div className="flex flex-col items-end px-2 border-r border-slate-700">
              <span className="text-[7px] font-black text-slate-500 uppercase tracking-widest leading-none">Sincronizado</span>
              <span className="text-[10px] font-bold text-blue-400 leading-tight">{format(lastUpdated, 'HH:mm:ss')}</span>
            </div>
            <button
              onClick={refreshOperations}
              disabled={isRefreshing}
              className="p-2 bg-blue-600/20 hover:bg-blue-600 text-blue-400 hover:text-white rounded-lg transition-all disabled:opacity-50"
              title="Actualizar datos"
            >
              <RefreshCw className={cn("w-4 h-4", isRefreshing && "animate-spin")} />
            </button>
          </div>

          <div className="flex items-center gap-3 bg-slate-800 p-1.5 rounded-xl border-2 border-slate-700 ml-2 shadow-inner group focus-within:border-blue-500/50 transition-all">
            <CalendarIcon className="w-5 h-5 text-blue-400 ml-2 group-hover:scale-110 transition-transform" />
            <input 
              type="date"
              className="bg-transparent border-none text-white text-sm font-black outline-none p-1 cursor-pointer [color-scheme:dark]"
              value={currentDate}
              onChange={(e) => setCurrentDate(e.target.value)}
            />
          </div>
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <div className="relative flex-1 md:w-64 group">
            <Search className={cn("absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 transition-colors", searchTerm ? "text-blue-400" : "text-slate-500")} />
            <input
              type="text"
              placeholder="Buscar vehículo o ruta..."
              className="w-full pl-10 pr-10 py-2 bg-[#2d3748] border border-slate-600 rounded-lg text-white text-sm focus:ring-2 focus:ring-blue-500/50 focus:bg-slate-700 outline-none transition-all"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            {searchTerm && (
              <button 
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-white hover:bg-slate-600 rounded-full transition-all"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button 
            onClick={() => setShowTableActionsModal(true)}
            className="p-2 bg-slate-800 text-blue-400 rounded-lg border border-slate-700 hover:bg-slate-700 hover:text-white transition-all flex items-center gap-2 text-sm font-bold shadow-lg"
            title="Más acciones de tabla"
          >
            <Settings2 className="w-5 h-5" />
            <span className="hidden sm:inline">PDF/Excel</span>
          </button>
        </div>
      </div>

      {/* Table Actions Modal */}
      {showTableActionsModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-md p-4">
          <div className="bg-[#0f172a] border border-slate-800 w-full max-w-2xl rounded-[2.5rem] shadow-2xl overflow-hidden animate-in zoom-in duration-300">
            <div className="p-6 border-b border-slate-800 bg-slate-900/50 flex justify-between items-center">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-blue-500/20 border border-blue-500/30 flex items-center justify-center">
                  <Settings2 className="w-6 h-6 text-blue-400" />
                </div>
                <div>
                  <h3 className="text-xl font-black text-white tracking-tighter uppercase">Acciones de Tabla</h3>
                  <p className="text-slate-500 text-[10px] font-bold uppercase tracking-widest mt-0.5">Gestión avanzada del rodamiento</p>
                </div>
              </div>
              <button onClick={() => setShowTableActionsModal(false)} className="w-10 h-10 rounded-xl bg-slate-800 flex items-center justify-center text-slate-400 hover:text-white transition-all">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-8 space-y-8 overflow-y-auto max-h-[70vh] custom-scrollbar">
              {/* Primary Actions Group */}
              <div>
                <h4 className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] mb-4 flex items-center gap-2">
                  <Zap className="w-3 h-3 text-emerald-400" />
                  Acciones Operativas
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <button 
                    onClick={() => { setShowQuickActionModal(true); setShowTableActionsModal(false); }}
                    className="flex flex-col items-center gap-3 p-6 rounded-3xl bg-emerald-600/5 border-2 border-emerald-500/20 hover:border-emerald-500 hover:bg-emerald-600/10 transition-all group"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 flex items-center justify-center text-emerald-500 group-hover:scale-110 transition-all">
                      <Zap className="w-6 h-6" />
                    </div>
                    <span className="text-[10px] font-black text-emerald-500 uppercase tracking-widest text-center">Acción Rápida</span>
                  </button>

                  <button
                    onClick={() => {
                      setBulkMode('status');
                      setSelectedOpsForStatus([]);
                      setShowTableActionsModal(false);
                      toast.info('Selecciona los turnos que quieres modificar');
                    }}
                    className="flex flex-col items-center gap-3 p-6 rounded-3xl bg-amber-600/5 border-2 border-amber-500/20 hover:border-amber-500 hover:bg-amber-600/10 transition-all group"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-amber-500/10 flex items-center justify-center text-amber-500 group-hover:scale-110 transition-all">
                      <Settings2 className="w-6 h-6" />
                    </div>
                    <span className="text-[10px] font-black text-amber-500 uppercase tracking-widest text-center">Cambio Masivo</span>
                  </button>

                  <button
                    onClick={() => {
                      setBulkMode('replacement');
                      setSelectedOpsForReplacement([]);
                      setShowTableActionsModal(false);
                      toast.info('Selecciona los turnos para reasignar conductor');
                    }}
                    className="flex flex-col items-center gap-3 p-6 rounded-3xl bg-blue-600/5 border-2 border-blue-500/20 hover:border-blue-500 hover:bg-blue-600/10 transition-all group"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-blue-500/10 flex items-center justify-center text-blue-500 group-hover:scale-110 transition-all">
                      <UserPlus className="w-6 h-6" />
                    </div>
                    <span className="text-[10px] font-black text-blue-500 uppercase tracking-widest text-center">Reemplazo Múltiple</span>
                  </button>

                  <button
                    onClick={async () => {
                      const config = await firestoreService.getNotificationConfig();
                      if (!config?.telegramBotToken) {
                        toast.error("Debe configurar el Token del Bot en Ajustes primero.");
                        return;
                      }
                      
                      const driversToNotify = Array.from(new Set(operations.map(op => op.driver_id).filter(id => !!id)));
                      if (driversToNotify.length === 0) {
                        toast.error("No hay conductores asignados para notificar.");
                        return;
                      }

                      setShowTableActionsModal(false);
                      const toastId = toast.loading(`Enviando notificaciones a ${driversToNotify.length} conductores...`);
                      let successCount = 0;
                      
                      for (const driverId of driversToNotify) {
                        const driver = drivers.find(d => d.id === driverId);
                        if (driver?.telegramChatId) {
                          const driverOps = operations.filter(op => op.driver_id === driverId);
                          const sortedOps = [...driverOps].sort((a, b) => compareTimes(a.new_time || a.schedule?.hora || '', b.new_time || b.schedule?.hora || ''));
                          
                          let scheduleList = "";
                          sortedOps.forEach(op => {
                             scheduleList += `• <b>${op.new_time || op.schedule?.hora}</b>: ${op.schedule?.origen} → ${op.schedule?.destino}${op.status === 'CANCELADO' ? ' ❌ (CANCELADO)' : ''}\n`;
                          });

                          const message = `📋 <b>HOLA ${driver.nombre.toUpperCase()}</b>\n\n` +
                            `Esta es tu programación completa para el día <b>${format(new Date(currentDate + 'T12:00:00'), 'dd/MM/yyyy')}</b>:\n\n` +
                            `📋 <b>VIAJES ASIGNADOS:</b>\n${scheduleList}\n` +
                            `¡Buen viaje! 🛣️`;
                          
                          const ok = await notificationService.sendTelegramMessage(message, { 
                            chat_id: driver.telegramChatId 
                          });
                          if (ok) successCount++;
                        }
                      }
                      
                      if (successCount > 0) {
                        toast.success(`Se enviaron ${successCount} notificaciones correctamente.`, { id: toastId });
                      } else {
                        toast.error("No se pudo enviar ninguna notificación. Verifique los IDs de Telegram.", { id: toastId });
                      }
                    }}
                    className="flex flex-col items-center gap-3 p-6 rounded-3xl bg-emerald-600/5 border-2 border-emerald-500/20 hover:border-emerald-500 hover:bg-emerald-600/10 transition-all group"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 flex items-center justify-center text-emerald-500 group-hover:scale-110 transition-all">
                      <Send className="w-6 h-6" />
                    </div>
                    <span className="text-[10px] font-black text-emerald-500 uppercase tracking-widest text-center">Notificar Todo</span>
                  </button>
                </div>
              </div>

              {/* Utility Actions Group */}
              <div>
                <h4 className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] mb-4 flex items-center gap-2">
                  <Settings2 className="w-3 h-3 text-blue-400" />
                  Herramientas y Reportes
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <button 
                    onClick={() => { clearFilters(); setShowTableActionsModal(false); }}
                    className="flex flex-col items-center gap-3 p-6 rounded-3xl bg-slate-900/50 border-2 border-slate-800 hover:border-slate-600 hover:bg-slate-800 transition-all group"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-slate-800 flex items-center justify-center text-slate-400 group-hover:text-white transition-all">
                      <X className="w-6 h-6" />
                    </div>
                    <span className="text-[10px] font-black text-slate-400 group-hover:text-white uppercase tracking-widest text-center">Limpiar Filtros</span>
                  </button>

                  <button 
                    onClick={() => { setShowClearConfirm(true); setShowTableActionsModal(false); }}
                    className="flex flex-col items-center gap-3 p-6 rounded-3xl bg-rose-600/5 border-2 border-rose-500/20 hover:border-rose-500 hover:bg-rose-600/10 transition-all group"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-rose-500/10 flex items-center justify-center text-rose-500 transition-all">
                      <Trash2 className="w-6 h-6" />
                    </div>
                    <span className="text-[10px] font-black text-rose-500 uppercase tracking-widest text-center">Borrar Día</span>
                  </button>

                  <button 
                    onClick={() => { handleSyncNimbus(); setShowTableActionsModal(false); }}
                    disabled={syncingNimbus}
                    className="flex flex-col items-center gap-3 p-6 rounded-3xl bg-amber-600/5 border-2 border-amber-500/20 hover:border-amber-500 hover:bg-amber-600/10 transition-all group disabled:opacity-50"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-amber-500/10 flex items-center justify-center text-amber-500 transition-all">
                      {syncingNimbus ? <RefreshCw className="w-6 h-6 animate-spin" /> : <Zap className="w-6 h-6" />}
                    </div>
                    <span className="text-[10px] font-black text-amber-500 uppercase tracking-widest text-center">Sync Nimbus</span>
                  </button>

                  <button 
                    onClick={() => { setShowMissingModal(true); setShowTableActionsModal(false); }}
                    className="flex flex-col items-center gap-3 p-6 rounded-3xl bg-rose-600/5 border-2 border-rose-500/20 hover:border-rose-500 hover:bg-rose-600/10 transition-all group relative"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-rose-500/10 flex items-center justify-center text-rose-500 transition-all">
                      <Clock className="w-6 h-6" />
                    </div>
                    <span className="text-[10px] font-black text-rose-500 uppercase tracking-widest text-center">Faltantes</span>
                    {missingSchedules.length > 0 && (
                      <span className="absolute top-4 right-4 bg-rose-500 text-white text-[10px] px-2 py-0.5 rounded-full font-black animate-pulse">
                        {missingSchedules.length}
                      </span>
                    )}
                  </button>

                  <button 
                    onClick={() => { setShowHistoryModal(true); setShowTableActionsModal(false); }}
                    className="flex flex-col items-center gap-3 p-6 rounded-3xl bg-slate-900/50 border-2 border-slate-800 hover:border-slate-600 hover:bg-slate-800 transition-all group"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-slate-800 flex items-center justify-center text-slate-400 group-hover:text-white transition-all">
                      <History className="w-6 h-6" />
                    </div>
                    <span className="text-[10px] font-black text-slate-400 group-hover:text-white uppercase tracking-widest text-center">Historial</span>
                  </button>

                  <button 
                    onClick={() => { handleSaveSnapshot(); setShowTableActionsModal(false); }}
                    disabled={assigning || operations.length === 0}
                    className="flex flex-col items-center gap-3 p-6 rounded-3xl bg-emerald-600/5 border-2 border-emerald-500/20 hover:border-emerald-500 hover:bg-emerald-600/10 transition-all group disabled:opacity-50"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 flex items-center justify-center text-emerald-500 transition-all">
                      <Save className="w-6 h-6" />
                    </div>
                    <span className="text-[10px] font-black text-emerald-500 uppercase tracking-widest text-center">Snapshot</span>
                  </button>

                  <button 
                    onClick={() => { setShowReparticionModal(true); setShowTableActionsModal(false); }}
                    className="flex flex-col items-center gap-3 p-6 rounded-3xl bg-emerald-600/5 border-2 border-emerald-500/20 hover:border-emerald-500 hover:bg-emerald-600/10 transition-all group"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 flex items-center justify-center text-emerald-500 transition-all">
                      <Clock className="w-6 h-6" />
                    </div>
                    <span className="text-[10px] font-black text-emerald-500 uppercase tracking-widest text-center">Repartición</span>
                  </button>

                  <button 
                    onClick={async () => {
                      const rotation = await firestoreService.getRotationByDate(currentDate);
                      if (rotation) {
                        handleApplyRotation(rotation);
                      } else {
                        toast.error('No se encontró una rotación guardada para esta fecha.');
                      }
                      setShowTableActionsModal(false);
                    }}
                    className="flex flex-col items-center gap-3 p-6 rounded-3xl bg-blue-600/5 border-2 border-blue-500/20 hover:border-blue-500 hover:bg-blue-600/10 transition-all group"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-blue-500/10 flex items-center justify-center text-blue-500 transition-all">
                      <Repeat className="w-6 h-6" />
                    </div>
                    <span className="text-[10px] font-black text-blue-500 uppercase tracking-widest text-center">Cargar Rotación</span>
                  </button>

                  <button 
                    onClick={() => { exportToExcel(); setShowTableActionsModal(false); }}
                    className="flex flex-col items-center gap-3 p-6 rounded-3xl bg-blue-600/5 border-2 border-blue-500/20 hover:border-blue-500 hover:bg-blue-600/10 transition-all group"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-blue-500/10 flex items-center justify-center text-blue-500 transition-all">
                      <FileSpreadsheet className="w-6 h-6" />
                    </div>
                    <span className="text-[10px] font-black text-blue-500 uppercase tracking-widest text-center">Excel</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <ReparticionTiempos 
        isOpen={showReparticionModal}
        onClose={() => setShowReparticionModal(false)}
        operations={operations}
        vehicles={vehicles}
        tables={tables}
        onApply={handleApplyReparticion}
      />

      {/* Table Container */}
      <div className="bg-[#1a202c] border border-slate-700 rounded-xl overflow-hidden shadow-2xl">
        <div className="overflow-auto max-h-[calc(100vh-280px)] custom-scrollbar">
          <table className="w-full text-left border-collapse">
            <thead className="relative z-30">
              <tr className="bg-[#2d3748] text-slate-300 border-b border-slate-600 sticky top-0 z-40 shadow-sm">
                {bulkMode !== null && (
                  <th className="px-4 py-3 w-10 border-r border-slate-600 bg-[#2d3748]">
                    <input
                      type="checkbox"
                      className="w-4 h-4 rounded border-slate-600 bg-slate-800 text-blue-600"
                      checked={
                        bulkMode === 'replacement'
                          ? selectedOpsForReplacement.length === filteredOps.length && filteredOps.length > 0
                          : selectedOpsForStatus.length === filteredOps.length && filteredOps.length > 0
                      }
                      onChange={(e) => {
                        if (bulkMode === 'replacement') {
                          setSelectedOpsForReplacement(e.target.checked ? filteredOps.map(op => op.id) : []);
                        } else {
                          setSelectedOpsForStatus(e.target.checked ? filteredOps.map(op => op.id) : []);
                        }
                      }}
                    />
                  </th>
                )}
                <th 
                  className="px-4 py-3 text-xs font-black uppercase tracking-tighter border-r border-slate-600 w-20 cursor-pointer hover:bg-slate-700 transition-colors group bg-[#2d3748]"
                  onClick={() => handleSort('movil')}
                >
                  <div className="flex items-center justify-between">
                    <span>Móvil</span>
                    {sortConfig.key === 'movil' ? (
                      sortConfig.direction === 'asc' ? <ChevronUp className="w-3 h-3 text-blue-400" /> : <ChevronDown className="w-3 h-3 text-blue-400" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-slate-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                    )}
                  </div>
                </th>
                <th 
                  className="px-4 py-3 text-xs font-black uppercase tracking-tighter border-r border-slate-600 w-24 cursor-pointer hover:bg-slate-700 transition-colors group bg-[#2d3748]"
                  onClick={() => handleSort('hora')}
                >
                  <div className="flex items-center justify-between">
                    <span>Hora</span>
                    {sortConfig.key === 'hora' ? (
                      sortConfig.direction === 'asc' ? <ChevronUp className="w-3 h-3 text-blue-400" /> : <ChevronDown className="w-3 h-3 text-blue-400" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-slate-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                    )}
                  </div>
                </th>
                <th className="px-4 py-3 text-xs font-black uppercase tracking-tighter border-r border-slate-600 bg-[#2d3748]">Origen</th>
                <th className="px-4 py-3 text-xs font-black uppercase tracking-tighter border-r border-slate-600 bg-[#2d3748]">Destino</th>
                <th className="px-4 py-3 text-xs font-black uppercase tracking-tighter border-r border-slate-600 bg-[#2d3748]">Vía</th>
                <th className="px-4 py-3 text-xs font-black uppercase tracking-tighter border-r border-slate-600 bg-[#2d3748]">Tabla</th>
                <th className="px-4 py-3 text-xs font-black uppercase tracking-tighter border-r border-slate-600 bg-[#2d3748]">Conductor</th>
                <th className="px-4 py-3 text-xs font-black uppercase tracking-tighter border-r border-slate-600 bg-[#2d3748]">Estado</th>
                <th className="px-4 py-3 text-xs font-black uppercase tracking-tighter w-20 text-center bg-[#2d3748]">Acción</th>
              </tr>
              <tr className="bg-slate-800/90 backdrop-blur-md border-b border-slate-600 sticky top-[46px] z-30 shadow-md">
                {bulkMode !== null && <td className="p-1 border-r border-slate-600 bg-slate-800"></td>}
                <td className="p-1 border-r border-slate-600">
                  <FilterInput 
                    placeholder="Móvil"
                    value={columnFilters.movil}
                    onChange={val => setColumnFilters(prev => ({ ...prev, movil: val }))}
                    icon={Search}
                  />
                </td>
                <td className="p-1 border-r border-slate-600">
                  <FilterInput 
                    placeholder="Hora"
                    value={columnFilters.hora}
                    onChange={val => setColumnFilters(prev => ({ ...prev, hora: val }))}
                    icon={Clock}
                  />
                </td>
                <td className="p-1 border-r border-slate-600">
                  <FilterInput 
                    placeholder="Origen"
                    value={columnFilters.origen}
                    onChange={val => setColumnFilters(prev => ({ ...prev, origen: val }))}
                    icon={MapPin}
                  />
                </td>
                <td className="p-1 border-r border-slate-600">
                  <FilterInput 
                    placeholder="Destino"
                    value={columnFilters.destino}
                    onChange={val => setColumnFilters(prev => ({ ...prev, destino: val }))}
                    icon={MapPin}
                  />
                </td>
                <td className="p-1 border-r border-slate-600">
                  <FilterInput 
                    placeholder="Vía"
                    value={columnFilters.via}
                    onChange={val => setColumnFilters(prev => ({ ...prev, via: val }))}
                    icon={FilterIcon}
                  />
                </td>
                <td className="p-1 border-r border-slate-600">
                  <FilterInput 
                    placeholder="Tabla"
                    value={columnFilters.tabla}
                    onChange={val => setColumnFilters(prev => ({ ...prev, tabla: val }))}
                    icon={Settings2}
                  />
                </td>
                <td className="p-1 border-r border-slate-600">
                  <FilterInput 
                    placeholder="Conductor"
                    value={columnFilters.conductor}
                    onChange={val => setColumnFilters(prev => ({ ...prev, conductor: val }))}
                    icon={User}
                  />
                </td>
                <td className="p-1 border-r border-slate-600">
                  <div className="relative flex items-center bg-[#1a202c] rounded">
                    <ShieldCheck className="absolute left-1.5 w-2.5 h-2.5 text-slate-600" />
                    <select 
                      className="w-full bg-[#1a202c] border-none text-[10px] pl-5 pr-1 py-1 outline-none text-white font-bold uppercase appearance-none hover:bg-slate-800 transition-colors rounded"
                      value={columnFilters.estado}
                      onChange={e => setColumnFilters(prev => ({ ...prev, estado: e.target.value }))}
                    >
                      <option value="" className="bg-slate-900 text-white">TODOS</option>
                      <option value="OPERATIVO" className="bg-slate-900 text-white">OPERATIVO</option>
                      <option value="RETRASADO" className="bg-slate-900 text-white">RETRASADO</option>
                      <option value="ADELANTADO" className="bg-slate-900 text-white">ADELANTADO</option>
                      <option value="CANCELADO" className="bg-slate-900 text-white">CANCELADO</option>
                      <option value="TALLER" className="bg-slate-900 text-white">TALLER</option>
                    </select>
                  </div>
                </td>
                <td className="p-1 flex items-center justify-center">
                  <button onClick={clearFilters} className="text-slate-500 hover:text-white transition-colors" title="Limpiar todos los filtros">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700">
              {sortedOps.map((op) => (
                <tr key={op.id} className={cn(
                  "hover:bg-slate-800/50 transition-colors group",
                  (bulkMode === 'replacement' ? selectedOpsForReplacement.includes(op.id) : selectedOpsForStatus.includes(op.id)) && "bg-blue-600/10"
                )}>
                  {bulkMode !== null && (
                    <td className="px-4 py-3 border-r border-slate-700 w-10 text-center">
                      <input
                        type="checkbox"
                        className="w-4 h-4 rounded border-slate-600 bg-slate-800 text-blue-600 focus:ring-blue-500"
                        checked={
                          bulkMode === 'replacement'
                            ? selectedOpsForReplacement.includes(op.id)
                            : selectedOpsForStatus.includes(op.id)
                        }
                        onChange={(e) => {
                          if (bulkMode === 'replacement') {
                            if (e.target.checked) setSelectedOpsForReplacement(prev => [...prev, op.id]);
                            else setSelectedOpsForReplacement(prev => prev.filter(id => id !== op.id));
                          } else if (bulkMode === 'status') {
                            if (e.target.checked) setSelectedOpsForStatus(prev => [...prev, op.id]);
                            else setSelectedOpsForStatus(prev => prev.filter(id => id !== op.id));
                          }
                        }}
                      />
                    </td>
                  )}
                  <td className="px-4 py-3 border-r border-slate-700">
                    <div className="flex items-center justify-center gap-2">
                      {renderVehicleIdentifier(op.vehicle)}
                      {(!op.vehicle || isWildcard(op.vehicle.numero_interno)) && (
                        <div className="w-2.5 h-2.5 rounded-full bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.6)]" />
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 border-r border-slate-700 text-center">
                    <div className="flex flex-col items-center">
                      <span className={cn(
                        "text-xl font-black font-mono",
                        op.new_time ? "text-slate-500 line-through text-sm" : "text-white"
                      )}>
                        {op.schedule?.hora}
                      </span>
                      {op.new_time && (
                        <span className="text-xl font-black text-amber-400 font-mono animate-pulse">
                          {op.new_time}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 border-r border-slate-700">
                    <div className={cn(
                      "px-4 py-1.5 rounded-full text-center text-sm font-black uppercase tracking-tight border shadow-sm",
                      getBadgeStyle(op.schedule?.origen)
                    )}>
                      {op.schedule?.origen}
                    </div>
                  </td>
                  <td className="px-4 py-3 border-r border-slate-700">
                    <div className={cn(
                      "px-4 py-1.5 rounded-full text-center text-sm font-black uppercase tracking-tight border shadow-sm",
                      getBadgeStyle(op.schedule?.destino)
                    )}>
                      {op.schedule?.destino}
                    </div>
                  </td>
                  <td className="px-4 py-3 border-r border-slate-700">
                    {op.schedule?.via && (
                      <div className="flex items-center gap-2 text-xs text-slate-400 font-bold italic">
                        <MapPin className="w-3 h-3" />
                        {op.schedule.via}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 border-r border-slate-700">
                    <div className={cn(
                      "px-3 py-1 rounded text-[10px] font-black uppercase text-center",
                      getTableBadgeStyle(op.table?.descripcion || '')
                    )}>
                      {isWildcard(op.vehicle?.numero_interno) 
                        ? `RODAMIENTO LIBRE ${op.table?.descripcion || 'S/T'}` 
                        : (op.table?.descripcion || 'S/T')}
                    </div>
                  </td>
                  <td className="px-4 py-3 border-r border-slate-700">
                    <div className="flex flex-col">
                      <span className={cn(
                        "text-xs font-bold uppercase tracking-tight",
                        op.is_relevante ? "text-amber-400" : "text-white"
                      )}>
                        {op.responsable_nombre || 'SIN ASIGNAR'}
                      </span>
                      {op.is_relevante && (
                        <span className="text-[8px] font-black text-amber-500 uppercase tracking-widest mt-0.5">
                          RELEVANTE
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 border-r border-slate-700">
                    <div className={cn(
                      "flex items-center gap-2 px-3 py-1.5 rounded-full border text-[10px] font-black uppercase tracking-widest w-fit mx-auto shadow-sm",
                      getStatusColor(op.status)
                    )}>
                      {getStatusIcon(op.status)}
                      {op.status}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <div className="flex items-center justify-center gap-1">
                      <button 
                        onClick={() => {
                          setSelectedOp(op);
                          setShowDriverModal(true);
                        }}
                        className={cn(
                          "p-2 rounded-xl transition-all duration-300 shadow-sm active:scale-95 border",
                          op.driver_id 
                            ? "bg-emerald-600/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-600/20" 
                            : "bg-slate-800/40 border-slate-700/50 text-slate-400 hover:border-blue-500/50 hover:bg-blue-600/10"
                        )}
                        title={op.driver_id ? `Conductor: ${drivers.find(d => d.id === op.driver_id)?.nombre}` : "Asignar Conductor"}
                      >
                        {op.driver_id ? <UserCheck className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                      </button>

                      {op.driver_id && (
                        <div className="flex gap-1">
                          <button 
                            onClick={async () => {
                              const driver = drivers.find(d => d.id === op.driver_id);
                              if (driver?.telegramChatId) {
                                const msg = `📋 <b>NOTIFICACIÓN DE TURNO</b>\n\nHola ${driver.nombre.toUpperCase()},\n\nSu turno para el móvil <b>${op.vehicle?.numero_interno}</b> ha sido actualizado:\n\n⏰ <b>Hora:</b> ${op.new_time || op.schedule?.hora}\n📍 <b>Ruta:</b> ${op.schedule?.origen} → ${op.schedule?.destino}\n📝 <b>Estado:</b> ${op.status}\n\nFavor confirmar. 👍`;
                                const success = await notificationService.sendTelegramMessage(msg, { chat_id: driver.telegramChatId });
                                if (success) toast.success('Notificación enviada a Telegram');
                                else toast.error('Error al enviar a Telegram');
                              } else {
                                toast.error('El conductor no tiene Telegram registrado.');
                              }
                            }}
                            className="p-2 rounded-xl bg-blue-600/10 border border-blue-500/30 text-blue-400 hover:bg-blue-600/20 transition-all active:scale-95 shadow-sm"
                            title="Enviar por Telegram"
                          >
                            <Send className="w-4 h-4" />
                          </button>
                        </div>
                      )}

                      <button 
                        onClick={() => {
                          setSelectedOp(op);
                          setNewStatus(op.status);
                          setObservations(op.observations || '');
                          setNewTime(op.new_time || '');
                          setShowStatusModal(true);
                        }}
                        className="group relative flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-800/40 border border-slate-700/50 hover:border-blue-500/50 hover:bg-blue-600/10 hover:shadow-[0_0_15px_rgba(59,130,246,0.2)] transition-all duration-300 shadow-sm active:scale-95"
                      >
                        <Settings2 className="w-4 h-4 text-slate-400 group-hover:text-blue-400 group-hover:rotate-45 transition-transform duration-500" />
                        <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 group-hover:text-blue-400">Acción</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Assignment Modal */}
      {showAssignModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-md p-4">
          <div className="bg-[#0f172a] border border-slate-800 w-full max-w-7xl rounded-[2.5rem] shadow-[0_0_100px_rgba(0,0,0,0.5)] overflow-hidden animate-in zoom-in duration-300 flex flex-col h-[90vh] max-h-[90vh]">
            {/* Header */}
            <div className="p-4 md:p-5 border-b border-slate-800 bg-[#0f172a]/50 backdrop-blur-xl">
              <div className="flex justify-between items-start">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-2xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center shadow-inner">
                    <Bus className="w-5 h-5 text-blue-400" />
                  </div>
                  <div>
                    <h3 className="text-xl font-black text-white tracking-tighter uppercase">Asignar Rodamientos</h3>
                    <p className="text-slate-500 text-[10px] font-bold uppercase tracking-widest mt-0.5">Gestión masiva de vehículos y tablas</p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowAssignModal(false)}
                  className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-500 hover:text-white hover:border-slate-600 transition-all"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Tabs */}
              <div className="flex items-center gap-8 mt-6 border-b border-slate-800">
                {zones.map(zone => (
                  <button
                    key={zone}
                    onClick={() => setActiveTab(zone)}
                    className={cn(
                      "pb-3 text-[10px] font-black uppercase tracking-[0.2em] transition-all relative",
                      activeTab === zone ? "text-blue-400" : "text-slate-600 hover:text-slate-400"
                    )}
                  >
                    {zone}
                    {activeTab === zone && (
                      <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-500 rounded-t-full shadow-[0_0_10px_rgba(59,130,246,0.5)]" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6 custom-scrollbar bg-[#0a0f1e] pb-64">
              {/* Search and Date */}
              <div className="flex flex-col lg:flex-row gap-6 items-end">
                <div className="relative flex-1 w-full">
                  <label className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-600 mb-3 block">Filtrar por Número de Móvil</label>
                  <div className="relative">
                    <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
                    <input 
                      type="text"
                      placeholder="Ej: 163, 205, 310..."
                      className="w-full bg-slate-900/50 border-2 border-slate-800 rounded-2xl pl-14 pr-6 py-5 text-white text-xl font-black outline-none focus:border-blue-500/50 transition-all placeholder:text-slate-700"
                      value={vehicleSearch}
                      onChange={(e) => setVehicleSearch(e.target.value)}
                    />
                  </div>
                </div>
                <div className="w-full lg:w-72">
                  <label className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-600 mb-3 block">Fecha de Operación</label>
                  <div className="relative">
                    <CalendarIcon className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
                    <input 
                      type="date"
                      className="w-full bg-slate-900/50 border-2 border-slate-800 rounded-2xl pl-14 pr-6 py-5 text-white text-xl font-black outline-none focus:border-blue-500/50 transition-all"
                      value={selectedDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              {/* Vehicle Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                {filteredVehicles.map(vehicle => (
                    <div 
                      key={vehicle.id}
                      className={cn(
                        "p-3 rounded-2xl border-2 transition-all duration-500 group relative flex flex-col justify-between",
                        assignments[vehicle.id] 
                          ? "bg-blue-600/10 border-blue-500 shadow-[0_10px_30px_rgba(59,130,246,0.15)]" 
                          : "bg-slate-900/30 border-slate-800/50 hover:border-slate-700"
                      )}
                    >
                      <div className="flex justify-between items-start mb-2">
                        <div className="flex items-center gap-2">
                          <div className={cn(
                            "w-6 h-6 rounded-lg border flex items-center justify-center transition-all duration-500 shadow-inner",
                            assignments[vehicle.id] ? "bg-blue-600 border-blue-400 shadow-blue-500/50" : "bg-slate-800 border-slate-700"
                          )}>
                            {assignments[vehicle.id] ? (
                              <Bus className="w-3 h-3 text-white" />
                            ) : (
                              <div className="w-1 h-1 bg-slate-600 rounded-full" />
                            )}
                          </div>
                          <div>
                            <p className="text-[7px] font-black text-slate-500 uppercase tracking-widest leading-none mb-0.5">Móvil</p>
                            <h4 className={cn(
                              "font-black text-white tracking-tighter leading-none",
                              isWildcard(vehicle.numero_interno) ? "text-[8px] text-amber-500" : "text-base"
                            )}>
                              {isWildcard(vehicle.numero_interno) ? `FALTA VEHÍCULO (${vehicle.numero_interno})` : vehicle.numero_interno}
                            </h4>
                          </div>
                        </div>
                        {assignments[vehicle.id] && (
                          <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse shadow-[0_0_10px_rgba(59,130,246,0.8)]" />
                        )}
                      </div>

                      <div className="space-y-2">
                        <TableCombobox 
                          tables={tables}
                          value={assignments[vehicle.id] || ''}
                          onChange={(val) => handleTableChange(vehicle.id, val)}
                          onClear={() => handleTableChange(vehicle.id, '')}
                          excludeIds={[
                            ...Object.entries(assignments)
                              .filter(([vid]) => vid !== vehicle.id)
                              .map(([_, tid]) => tid)
                              .filter(Boolean),
                            ...operations.map(op => op.schedule?.table_id).filter(Boolean)
                          ]}
                        />
                      </div>
                      
                      {/* Decorative elements */}
                      <div className="absolute -right-2 -bottom-2 w-12 h-12 bg-blue-500/5 rounded-full blur-2xl group-hover:bg-blue-500/10 transition-all" />
                    </div>
                  ))}
              </div>
              
              {/* Bottom spacer to ensure dropdowns are visible */}
              <div className="h-48" />
              
              {filteredVehicles.length === 0 && (
                <div className="flex flex-col items-center justify-center py-20 bg-slate-900/20 rounded-[3rem] border-2 border-dashed border-slate-800">
                  <Bus className="w-20 h-20 text-slate-800 mb-6" />
                  <h3 className="text-2xl font-black text-slate-600 uppercase tracking-widest">No se encontraron vehículos</h3>
                  <p className="text-slate-700 font-medium mt-2">Intente con otro número de interno</p>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-4 md:p-6 bg-[#0f172a] border-t border-slate-800 flex flex-col sm:flex-row justify-between items-center gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-600/10 flex items-center justify-center">
                  <RefreshCw className={cn("w-5 h-5 text-blue-400", assigning && "animate-spin")} />
                </div>
                <div>
                  <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Resumen de Cambios</p>
                  <p className="text-xs font-bold text-white">
                    {Object.values(assignments).filter(v => v !== '').length} vehículos por actualizar
                  </p>
                </div>
              </div>
              
              <div className="flex gap-3 w-full sm:w-auto">
                <button
                  onClick={() => setShowAssignModal(false)}
                  className="flex-1 sm:flex-none px-6 py-3 text-rose-500 font-black uppercase text-[10px] tracking-[0.2em] hover:bg-rose-500/10 rounded-xl transition-all"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleAssign}
                  disabled={assigning || Object.values(assignments).every(v => v === '')}
                  className="flex-1 sm:flex-none px-10 py-3 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-600 text-white font-black uppercase text-[10px] tracking-[0.2em] rounded-xl transition-all active:scale-95 shadow-2xl shadow-blue-500/20 flex items-center justify-center gap-2"
                >
                  {assigning ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      Confirmar Rodamiento
                      <ChevronRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Clear Day Confirmation Modal */}
      {showClearConfirm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-md p-4">
          <div className="bg-[#0f172a] border-2 border-rose-500/30 w-full max-w-md rounded-[2rem] p-8 shadow-[0_0_50px_rgba(244,63,94,0.2)] animate-in zoom-in duration-300">
            <div className="flex flex-col items-center text-center">
              <div className="w-20 h-20 rounded-full bg-rose-500/20 border-2 border-rose-500/40 flex items-center justify-center mb-6 shadow-inner">
                <Trash2 className="w-10 h-10 text-rose-500" />
              </div>
              <h3 className="text-2xl font-black text-white mb-2 uppercase tracking-tighter">¿Eliminar Rodamiento?</h3>
              <p className="text-slate-400 text-sm font-medium mb-8">
                Esta acción eliminará <span className="text-rose-400 font-black">{operations.length}</span> operaciones programadas para el día <span className="text-white font-black">{currentDate}</span>. Esta acción no se puede deshacer.
              </p>
              <div className="flex gap-4 w-full">
                <button 
                  onClick={() => setShowClearConfirm(false)}
                  className="flex-1 px-6 py-4 rounded-2xl border border-slate-800 text-slate-400 font-black uppercase tracking-widest hover:bg-slate-900 transition-all active:scale-95"
                >
                  Cancelar
                </button>
                <button 
                  onClick={executeClearDay}
                  disabled={loading}
                  className="flex-1 px-6 py-4 rounded-2xl bg-rose-600 text-white font-black uppercase tracking-widest hover:bg-rose-500 transition-all active:scale-95 shadow-lg shadow-rose-900/40 flex items-center justify-center gap-2"
                >
                  {loading ? <RefreshCw className="w-5 h-5 animate-spin" /> : 'Eliminar Todo'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Status Update Modal - Pro Management Panel */}
      {showStatusModal && selectedOp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 backdrop-blur-xl p-4">
          <div className="bg-[#0a0f1e] border border-slate-800/50 w-full max-w-4xl rounded-[2rem] shadow-[0_0_100px_rgba(0,0,0,0.5)] overflow-hidden animate-in fade-in zoom-in slide-in-from-bottom-10 duration-500 flex flex-col md:flex-row h-[85vh] md:h-auto max-h-[90vh]">
            
            {/* Left Info Panel (Hardware Style) */}
            <div className="w-full md:w-80 bg-[#0f172a] border-r border-slate-800/50 p-8 flex flex-col">
              <div className="mb-8">
                <div className="w-16 h-16 rounded-2xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center mb-4 shadow-inner">
                  <Bus className="w-8 h-8 text-blue-400" />
                </div>
                <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-blue-500/60 mb-1">Terminal de Control</h4>
                <h3 className={cn(
                  "font-black text-white tracking-tighter",
                  isWildcard(selectedOp.vehicle?.numero_interno) ? "text-lg text-amber-500" : "text-2xl"
                )}>
                  {isWildcard(selectedOp.vehicle?.numero_interno) ? 'FALTA VEHÍCULO' : `Móvil ${selectedOp.vehicle?.numero_interno}`}
                </h3>
              </div>

              <div className="space-y-6 flex-1">
                <div className="p-4 rounded-2xl bg-slate-900/50 border border-slate-800/50 space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Hora Salida</span>
                    <span className="text-sm font-mono font-black text-emerald-400">{selectedOp.schedule?.hora}</span>
                  </div>
                  <div className="h-px bg-slate-800/50" />
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Zona</span>
                    <span className="text-[10px] font-black text-white uppercase">{selectedOp.table?.zona || 'N/A'}</span>
                  </div>
                </div>

                <div className="space-y-4">
                  <h5 className="text-[10px] font-black text-slate-600 uppercase tracking-widest">Detalles de Ruta</h5>
                  <div className="relative pl-6 space-y-6">
                    <div className="absolute left-1.5 top-1.5 bottom-1.5 w-px bg-slate-800" />
                    <div className="relative">
                      <div className="absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full bg-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.5)]" />
                      <p className="text-[10px] font-bold text-slate-500 uppercase">Origen</p>
                      <p className="text-xs font-black text-white">{selectedOp.schedule?.origen}</p>
                    </div>
                    <div className="relative">
                      <div className="absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full bg-slate-700" />
                      <p className="text-[10px] font-bold text-slate-500 uppercase">Destino</p>
                      <p className="text-xs font-black text-white">{selectedOp.schedule?.destino}</p>
                    </div>
                  </div>
                </div>

                <div className="pt-6 border-t border-slate-800/50">
                  <div className="flex items-center gap-3 text-slate-500">
                    <User className="w-4 h-4" />
                    <div className="flex-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider">Responsable</p>
                      <p className="text-[10px] font-medium truncate">{selectedOp.responsible_email || 'Sistema'}</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-8 flex gap-2">
                <button className="flex-1 p-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white hover:border-slate-600 transition-all flex items-center justify-center gap-2">
                  <Printer className="w-4 h-4" />
                </button>
                <button className="flex-1 p-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white hover:border-slate-600 transition-all flex items-center justify-center gap-2">
                  <Share2 className="w-4 h-4" />
                </button>
                <button className="flex-1 p-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white hover:border-slate-600 transition-all flex items-center justify-center gap-2">
                  <ExternalLink className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Right Action Panel */}
            <div className="flex-1 p-8 md:p-12 flex flex-col bg-[#0a0f1e]">
              <div className="flex justify-between items-center mb-10">
                <div>
                  <h2 className="text-3xl font-black text-white tracking-tighter">Gestión de Operación</h2>
                  <p className="text-slate-500 text-sm font-medium mt-1">Actualice el estado y reporte novedades en tiempo real.</p>
                </div>
                <button 
                  onClick={() => setShowStatusModal(false)}
                  className="w-12 h-12 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-500 hover:text-white hover:border-slate-600 transition-all"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              <div className="flex-1 space-y-10 overflow-y-auto pr-2 custom-scrollbar">
                {/* Status Grid */}
                <div>
                  <div className="flex items-center justify-between mb-6">
                    <label className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-600 flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-blue-500" /> Estado Operativo
                    </label>
                    <span className="text-[10px] font-bold text-slate-700">Última actualización: hace 5 min</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    {[
                      { id: 'OPERATIVO', label: 'Operativo', icon: <CheckCircle2 className="w-6 h-6" />, activeClass: 'bg-emerald-500/10 border-emerald-500 text-emerald-400 shadow-emerald-500/20', iconBg: 'bg-emerald-500/20' },
                      { id: 'RETRASADO', label: 'Atrasado', icon: <Clock className="w-6 h-6" />, activeClass: 'bg-amber-500/10 border-amber-500 text-amber-400 shadow-amber-500/20', iconBg: 'bg-amber-500/20' },
                      { id: 'ADELANTADO', label: 'Adelantado', icon: <Zap className="w-6 h-6" />, activeClass: 'bg-blue-500/10 border-blue-500 text-blue-400 shadow-blue-500/20', iconBg: 'bg-blue-500/20' },
                      { id: 'CANCELADO', label: 'Cancelado', icon: <AlertTriangle className="w-6 h-6" />, activeClass: 'bg-rose-500/10 border-rose-500 text-rose-400 shadow-rose-500/20', iconBg: 'bg-rose-500/20' },
                      { id: 'DEMORADO', label: 'Demorado', icon: <Clock className="w-6 h-6" />, activeClass: 'bg-orange-500/10 border-orange-500 text-orange-400 shadow-orange-500/20', iconBg: 'bg-orange-500/20' },
                      { id: 'ADICIONAL', label: 'Adicional', icon: <Plus className="w-6 h-6" />, activeClass: 'bg-purple-500/10 border-purple-500 text-purple-400 shadow-purple-500/20', iconBg: 'bg-purple-500/20' },
                      { id: 'TALLER', label: 'Taller', icon: <Wrench className="w-6 h-6" />, activeClass: 'bg-slate-500/10 border-slate-500 text-slate-400 shadow-slate-500/20', iconBg: 'bg-slate-500/20' }
                    ].map((status) => (
                      <button
                        key={status.id}
                        onClick={() => setNewStatus(status.id)}
                        className={cn(
                          "flex flex-col items-center gap-3 p-6 rounded-[1.5rem] border-2 transition-all duration-500 group relative overflow-hidden",
                          newStatus === status.id 
                            ? `shadow-2xl ${status.activeClass}` 
                            : "bg-slate-900/30 border-slate-800/50 text-slate-600 hover:border-slate-700 hover:bg-slate-900/50"
                        )}
                      >
                        <div className={cn(
                          "p-3 rounded-2xl transition-all duration-500",
                          newStatus === status.id ? status.iconBg : "bg-slate-800 group-hover:scale-110"
                        )}>
                          {status.icon}
                        </div>
                        <span className="font-black uppercase text-[10px] tracking-widest">{status.label}</span>
                        {newStatus === status.id && (
                          <div className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-current animate-ping" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                {/* New Time Input for Delayed/Advanced */}
                {(newStatus === 'RETRASADO' || newStatus === 'ADELANTADO') && (
                  <div className="animate-in slide-in-from-top-4 duration-300">
                    <label className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-600 mb-4 flex items-center gap-2">
                      <Clock className="w-4 h-4 text-amber-500" /> Nueva Hora Programada
                    </label>
                    <input 
                      type="time"
                      className="w-full bg-slate-900/30 border-2 border-slate-800/50 rounded-2xl px-6 py-4 text-white outline-none focus:border-amber-500/50 transition-all font-mono text-xl"
                      value={newTime}
                      onChange={e => setNewTime(e.target.value)}
                    />
                  </div>
                )}

                {/* Option to exempt driver from rating discount on cancellation */}
                {newStatus === 'CANCELADO' && selectedOp?.driver_id && (
                  <div className="p-6 rounded-[1.5rem] bg-rose-500/5 border-2 border-rose-500/10 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 animate-in slide-in-from-top-4 duration-300">
                    <div className="flex-1">
                      <h4 className="text-sm font-black text-rose-400 uppercase tracking-tight flex items-center gap-2 mb-1">
                        <ShieldAlert className="w-5 h-5 text-rose-500" /> ¿Excluir del Sistema de Puntaje?
                      </h4>
                      <p className="text-xs text-slate-400">
                        Por defecto, cancelar un servicio descuenta 15 puntos al conductor titular. Active esta opción para que esta cancelación NO afecte e influya en su puntaje si no se debe a su responsabilidad.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setNoAfectaPuntaje(!noAfectaPuntaje)}
                      className={cn(
                        "w-full md:w-auto px-6 py-3 rounded-xl border font-bold text-xs uppercase tracking-widest transition-all flex items-center justify-center gap-2 whitespace-nowrap active:scale-95",
                        noAfectaPuntaje
                          ? "bg-rose-500 border-rose-400 text-white shadow-lg shadow-rose-500/20"
                          : "bg-slate-900 border-slate-800 text-slate-400 hover:text-white"
                      )}
                    >
                      {noAfectaPuntaje ? '✅ EXENTADO (No descuenta pts)' : '❌ NO EXENTADO (Afecta puntaje)'}
                    </button>
                  </div>
                )}

                {/* Observations */}
                <div>
                  <label className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-600 mb-6 flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-blue-500" /> Bitácora de Novedades
                  </label>
                  <div className="group relative">
                    <textarea 
                      className="w-full bg-slate-900/30 border-2 border-slate-800/50 rounded-2xl px-6 py-6 text-white outline-none focus:border-blue-500/50 transition-all h-40 resize-none placeholder:text-slate-700 font-medium text-sm leading-relaxed"
                      placeholder="Describa cualquier incidencia técnica o logística..."
                      value={observations}
                      onChange={e => setObservations(e.target.value)}
                    />
                    <div className="absolute bottom-4 right-6 flex items-center gap-2">
                      <div className="h-1 w-20 bg-slate-800 rounded-full overflow-hidden">
                        <div 
                          className="h-full bg-blue-500 transition-all duration-300" 
                          style={{ width: `${Math.min((observations.length / 200) * 100, 100)}%` }}
                        />
                      </div>
                      <span className="text-[10px] font-black text-slate-600 tabular-nums">{observations.length}/200</span>
                    </div>
                  </div>
                </div>

                {/* Quick Actions */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <button className="p-4 rounded-2xl bg-slate-900/50 border border-slate-800/50 text-slate-400 hover:text-white hover:bg-slate-800 transition-all flex items-center gap-3 group">
                    <div className="w-10 h-10 rounded-xl bg-slate-800 flex items-center justify-center group-hover:bg-blue-600/20 group-hover:text-blue-400 transition-all">
                      <History className="w-5 h-5" />
                    </div>
                    <div className="text-left">
                      <p className="text-xs font-black uppercase tracking-tight">Ver Actividad</p>
                      <p className="text-[10px] text-slate-600">Historial de este turno</p>
                    </div>
                  </button>
                  <button className="p-4 rounded-2xl bg-slate-900/50 border border-slate-800/50 text-slate-400 hover:text-white hover:bg-slate-800 transition-all flex items-center gap-3 group">
                    <div className="w-10 h-10 rounded-xl bg-slate-800 flex items-center justify-center group-hover:bg-amber-600/20 group-hover:text-amber-400 transition-all">
                      <AlertTriangle className="w-5 h-5" />
                    </div>
                    <div className="text-left">
                      <p className="text-xs font-black uppercase tracking-tight">Reportar Alerta</p>
                      <p className="text-[10px] text-slate-600">Notificar a supervisión</p>
                    </div>
                  </button>
                  <button 
                    onClick={() => {
                      setShowStatusModal(false);
                      setShowReplacementModal(true);
                    }}
                    className="p-4 rounded-2xl bg-amber-600/10 border border-amber-500/30 text-amber-400 hover:text-white hover:bg-amber-600/20 transition-all flex items-center gap-3 group shadow-lg shadow-amber-900/10"
                  >
                    <div className="w-10 h-10 rounded-xl bg-amber-500/20 flex items-center justify-center group-hover:scale-110 transition-transform">
                      <Zap className="w-5 h-5" />
                    </div>
                    <div className="text-left">
                      <p className="text-xs font-black uppercase tracking-tight">Reemplazo</p>
                      <p className="text-[10px] text-amber-500/60 font-bold">Vehículo Varado</p>
                    </div>
                  </button>
                </div>

                {/* Social Share Actions */}
                <div className="space-y-4">
                  <label className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-600 flex items-center gap-2">
                    <Share2 className="w-4 h-4 text-blue-500" /> Notificar Cambio Puntual
                  </label>
                  <div className="grid grid-cols-2 gap-4">
                    <button 
                      onClick={() => {
                        const text = `*NOVEDAD OPERATIVA*\n\nVehículo: ${selectedOp.vehicle?.numero_interno}\nEstado: ${newStatus}\n${newTime ? `Nueva Hora: ${newTime}\n` : ''}Ruta: ${selectedOp.schedule?.origen} - ${selectedOp.schedule?.destino}\nObs: ${observations || 'Sin observaciones'}`;
                        const phone = notificationConfig?.whatsappNumber ? notificationConfig.whatsappNumber.replace(/\D/g, '') : '';
                        const url = phone 
                          ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
                          : `https://wa.me/?text=${encodeURIComponent(text)}`;
                        window.open(url, '_blank');
                      }}
                      className="p-4 rounded-2xl bg-emerald-600/10 border border-emerald-500/20 text-emerald-400 hover:bg-emerald-600/20 transition-all flex items-center justify-center gap-3 font-black uppercase text-[10px] tracking-widest"
                    >
                      WhatsApp
                    </button>
                    <button 
                      onClick={() => {
                        const text = `*NOVEDAD OPERATIVA*\n\nVehículo: ${selectedOp.vehicle?.numero_interno}\nEstado: ${newStatus}\n${newTime ? `Nueva Hora: ${newTime}\n` : ''}Ruta: ${selectedOp.schedule?.origen} - ${selectedOp.schedule?.destino}\nObs: ${observations || 'Sin observaciones'}`;
                        const groupUrl = notificationConfig?.telegramGroup;
                        const url = groupUrl 
                          ? `${groupUrl.replace(/\/$/, '')}?text=${encodeURIComponent(text)}` // Note: Telegram group links don't support text param like this usually, but we can try share link
                          : `https://t.me/share/url?url=${encodeURIComponent(window.location.href)}&text=${encodeURIComponent(text)}`;
                        
                        if (groupUrl) {
                          // If it's a group link, we just open it, but sharing is better for text
                          window.open(`https://t.me/share/url?url=${encodeURIComponent(groupUrl)}&text=${encodeURIComponent(text)}`, '_blank');
                        } else {
                          window.open(url, '_blank');
                        }
                      }}
                      className="p-4 rounded-2xl bg-sky-600/10 border border-sky-500/20 text-sky-400 hover:bg-sky-600/20 transition-all flex items-center justify-center gap-3 font-black uppercase text-[10px] tracking-widest"
                    >
                      Telegram
                    </button>
                  </div>
                </div>
              </div>

              {/* Footer Actions */}
              <div className="mt-10 pt-8 border-t border-slate-800/50 flex flex-col sm:flex-row justify-between items-center gap-6">
                <button
                  onClick={() => handleDeleteOperation(selectedOp.id)}
                  className="flex items-center gap-2 text-rose-500/60 hover:text-rose-500 font-black uppercase text-[10px] tracking-[0.2em] transition-all group"
                >
                  <Trash2 className="w-4 h-4 group-hover:scale-110 transition-transform" />
                  Eliminar Registro
                </button>
                
                <div className="flex w-full sm:w-auto gap-4">
                  <button
                    onClick={() => setShowStatusModal(false)}
                    className="flex-1 sm:flex-none px-8 py-4 text-slate-500 font-black uppercase text-[10px] tracking-[0.2em] hover:text-white transition-all"
                  >
                    Cerrar
                  </button>
                  <button
                    onClick={handleUpdateStatus}
                    disabled={assigning}
                    className="flex-1 sm:flex-none relative px-12 py-4 bg-blue-600 hover:bg-blue-500 text-white font-black uppercase text-[10px] tracking-[0.2em] rounded-2xl transition-all active:scale-95 shadow-2xl shadow-blue-500/20 overflow-hidden group"
                  >
                    <span className={cn("flex items-center gap-3", assigning && "opacity-0")}>
                      Confirmar Cambios
                      <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                    </span>
                    {assigning && (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <RefreshCw className="w-5 h-5 animate-spin" />
                      </div>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Replacement Modal */}
      {showReplacementModal && selectedOp && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/95 backdrop-blur-2xl p-4">
          <div className="bg-[#0a0f1e] border-2 border-amber-500/30 w-full max-w-3xl rounded-[3rem] shadow-[0_0_150px_rgba(245,158,11,0.2)] overflow-hidden animate-in zoom-in duration-500 flex flex-col max-h-[95vh]">
            <div className="p-10 border-b border-slate-800 bg-amber-600/5">
              <div className="flex justify-between items-start">
                <div className="flex items-center gap-6">
                  <div className="w-20 h-20 rounded-[2rem] bg-amber-600/20 border-2 border-amber-500/40 flex items-center justify-center shadow-inner">
                    <Zap className="w-10 h-10 text-amber-500 animate-pulse" />
                  </div>
                  <div>
                    <h3 className="text-4xl font-black text-white tracking-tighter uppercase">Módulo de Reemplazos</h3>
                    <p className="text-amber-500/60 text-base font-bold mt-1 uppercase tracking-widest">Vehículo {selectedOp.vehicle?.numero_interno} reportado como varado</p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowReplacementModal(false)}
                  className="w-14 h-14 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-500 hover:text-white transition-all"
                >
                  <X className="w-8 h-8" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-10 space-y-10 custom-scrollbar">
              {/* Replacement Type */}
              <div className="space-y-6">
                <label className="text-[11px] font-black uppercase tracking-[0.3em] text-slate-500 block">Tipo de Reemplazo</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {[
                    { id: 'single', label: 'Viaje Único', desc: 'Solo este viaje' },
                    { id: 'double', label: 'Viaje Doble', desc: 'Ida y regreso' },
                    { id: 'full', label: 'Tabla Completa', desc: 'Todo el día' }
                  ].map((type) => (
                    <button
                      key={type.id}
                      onClick={() => setReplacementType(type.id as any)}
                      className={cn(
                        "p-6 rounded-3xl border-2 text-left transition-all duration-500 group",
                        replacementType === type.id 
                          ? "bg-amber-600/10 border-amber-500 text-amber-400 shadow-xl shadow-amber-900/20" 
                          : "bg-slate-900/50 border-slate-800 text-slate-600 hover:border-slate-700"
                      )}
                    >
                      <p className="font-black uppercase text-xs tracking-widest mb-1">{type.label}</p>
                      <p className="text-[10px] font-bold opacity-60">{type.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Vehicle Selection */}
              <div className="space-y-6">
                <label className="text-[11px] font-black uppercase tracking-[0.3em] text-slate-500 block">Vehículo de Reemplazo (En Rodamiento)</label>
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-3">
                  {vehicles
                    .filter(v => v.id !== selectedOp.vehicle_id && operations.some(op => op.vehicle_id === v.id))
                    .map(vehicle => (
                    <button
                      key={vehicle.id}
                      onClick={() => setReplacementVehicleId(vehicle.id)}
                      className={cn(
                        "aspect-square rounded-2xl border-2 flex flex-col items-center justify-center transition-all duration-300",
                        replacementVehicleId === vehicle.id 
                          ? "bg-blue-600 border-blue-400 text-white shadow-lg shadow-blue-900/40 scale-110 z-10" 
                          : "bg-slate-900/50 border-slate-800 text-slate-500 hover:border-slate-600 hover:text-slate-300"
                      )}
                    >
                      <span className="text-xl font-black tracking-tighter">{vehicle.numero_interno}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Security Password */}
              <div className="space-y-6">
                <label className="text-[11px] font-black uppercase tracking-[0.3em] text-slate-500 block">Confirmación de Seguridad</label>
                <div className="relative">
                  <ShieldCheck className="absolute left-6 top-1/2 -translate-y-1/2 w-6 h-6 text-amber-500/50" />
                  <input 
                    type="password"
                    placeholder="Ingrese contraseña de autorización..."
                    className="w-full bg-slate-900/50 border-2 border-slate-800 rounded-3xl pl-16 pr-6 py-6 text-white text-xl font-black outline-none focus:border-amber-500/50 transition-all placeholder:text-slate-700 tracking-[0.5em]"
                    value={replacementPassword}
                    onChange={e => setReplacementPassword(e.target.value)}
                  />
                </div>
                <p className="text-[10px] font-bold text-slate-600 uppercase tracking-widest text-center italic">Esta acción requiere privilegios de supervisor</p>
              </div>
            </div>

            <div className="p-10 bg-[#0f172a] border-t border-slate-800 flex gap-4">
              <button
                onClick={() => setShowReplacementModal(false)}
                className="flex-1 py-6 text-slate-500 font-black uppercase text-xs tracking-[0.3em] hover:bg-slate-800 rounded-3xl transition-all"
              >
                Cancelar
              </button>
              <button
                onClick={handleReplacement}
                disabled={assigning || !replacementVehicleId || !replacementPassword}
                className="flex-[2] py-6 bg-amber-600 hover:bg-amber-500 disabled:bg-slate-800 disabled:text-slate-600 text-white font-black uppercase text-xs tracking-[0.3em] rounded-3xl transition-all active:scale-95 shadow-2xl shadow-amber-500/20 flex items-center justify-center gap-4"
              >
                {assigning ? (
                  <RefreshCw className="w-6 h-6 animate-spin" />
                ) : (
                  <>
                    Ejecutar Reemplazo
                    <ChevronRight className="w-6 h-6" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Driver Assignment Modal */}
      {showDriverModal && selectedOp && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-xl animate-in fade-in duration-300">
          <div className="bg-[#0f172a] border border-slate-800 w-full max-w-2xl rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-8 border-b border-slate-800 flex justify-between items-center bg-slate-900/30">
              <div>
                <h2 className="text-2xl font-black text-white tracking-tighter">Asignar Conductor</h2>
                <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mt-1">
                  Operación: {selectedOp.schedule?.hora} • {selectedOp.vehicle?.placa || 'Sin móvil'}
                </p>
              </div>
              <button 
                onClick={() => setShowDriverModal(false)}
                className="w-10 h-10 rounded-xl bg-slate-800 flex items-center justify-center text-slate-400 hover:text-white transition-all"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-8 space-y-6 overflow-y-auto custom-scrollbar">
              {selectedOp && drivers.find(d => d.vehicle_titular_id === selectedOp.vehicle_id && d.isResting) && (
                <div className="bg-rose-500/10 border border-rose-500/20 p-4 rounded-2xl flex items-center gap-3">
                  <AlertCircle className="w-5 h-5 text-rose-500" />
                  <p className="text-xs font-bold text-rose-500 uppercase tracking-widest">
                    El conductor titular está descansando. Por favor asigne un relevante.
                  </p>
                </div>
              )}

              <div className="flex items-center gap-4 bg-slate-900/50 p-4 rounded-2xl border border-slate-800">
                <div className="flex-1 relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input 
                    type="text"
                    placeholder="Buscar por nombre..."
                    className="w-full pl-10 pr-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white text-sm outline-none focus:border-blue-500 transition-all"
                    value={driverSearch}
                    onChange={(e) => setDriverSearch(e.target.value)}
                  />
                </div>
                <div className="flex items-center gap-3 px-4 py-2 bg-slate-950 border border-slate-800 rounded-xl">
                  <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Relevante</span>
                  <button 
                    onClick={() => setIsRelevante(!isRelevante)}
                    className={cn(
                      "w-10 h-5 rounded-full transition-all relative",
                      isRelevante ? "bg-amber-500" : "bg-slate-800"
                    )}
                  >
                    <div className={cn(
                      "absolute top-1 w-3 h-3 rounded-full bg-white transition-all",
                      isRelevante ? "left-6" : "left-1"
                    )} />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3">
                {drivers
                  .filter(d => 
                    d.nombre.toLowerCase().includes(driverSearch.toLowerCase())
                  )
                  .sort((a, b) => {
                    const aIsTitular = a.vehicle_titular_id === selectedOp?.vehicle_id;
                    const bIsTitular = b.vehicle_titular_id === selectedOp?.vehicle_id;
                    if (aIsTitular && !bIsTitular) return -1;
                    if (!aIsTitular && bIsTitular) return 1;
                    
                    if (a.isResting && !b.isResting) return 1;
                    if (!a.isResting && b.isResting) return -1;
                    
                    if (a.tipo === 'RELEVANTE' && b.tipo !== 'RELEVANTE') return -1;
                    if (a.tipo !== 'RELEVANTE' && b.tipo === 'RELEVANTE') return 1;
                    
                    return 0;
                  })
                  .map(driver => {
                    const isTitular = driver.vehicle_titular_id === selectedOp?.vehicle_id;
                    const isResting = driver.isResting;
                    const isRelevanteType = driver.tipo === 'RELEVANTE';
                    const reliefDriver = drivers.find(d => d.id === driver.driver_relevante_id);
                    
                    return (
                      <div key={driver.id} className="space-y-2">
                        <button
                          onClick={() => handleAssignDriver(driver.id!)}
                          disabled={assigning || isResting}
                          className={cn(
                            "w-full flex items-center gap-4 p-4 bg-slate-900/30 border border-slate-800 rounded-2xl hover:bg-slate-800/50 hover:border-slate-700 transition-all text-left group relative overflow-hidden",
                            isTitular && "border-blue-500/30 bg-blue-500/5",
                            isResting && "opacity-50 grayscale cursor-not-allowed",
                            isRelevanteType && !isTitular && "border-amber-500/30 bg-amber-500/5"
                          )}
                        >
                          <div className="absolute top-0 right-0 flex gap-1">
                            {isResting && (
                              <div className="bg-rose-500 text-[8px] font-black text-white px-2 py-0.5 rounded-bl-lg uppercase tracking-tighter">
                                Descansa
                              </div>
                            )}
                            {isTitular && (
                              <div className="bg-blue-500 text-[8px] font-black text-white px-2 py-0.5 rounded-bl-lg uppercase tracking-tighter">
                                Titular
                              </div>
                            )}
                            {isRelevanteType && !isTitular && (
                              <div className="bg-amber-500 text-[8px] font-black text-black px-2 py-0.5 rounded-bl-lg uppercase tracking-tighter">
                                Relevante
                              </div>
                            )}
                          </div>
                          
                          <div className={cn(
                            "w-12 h-12 rounded-xl bg-slate-800 flex items-center justify-center text-slate-500 group-hover:bg-blue-600/20 group-hover:text-blue-400 transition-all",
                            isTitular && "bg-blue-500/20 text-blue-400",
                            isRelevanteType && !isTitular && "bg-amber-500/20 text-amber-400"
                          )}>
                            <User className="w-6 h-6" />
                          </div>
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <p className="text-sm font-black text-white">{driver.nombre}</p>
                              {driver.telegramChatId ? (
                                <span className="bg-emerald-500/20 text-emerald-500 text-[8px] font-black px-1.5 py-0.5 rounded uppercase tracking-wider flex items-center gap-1">
                                  <MessageSquare className="w-2 h-2" />
                                  Telegram Listo
                                </span>
                              ) : (
                                <span className="bg-slate-500/20 text-slate-500 text-[8px] font-black px-1.5 py-0.5 rounded uppercase tracking-wider">
                                  Sin Telegram
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">CC: {driver.cedula}</p>
                          </div>
                          <div className="text-right">
                            <span className="text-[10px] font-black text-blue-500 uppercase tracking-widest opacity-0 group-hover:opacity-100 transition-all">
                              {isResting ? 'No Disponible' : 'Seleccionar'}
                            </span>
                          </div>
                        </button>
                        
                        {reliefDriver && (
                          <button
                            onClick={() => handleAssignDriver(reliefDriver.id!, true)}
                            disabled={assigning || reliefDriver.isResting}
                            className={cn(
                              "ml-8 w-[calc(100%-2rem)] flex items-center gap-3 p-2 bg-amber-500/5 border border-amber-500/20 rounded-xl hover:bg-amber-500/10 transition-all text-left group",
                              reliefDriver.isResting && "opacity-50 grayscale cursor-not-allowed"
                            )}
                          >
                            <div className="w-8 h-8 rounded-lg bg-amber-500/20 flex items-center justify-center text-amber-500">
                              <UserCheck className="w-4 h-4" />
                            </div>
                            <div className="flex-1">
                              <div className="flex items-center gap-2">
                                <p className="text-[10px] font-black text-white leading-tight">Asignar Relevante: {reliefDriver.nombre}</p>
                                {reliefDriver.isResting && (
                                  <span className="bg-rose-500 text-[6px] font-black text-white px-1 py-0.5 rounded uppercase tracking-tighter">Descansa</span>
                                )}
                              </div>
                              <p className="text-[8px] font-bold text-amber-500/70 uppercase tracking-tighter">Sustituto de {driver.nombre}</p>
                            </div>
                          </button>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* History Modal */}
      {showHistoryModal && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/90 backdrop-blur-md p-4">
          <div className="bg-[#0f172a] border border-slate-800 w-full max-w-4xl max-h-[90vh] rounded-[2.5rem] shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in duration-300">
            <div className="p-8 border-b border-slate-800 flex items-center justify-between bg-slate-900/50">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/20 flex items-center justify-center border border-amber-500/30">
                  <History className="w-6 h-6 text-amber-500" />
                </div>
                <div>
                  <h2 className="text-2xl font-black text-white tracking-tight">Historial de Rodamiento</h2>
                  <div className="flex items-center gap-2 mt-1">
                    <CalendarIcon className="w-3 h-3 text-blue-400" />
                    <input 
                      type="date"
                      className="bg-transparent border-none text-slate-400 text-[10px] font-black uppercase tracking-widest outline-none cursor-pointer hover:text-blue-400 transition-colors [color-scheme:dark]"
                      value={currentDate}
                      onChange={(e) => setCurrentDate(e.target.value)}
                    />
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <button 
                  onClick={historyTab === 'novedades' ? exportAllNovedadesToExcel : exportAllSnapshotsToExcel}
                  className="hidden sm:flex items-center gap-2 px-4 py-2 bg-emerald-600/20 text-emerald-400 rounded-xl border border-emerald-500/30 hover:bg-emerald-600/30 transition-all text-xs font-black"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>DESCARGAR TODO EL DÍA</span>
                </button>
                <div className="flex bg-slate-800/50 p-1 rounded-xl border border-slate-700">
                  <button 
                    onClick={() => { setHistoryTab('novedades'); setSelectedSnapshot(null); }}
                    className={cn(
                      "px-4 py-2 rounded-lg text-xs font-black transition-all",
                      historyTab === 'novedades' ? "bg-blue-600 text-white shadow-lg" : "text-slate-400 hover:text-white"
                    )}
                  >
                    NOVEDADES
                  </button>
                  <button 
                    onClick={() => setHistoryTab('snapshots')}
                    className={cn(
                      "px-4 py-2 rounded-lg text-xs font-black transition-all",
                      historyTab === 'snapshots' ? "bg-blue-600 text-white shadow-lg" : "text-slate-400 hover:text-white"
                    )}
                  >
                    RODAMIENTOS GUARDADOS
                  </button>
                </div>
                <button 
                  onClick={() => { setShowHistoryModal(false); setSelectedSnapshot(null); }}
                  className="w-10 h-10 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition-all"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-hidden flex">
              {/* List Side */}
              <div className={cn(
                "flex-1 overflow-y-auto p-8 custom-scrollbar space-y-4",
                selectedSnapshot ? "hidden lg:block lg:w-1/3 border-r border-slate-800" : "w-full"
              )}>
                {historyTab === 'novedades' ? (
                  historyNovedades.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 text-slate-500">
                      <History className="w-12 h-12 mb-4 opacity-20" />
                      <p className="text-sm font-bold">No hay novedades registradas para este día</p>
                    </div>
                  ) : (
                    historyNovedades.map((novedad, idx) => (
                      <div key={novedad.id} className="relative pl-8 pb-8 last:pb-0">
                        {idx !== historyNovedades.length - 1 && (
                          <div className="absolute left-[11px] top-6 bottom-0 w-0.5 bg-slate-800" />
                        )}
                        <div className={cn(
                          "absolute left-0 top-1.5 w-6 h-6 rounded-full border-4 border-[#0f172a] flex items-center justify-center z-10",
                          novedad.tipo === 'CONDUCTOR' ? 'bg-blue-500' :
                          novedad.tipo === 'ASIGNACION' ? 'bg-emerald-500' :
                          novedad.tipo === 'CAMBIO_ESTADO' ? 'bg-amber-500' :
                          novedad.tipo === 'ELIMINACION' ? 'bg-rose-500' : 'bg-slate-500'
                        )}>
                          {novedad.tipo === 'CONDUCTOR' ? <User className="w-2.5 h-2.5 text-white" /> :
                           novedad.tipo === 'ASIGNACION' ? <Bus className="w-2.5 h-2.5 text-white" /> :
                           novedad.tipo === 'CAMBIO_ESTADO' ? <Zap className="w-2.5 h-2.5 text-white" /> :
                           novedad.tipo === 'ELIMINACION' ? <Trash2 className="w-2.5 h-2.5 text-white" /> :
                           <MessageSquare className="w-2.5 h-2.5 text-white" />}
                        </div>
                        
                        <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-4 hover:border-slate-700 transition-all">
                          <div className="flex items-center justify-between mb-2">
                            <span className={cn(
                              "text-[10px] font-black px-2 py-0.5 rounded-md uppercase tracking-widest",
                              novedad.tipo === 'CONDUCTOR' ? 'bg-blue-500/10 text-blue-400' :
                              novedad.tipo === 'ASIGNACION' ? 'bg-emerald-500/10 text-emerald-400' :
                              novedad.tipo === 'CAMBIO_ESTADO' ? 'bg-amber-500/10 text-amber-400' :
                              novedad.tipo === 'ELIMINACION' ? 'bg-rose-500/10 text-rose-400' :
                              'bg-slate-500/10 text-slate-400'
                            )}>
                              {novedad.tipo}
                            </span>
                            <span className="text-[10px] font-mono text-slate-500 bg-slate-950 px-2 py-0.5 rounded border border-slate-800">
                              {novedad.hora}
                            </span>
                          </div>
                          <p className="text-sm text-slate-200 font-medium leading-relaxed">{novedad.descripcion}</p>
                          <div className="mt-3 pt-3 border-t border-slate-800 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <div className="w-5 h-5 rounded-full bg-slate-800 flex items-center justify-center">
                                <User className="w-3 h-3 text-slate-500" />
                              </div>
                              <span className="text-[10px] font-bold text-slate-400">{novedad.usuario_nombre}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))
                  )
                ) : (
                  historySnapshots.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 text-slate-500">
                      <CalendarIcon className="w-12 h-12 mb-4 opacity-20" />
                      <p className="text-sm font-bold">No hay rodamientos guardados para este día</p>
                    </div>
                  ) : (
                    historySnapshots.map((snapshot) => (
                      <button 
                        key={snapshot.id}
                        onClick={() => setSelectedSnapshot(snapshot)}
                        className={cn(
                          "w-full text-left p-6 rounded-3xl border transition-all group",
                          selectedSnapshot?.id === snapshot.id 
                            ? "bg-blue-600 border-blue-500 shadow-xl shadow-blue-900/40" 
                            : "bg-slate-900/50 border-slate-800 hover:border-slate-700"
                        )}
                      >
                        <div className="flex items-center justify-between mb-4">
                          <div className="flex items-center gap-3">
                            <div className={cn(
                              "w-10 h-10 rounded-2xl flex items-center justify-center border transition-all",
                              selectedSnapshot?.id === snapshot.id ? "bg-white/20 border-white/30" : "bg-slate-800 border-slate-700"
                            )}>
                              <CalendarIcon className={cn("w-5 h-5", selectedSnapshot?.id === snapshot.id ? "text-white" : "text-blue-400")} />
                            </div>
                            <div>
                              <p className={cn("text-xs font-black uppercase tracking-widest", selectedSnapshot?.id === snapshot.id ? "text-blue-100" : "text-slate-500")}>Cargado a las</p>
                              <p className={cn("text-lg font-black", selectedSnapshot?.id === snapshot.id ? "text-white" : "text-white")}>{format(new Date(snapshot.timestamp), 'HH:mm:ss')}</p>
                            </div>
                          </div>
                          <ChevronRight className={cn("w-5 h-5 transition-all", selectedSnapshot?.id === snapshot.id ? "text-white translate-x-1" : "text-slate-600 group-hover:text-slate-400")} />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div className={cn("p-3 rounded-2xl border", selectedSnapshot?.id === snapshot.id ? "bg-white/10 border-white/10" : "bg-slate-950/50 border-slate-800")}>
                            <p className={cn("text-[10px] font-black uppercase tracking-tighter mb-1", selectedSnapshot?.id === snapshot.id ? "text-blue-200" : "text-slate-500")}>Vehículos</p>
                            <p className={cn("text-sm font-black", selectedSnapshot?.id === snapshot.id ? "text-white" : "text-white")}>{snapshot.total_vehiculos}</p>
                          </div>
                          <div className={cn("p-3 rounded-2xl border", selectedSnapshot?.id === snapshot.id ? "bg-white/10 border-white/10" : "bg-slate-950/50 border-slate-800")}>
                            <p className={cn("text-[10px] font-black uppercase tracking-tighter mb-1", selectedSnapshot?.id === snapshot.id ? "text-blue-200" : "text-slate-500")}>Tablas</p>
                            <p className={cn("text-sm font-black", selectedSnapshot?.id === snapshot.id ? "text-white" : "text-white")}>{snapshot.total_tablas}</p>
                          </div>
                        </div>
                        <div className="mt-4 flex items-center gap-2">
                          <User className={cn("w-3 h-3", selectedSnapshot?.id === snapshot.id ? "text-blue-200" : "text-slate-500")} />
                          <span className={cn("text-[10px] font-bold", selectedSnapshot?.id === snapshot.id ? "text-blue-100" : "text-slate-400")}>{snapshot.usuario_nombre}</span>
                        </div>
                      </button>
                    ))
                  )
                )}
              </div>

              {/* Detail Side */}
              {selectedSnapshot && (
                <div className="flex-1 bg-slate-950/50 flex flex-col animate-in slide-in-from-right duration-300">
                  <div className="p-6 border-b border-slate-800 bg-slate-900/30 flex items-center justify-between">
                    <div>
                      <h3 className="text-lg font-black text-white">Detalle del Rodamiento</h3>
                      <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">Cargado a las {format(new Date(selectedSnapshot.timestamp), 'HH:mm:ss')}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button 
                        onClick={() => exportToExcel(selectedSnapshot)}
                        className="p-2 bg-emerald-600/20 text-emerald-400 rounded-xl border border-emerald-500/30 hover:bg-emerald-600/30 transition-all flex items-center gap-2 text-xs font-black"
                      >
                        <FileSpreadsheet className="w-4 h-4" />
                        <span>EXCEL</span>
                      </button>
                      <button 
                        onClick={() => setSelectedSnapshot(null)}
                        className="lg:hidden p-2 text-slate-400 hover:text-white"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>
                  </div>
                  <div className="flex-1 overflow-auto custom-scrollbar">
                    <table className="w-full text-left border-collapse">
                      <thead className="sticky top-0 z-20 bg-slate-900 shadow-md">
                        <tr>
                          <th className="px-4 py-3 text-[10px] font-black text-slate-400 uppercase border-b border-slate-800">Móvil</th>
                          <th className="px-4 py-3 text-[10px] font-black text-slate-400 uppercase border-b border-slate-800">Hora</th>
                          <th className="px-4 py-3 text-[10px] font-black text-slate-400 uppercase border-b border-slate-800">Ruta</th>
                          <th className="px-4 py-3 text-[10px] font-black text-slate-400 uppercase border-b border-slate-800">Conductor</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedSnapshot.operaciones.sort((a, b) => (a.schedule?.hora || '').localeCompare(b.schedule?.hora || '')).map((op, idx) => (
                          <tr key={idx} className="border-b border-slate-800/50 hover:bg-white/5 transition-all">
                            <td className="px-4 py-3">
                              <span className={cn(
                                "font-black px-2 py-1 rounded-lg border",
                                isWildcard(op.vehicle?.numero_interno) 
                                  ? "text-[8px] text-amber-500 bg-amber-500/10 border-amber-500/20" 
                                  : "text-xs text-blue-400 bg-blue-400/10 border-blue-400/20"
                              )}>
                                {isWildcard(op.vehicle?.numero_interno) ? 'FALTA VEHÍCULO' : op.vehicle?.numero_interno}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-xs font-mono text-white">{op.schedule?.hora}</td>
                            <td className="px-4 py-3">
                              <p className="text-[10px] font-black text-white uppercase leading-tight">{op.schedule?.origen} - {op.schedule?.destino}</p>
                              <p className="text-[8px] font-bold text-slate-500 uppercase">{op.schedule?.via}</p>
                            </td>
                            <td className="px-4 py-3">
                              <p className="text-[10px] font-bold text-slate-300">{op.responsable_nombre || 'Sin asignar'}</p>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Missing Schedules Modal */}
      {showMissingModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-md p-4">
          <div className="bg-[#0f172a] border border-slate-800 w-full max-w-4xl max-h-[85vh] rounded-[2.5rem] shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in duration-300">
            <div className="p-8 border-b border-slate-800 flex flex-col bg-slate-900/50 gap-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-rose-500/20 flex items-center justify-center border border-rose-500/30">
                    <Clock className="w-6 h-6 text-rose-500" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-black text-white tracking-tight uppercase">Horarios Faltantes</h2>
                    <p className="text-slate-500 text-[10px] font-bold uppercase tracking-widest mt-1">
                      {missingSchedules.length} horarios pendientes por asignar para el {currentDate}
                    </p>
                  </div>
                </div>
                <button 
                  onClick={() => { 
                    setShowMissingModal(false); 
                    setMissingSearchTerm(''); 
                    setMissingOriginFilter('');
                    setMissingDestinoFilter('');
                  }}
                  className="w-10 h-10 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition-all shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="relative group">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-focus-within:text-blue-400 transition-colors" />
                  <input 
                    type="text"
                    placeholder="Hora o Tabla..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-12 pr-4 py-3 text-sm text-white outline-none focus:border-blue-500/50 transition-all"
                    value={missingSearchTerm}
                    onChange={(e) => setMissingSearchTerm(e.target.value)}
                  />
                </div>
                <div className="relative group">
                  <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-focus-within:text-emerald-400 transition-colors" />
                  <input 
                    type="text"
                    placeholder="Origen..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-12 pr-4 py-3 text-sm text-white outline-none focus:border-emerald-500/50 transition-all"
                    value={missingOriginFilter}
                    onChange={(e) => setMissingOriginFilter(e.target.value)}
                  />
                </div>
                <div className="relative group">
                  <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-focus-within:text-amber-400 transition-colors" />
                  <input 
                    type="text"
                    placeholder="Destino..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-12 pr-4 py-3 text-sm text-white outline-none focus:border-amber-500/50 transition-all"
                    value={missingDestinoFilter}
                    onChange={(e) => setMissingDestinoFilter(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-8 custom-scrollbar">
              {missingSchedules.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-slate-500">
                  <CheckCircle2 className="w-16 h-16 mb-4 text-emerald-500 opacity-50" />
                  <h3 className="text-xl font-black text-white uppercase">¡Todo al día!</h3>
                  <p className="text-sm font-bold mt-2">Todos los horarios han sido asignados correctamente.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {missingSchedules.map((schedule) => {
                    const table = tables.find(t => t.id === schedule.table_id);
                    return (
                      <div 
                        key={schedule.id}
                        className="p-4 bg-slate-900/50 border border-slate-800 rounded-2xl hover:border-slate-700 transition-all group"
                      >
                        <div className="flex items-center justify-between mb-3">
                          <span className="text-lg font-black text-white font-mono">{schedule.hora}</span>
                          <span className={cn(
                            "text-[10px] font-black px-2 py-1 rounded uppercase tracking-widest",
                            getTableBadgeStyle(table?.descripcion || '')
                          )}>
                            Tabla {table?.numero_tabla || 'S/T'}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 text-slate-400">
                          <div className="flex-1">
                            <p className="text-[10px] font-black uppercase tracking-tighter text-slate-500">Ruta</p>
                            <p className="text-xs font-bold text-slate-200">{schedule.origen} → {schedule.destino}</p>
                          </div>
                          {schedule.via && (
                            <div className="flex-1 border-l border-slate-800 pl-3">
                              <p className="text-[10px] font-black uppercase tracking-tighter text-slate-500">Vía</p>
                              <p className="text-xs font-bold text-slate-400 italic">{schedule.via}</p>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="p-6 bg-slate-900/50 border-t border-slate-800 flex justify-end">
              <button
                onClick={() => {
                  setShowMissingModal(false);
                  setShowAssignModal(true);
                }}
                className="px-8 py-3 bg-blue-600 hover:bg-blue-500 text-white font-black uppercase text-[10px] tracking-[0.2em] rounded-xl transition-all active:scale-95 shadow-lg shadow-blue-900/20 flex items-center gap-2"
              >
                Ir a Asignar
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Operation Confirmation Modal */}
      {deleteOpConfirm && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-sm rounded-3xl shadow-2xl p-8 animate-in zoom-in duration-200">
            <div className="flex flex-col items-center text-center">
              <div className="w-16 h-16 bg-rose-500/10 rounded-full flex items-center justify-center mb-4 border border-rose-500/20">
                <AlertTriangle className="w-8 h-8 text-rose-500" />
              </div>
              <h3 className="text-xl font-black text-white mb-2">¿Eliminar Rodamiento?</h3>
              <p className="text-slate-400 text-sm mb-8">
                ¿Está seguro de eliminar este viaje del rodamiento? Esta acción no se puede deshacer.
              </p>
              <div className="flex gap-3 w-full">
                <button 
                  onClick={() => setDeleteOpConfirm(null)}
                  className="flex-1 py-3 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl transition-all"
                >
                  Cancelar
                </button>
                <button 
                  onClick={() => {
                    executeDeleteOperation(deleteOpConfirm);
                    setDeleteOpConfirm(null);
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

      <QuickActionModal
        isOpen={showQuickActionModal}
        onClose={() => setShowQuickActionModal(false)}
        drivers={drivers}
        vehicles={vehicles}
        selectedDate={selectedDate}
        onRefresh={refreshOperations}
        onSave={async (opData, actionType) => {
          try {
            const docRef = await firestoreService.createDailyOperation({
              ...opData,
              responsible_email: profile?.email || ''
            } as DailyOperation);

            if (actionType && docRef) {
              const vehicle = vehicles.find(v => v.id === opData.vehicle_id);
              const driver = drivers.find(d => d.id === opData.driver_id);
              
              // Register scoring event for Salida Tarde directly
              if (actionType === 'SALIDA_TARDE' && opData.driver_id && driver) {
                await scoringService.addManualEvent(
                  opData.driver_id,
                  driver.nombre,
                  'SALIDA_TARDE',
                  `Salida tarde reportada vía Acción Rápida. Hora: ${opData.new_time}. Obs: ${opData.observations}`,
                  profile?.nombre || 'Sistema'
                );
              }

              await firestoreService.createNovedad({
                fecha: format(new Date(), 'yyyy-MM-dd'),
                hora: format(new Date(), 'HH:mm'),
                tipo: 'OTRO',
                descripcion: `<b>ACCIÓN RÁPIDA: ${actionType}</b>\n` +
                  `🚍 <b>Móvil:</b> ${vehicle?.numero_interno}\n` +
                  `👤 <b>Conductor:</b> ${driver?.nombre || 'N/A'}\n` +
                  `📝 <b>Detalles:</b> ${opData.observations}`,
                usuario_id: profile?.id || 'unknown',
                usuario_nombre: profile?.nombre || 'Sistema',
                operacion_id: docRef.id
              });
            }
          } catch (error) {
            console.error(error);
            throw error;
          }
        }}
      />

      {/* Floating Selection Bar for Replacement */}
      {bulkMode === 'replacement' && selectedOpsForReplacement.length > 0 && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-[120] animate-in slide-in-from-bottom-10 duration-500">
          <div className="bg-slate-900 border border-blue-500/50 rounded-2xl px-6 py-4 shadow-2xl flex items-center gap-6 backdrop-blur-xl">
            <div className="flex items-center gap-3 pr-6 border-r border-slate-800">
              <div className="w-8 h-8 rounded-lg bg-blue-500 flex items-center justify-center text-white font-black text-sm">
                {selectedOpsForReplacement.length}
              </div>
              <span className="text-xs font-black text-white uppercase tracking-widest">Viajes Seleccionados</span>
            </div>
            <div className="flex items-center gap-3">
              <button 
                onClick={() => setShowMultiReplacementModal(true)}
                className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all active:scale-95 flex items-center gap-2"
              >
                <ArrowRightLeft className="w-4 h-4" />
                Reemplazo Múltiple
              </button>
              <button 
                onClick={cancelBulkMode}
                className="text-slate-500 hover:text-white text-[10px] font-black uppercase tracking-widest transition-all"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Selection Bar for Status */}
      {bulkMode === 'status' && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-[120] animate-in slide-in-from-bottom-10 duration-300">
          <div className="bg-slate-900 border border-amber-500/50 rounded-2xl px-6 py-4 shadow-2xl flex items-center gap-4 flex-wrap justify-center">

            <div className="flex items-center gap-2">
              <div className={cn(
                "w-8 h-8 rounded-lg flex items-center justify-center text-white font-black text-sm",
                selectedOpsForStatus.length > 0 ? "bg-amber-500" : "bg-slate-700"
              )}>
                {selectedOpsForStatus.length > 0 ? selectedOpsForStatus.length : '?'}
              </div>
              <span className="text-xs font-black text-white uppercase tracking-widest">
                {selectedOpsForStatus.length === 0
                  ? 'Selecciona turnos en la tabla'
                  : `${selectedOpsForStatus.length} seleccionados`}
              </span>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => setBulkStatus('RETRASADO')}
                className={cn(
                  "px-4 py-2 rounded-xl text-xs font-black uppercase border transition-all flex items-center gap-2",
                  bulkStatus === 'RETRASADO' ? "bg-amber-500 border-amber-400 text-white" : "border-slate-700 text-slate-400 hover:border-slate-500"
                )}
              >
                <Clock className="w-4 h-4" />
                Retrasado
              </button>
              <button
                onClick={() => setBulkStatus('ADELANTADO')}
                className={cn(
                  "px-4 py-2 rounded-xl text-xs font-black uppercase border transition-all flex items-center gap-2",
                  bulkStatus === 'ADELANTADO' ? "bg-sky-500 border-sky-400 text-white" : "border-slate-700 text-slate-400 hover:border-slate-500"
                )}
              >
                <Zap className="w-4 h-4" />
                Adelantado
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setBulkMinutes(prev => Math.max(1, prev - 1))}
                className="w-8 h-8 rounded-lg border border-slate-700 text-slate-400 hover:text-white hover:border-slate-500 transition-all font-black text-lg flex items-center justify-center"
              >−</button>
              <input
                type="number"
                value={bulkMinutes}
                onChange={(e) => setBulkMinutes(Math.max(1, Math.min(120, parseInt(e.target.value) || 1)))}
                min={1}
                max={120}
                className="w-16 bg-slate-800 border border-slate-700 rounded-xl px-2 py-2 text-white font-black text-sm text-center outline-none focus:border-amber-500 transition-all"
                style={{ colorScheme: 'dark' }}
              />
              <button
                onClick={() => setBulkMinutes(prev => Math.min(120, prev + 1))}
                className="w-8 h-8 rounded-lg border border-slate-700 text-slate-400 hover:text-white hover:border-slate-500 transition-all font-black text-lg flex items-center justify-center"
              >+</button>
              <span className="text-xs text-slate-400 font-bold">min</span>
            </div>

            <button
              onClick={handleBulkStatusChange}
              disabled={selectedOpsForStatus.length === 0}
              className="bg-amber-600 hover:bg-amber-500 disabled:opacity-40 disabled:cursor-not-allowed text-white px-6 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all active:scale-95 flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              Aplicar
            </button>

            <button
              onClick={() => { setBulkMode(null); setSelectedOpsForStatus([]); }}
              className="text-slate-500 hover:text-white transition-all"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* Multi-Replacement Modal */}
      {showMultiReplacementModal && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/90 backdrop-blur-md p-4">
          <div className="bg-[#0f172a] border border-slate-800 w-full max-w-md rounded-[2.5rem] shadow-2xl overflow-hidden animate-in zoom-in duration-300">
            <div className="p-6 border-b border-slate-800 bg-slate-900/50 flex justify-between items-center">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-blue-500/20 border border-blue-500/30 flex items-center justify-center">
                  <ArrowRightLeft className="w-5 h-5 text-blue-400" />
                </div>
                <h3 className="text-lg font-black text-white uppercase tracking-tighter">Reemplazo Múltiple</h3>
              </div>
              <button onClick={() => setShowMultiReplacementModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-8 space-y-6">
              <div>
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2 block">Vehículo de Reemplazo</label>
                <select
                  value={replacementVehicleId}
                  onChange={(e) => setReplacementVehicleId(e.target.value)}
                  className="w-full bg-slate-900 border-2 border-slate-800 rounded-xl px-4 py-3 text-white font-bold outline-none focus:border-blue-500/50 transition-all"
                  style={{ colorScheme: 'dark' }}
                >
                  <option value="" style={{ backgroundColor: '#0f172a', color: 'slate-400' }}>Seleccionar Móvil...</option>
                  {vehicles.sort((a, b) => (a.numero_interno || '').localeCompare(b.numero_interno || '')).map(v => (
                    <option 
                      key={v.id} 
                      value={v.id}
                      disabled={v.status === 'TALLER'}
                      style={{ backgroundColor: '#0f172a', color: v.status === 'TALLER' ? '#ef4444' : 'white' }}
                    >
                      {v.numero_interno} {v.status === 'TALLER' ? '(EN TALLER)' : `(${v.placa})`}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2 block">Conductor (Opcional)</label>
                <select
                  value={replacementDriverId}
                  onChange={(e) => setReplacementDriverId(e.target.value)}
                  className="w-full bg-slate-900 border-2 border-slate-800 rounded-xl px-4 py-3 text-white font-bold outline-none focus:border-blue-500/50 transition-all"
                  style={{ colorScheme: 'dark' }}
                >
                  <option value="" style={{ backgroundColor: '#0f172a', color: 'slate-400' }}>Mantener actual...</option>
                  {drivers.sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '')).map(d => (
                    <option key={d.id} value={d.id} style={{ backgroundColor: '#0f172a', color: 'white' }}>{d.nombre}</option>
                  ))}
                </select>
              </div>
              <button 
                onClick={handleMultiReplacement}
                disabled={assigning || !replacementVehicleId}
                className="w-full bg-blue-600 hover:bg-blue-500 text-white py-4 rounded-2xl font-black uppercase tracking-widest text-xs transition-all active:scale-95 disabled:opacity-50"
              >
                {assigning ? <RefreshCw className="w-5 h-5 animate-spin mx-auto" /> : 'Confirmar Reemplazo'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Status Modal removed */}
    </div>
  );
};
