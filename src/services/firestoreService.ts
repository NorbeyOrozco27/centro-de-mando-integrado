import { 
  collection, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  getDoc,
  getDocs, 
  query, 
  where, 
  Timestamp,
  setDoc
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { DailyOperation, Vehicle, Driver, ScheduleEntry, ScheduleTable, Novedad, RodamientoSnapshot, LeaveRequest, TallerRegistro, Rotation, RotationTemplate } from '../types';

export const firestoreService = {
  // Vehicles
  getVehicles: async () => {
    try {
      const snapshot = await getDocs(collection(db, 'vehicles'));
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Vehicle));
    } catch (error) {
      console.error('Error listing vehicles:', error);
      return [];
    }
  },

  createVehicle: async (vehicle: Omit<Vehicle, 'id'>) => {
    try {
      const docRef = await addDoc(collection(db, 'vehicles'), vehicle);
      return docRef.id;
    } catch (error) {
      console.error('Error creating vehicle:', error);
    }
  },

  updateVehicle: async (id: string, vehicle: Partial<Vehicle>) => {
    try {
      const vehicleRef = doc(db, 'vehicles', id);
      await updateDoc(vehicleRef, vehicle);
    } catch (error) {
      console.error('Error updating vehicle:', error);
    }
  },

  deleteVehicle: async (id: string) => {
    try {
      await deleteDoc(doc(db, 'vehicles', id));
    } catch (error) {
      console.error('Error deleting vehicle:', error);
    }
  },

  // Tables
  getTables: async () => {
    try {
      const snapshot = await getDocs(collection(db, 'tables'));
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ScheduleTable));
    } catch (error) {
      console.error('Error listing tables:', error);
      return [];
    }
  },

  createTable: async (table: Omit<ScheduleTable, 'id'>) => {
    try {
      const docRef = await addDoc(collection(db, 'tables'), table);
      return docRef.id;
    } catch (error) {
      console.error('Error creating table:', error);
    }
  },

  updateTable: async (id: string, table: Partial<ScheduleTable>) => {
    try {
      const tableRef = doc(db, 'tables', id);
      await updateDoc(tableRef, table);
    } catch (error) {
      console.error('Error updating table:', error);
    }
  },

  deleteTable: async (id: string) => {
    try {
      await deleteDoc(doc(db, 'tables', id));
    } catch (error) {
      console.error('Error deleting table:', error);
    }
  },

  // Schedules
  getSchedules: async (tableId: string) => {
    try {
      const q = query(collection(db, 'schedules'), where('table_id', '==', tableId));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ScheduleEntry));
    } catch (error) {
      console.error('Error listing schedules:', error);
      return [];
    }
  },

  getAllSchedules: async () => {
    try {
      const snapshot = await getDocs(collection(db, 'schedules'));
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ScheduleEntry));
    } catch (error) {
      console.error('Error listing all schedules:', error);
      return [];
    }
  },

  createSchedule: async (schedule: ScheduleEntry) => {
    try {
      const docRef = await addDoc(collection(db, 'schedules'), schedule);
      return docRef.id;
    } catch (error) {
      console.error('Error creating schedule:', error);
    }
  },

  deleteSchedule: async (id: string) => {
    try {
      await deleteDoc(doc(db, 'schedules', id));
    } catch (error) {
      console.error('Error deleting schedule:', error);
    }
  },

  updateSchedule: async (id: string, schedule: Partial<ScheduleEntry>) => {
    try {
      const scheduleRef = doc(db, 'schedules', id);
      await updateDoc(scheduleRef, schedule);
    } catch (error) {
      console.error('Error updating schedule:', error);
    }
  },

  // Daily Operations
  getDailyOperations: async (fecha: string) => {
    try {
      const q = query(collection(db, 'daily_operations'), where('fecha', '==', fecha));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as DailyOperation));
    } catch (error) {
      console.error('Error listing daily operations:', error);
      return [];
    }
  },

  getAllDailyOperations: async () => {
    try {
      const snapshot = await getDocs(collection(db, 'daily_operations'));
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as DailyOperation));
    } catch (error) {
      console.error('Error listing all daily operations:', error);
      return [];
    }
  },

  getDailyOperationsEnriched: async (fecha: string) => {
    try {
      const q = query(collection(db, 'daily_operations'), where('fecha', '==', fecha));
      const snapshot = await getDocs(q);
      
      const ops = await Promise.all(snapshot.docs.map(async (operationDoc) => {
        const op = operationDoc.data() as DailyOperation;
        
        // Fetch related data in parallel for each operation
        const [vehicleDoc, scheduleDoc] = await Promise.all([
          op.vehicle_id ? getDoc(doc(db, 'vehicles', op.vehicle_id)) : Promise.resolve(null),
          op.schedule_id ? getDoc(doc(db, 'schedules', op.schedule_id)) : Promise.resolve(null)
        ]);
        
        const vehicle = (vehicleDoc && 'exists' in vehicleDoc && vehicleDoc.exists()) ? vehicleDoc.data() as Vehicle : null;
        const schedule = (scheduleDoc && 'exists' in scheduleDoc && scheduleDoc.exists()) ? scheduleDoc.data() as ScheduleEntry : null;
        
        let table = null;
        if (schedule?.table_id) {
          const tableDoc = await getDoc(doc(db, 'tables', schedule.table_id));
          table = tableDoc.exists() ? tableDoc.data() as ScheduleTable : null;
        }

        return {
          id: operationDoc.id,
          ...op,
          vehicle_numero: vehicle?.numero_interno || 'N/A',
          vehicle_placa: vehicle?.placa || 'N/A',
          hora: schedule?.hora || 'N/A',
          origen: schedule?.origen || 'N/A',
          destino: schedule?.destino || 'N/A',
          via: schedule?.via || 'N/A',
          tabla_descripcion: table?.descripcion || 'N/A'
        };
      }));
      
      return ops;
    } catch (error) {
      console.error('Error listing enriched daily operations:', error);
      return [];
    }
  },

  createDailyOperation: async (op: Omit<DailyOperation, 'id' | 'created_at'>) => {
    try {
      // Clean up undefined fields to avoid Firestore errors
      const cleanedOp = Object.fromEntries(
        Object.entries(op).filter(([_, v]) => v !== undefined)
      );

      return await addDoc(collection(db, 'daily_operations'), {
        ...cleanedOp,
        created_at: Timestamp.now().toDate().toISOString()
      });
    } catch (error) {
      console.error('Error creating daily operation:', error);
    }
  },

  updateOperationStatus: async (opId: string, status: string, observations?: string, newTime?: string, noAfectaPuntaje?: boolean) => {
    try {
      const opRef = doc(db, 'daily_operations', opId);
      await updateDoc(opRef, { 
        status, 
        observations: observations || null,
        new_time: newTime || null,
        no_afecta_puntaje: noAfectaPuntaje !== undefined ? noAfectaPuntaje : null
      });
    } catch (error) {
      console.error('Error updating operation status:', error);
    }
  },

  deleteOperation: async (opId: string) => {
    try {
      const opRef = doc(db, 'daily_operations', opId);
      await deleteDoc(opRef);
    } catch (error) {
      console.error('Error deleting operation:', error);
    }
  },

  assignDriverToOperation: async (opId: string, driverId: string, driverName: string, isRelevante: boolean = false) => {
    try {
      const opRef = doc(db, 'daily_operations', opId);
      await updateDoc(opRef, { 
        driver_id: driverId || null,
        responsable_nombre: driverName || null,
        is_relevante: isRelevante
      });
    } catch (error) {
      console.error('Error assigning driver to operation:', error);
    }
  },

  getOperationsByDriver: async (driverId: string, date: string) => {
    const q = query(
      collection(db, 'daily_operations'), 
      where('driver_id', '==', driverId),
      where('fecha', '==', date)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as DailyOperation));
  },

  getOperationsByVehicle: async (vehicleId: string, date: string) => {
    const q = query(
      collection(db, 'daily_operations'),
      where('vehicle_id', '==', vehicleId),
      where('fecha', '==', date)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as DailyOperation));
  },

  isWildcard: (num: string | undefined) => {
    if (!num) return true;
    const wildcards = ['0', '1111', '3333', '222', '2222', '333', '444', '4444', '555', '5555', '666', '6666', '777', '7777', '888', '8888', '999', '9999'];
    return wildcards.includes(num);
  },

  getOperationsByTable: async (tableId: string, date: string) => {
    try {
      // First get schedules for this table
      const schedulesSnapshot = await getDocs(query(collection(db, 'schedules'), where('table_id', '==', tableId)));
      const scheduleIds = schedulesSnapshot.docs.map(d => d.id);
      
      if (scheduleIds.length === 0) return [];

      // Then get operations for these schedules
      const q = query(
        collection(db, 'daily_operations'),
        where('fecha', '==', date),
        where('schedule_id', 'in', scheduleIds)
      );
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as DailyOperation));
    } catch (error) {
      console.error('Error listing operations by table:', error);
      return [];
    }
  },

  assignVehicleToTable: async (vehicleId: string, tableId: string, date: string, responsibleEmail: string, cachedVehicles?: Vehicle[], cachedDrivers?: Driver[]) => {
    // 1. Delete existing operations for this TABLE and date (CLEAN PREVIOUS VEHICLE FROM THIS TABLE)
    const existingTableOps = await firestoreService.getOperationsByTable(tableId, date);
    if (existingTableOps.length > 0) {
      const deletePromises = existingTableOps.map(op => deleteDoc(doc(db, 'daily_operations', op.id!)));
      await Promise.all(deletePromises);
    }

    // 2. Delete existing operations for this VEHICLE and date (ONLY IF NOT WILDCARD)
    // To prevent a vehicle from having multiple tables assigned
    
    // Use cached vehicles if available to save DB reads in loops
    const vehicle = (cachedVehicles || await firestoreService.getVehicles()).find(v => v.id === vehicleId);
    const isWildcardVehicle = firestoreService.isWildcard(vehicle?.numero_interno);

    if (!isWildcardVehicle) {
      const existingVehicleOps = await firestoreService.getOperationsByVehicle(vehicleId, date);
      if (existingVehicleOps.length > 0) {
        const deletePromises = existingVehicleOps.map(op => deleteDoc(doc(db, 'daily_operations', op.id!)));
        await Promise.all(deletePromises);
      }
    }

    const schedules = await firestoreService.getSchedules(tableId);
    
    if (schedules.length === 0) {
      throw new Error(`La tabla seleccionada no tiene horarios configurados.`);
    }

    // Fetch vehicle to check status
    const isWorkshop = vehicle?.status === 'TALLER';

    // Find titular driver for this vehicle using cache if available
    const drivers = cachedDrivers || await firestoreService.getDrivers();
    const titularDriver = drivers.find(d => d.vehicle_titular_id === vehicleId && d.active);
    
    // Check if titular is resting
    const shouldAssignTitular = titularDriver && !titularDriver.isResting;

    const promises = schedules.map(schedule => {
      return firestoreService.createDailyOperation({
        vehicle_id: vehicleId,
        schedule_id: schedule.id!,
        fecha: date,
        status: isWorkshop ? 'TALLER' : 'OPERATIVO',
        responsible_email: responsibleEmail,
        driver_id: shouldAssignTitular ? titularDriver?.id : null,
        responsable_nombre: shouldAssignTitular ? titularDriver?.nombre : null,
        observations: isWorkshop ? 'Vehículo reportado en taller desde gestión de flota.' : ''
      } as any); // Cast to any because DailyOperation might not expect null if it's optional
    });
    await Promise.all(promises);
  },

  // Drivers
  getDrivers: async () => {
    const snapshot = await getDocs(collection(db, 'drivers'));
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Driver));
  },

  createDriver: async (driver: Omit<Driver, 'id'>) => {
    try {
      const docRef = await addDoc(collection(db, 'drivers'), driver);
      return docRef.id;
    } catch (error) {
      console.error('Error creating driver:', error);
    }
  },

  updateDriver: async (id: string, driver: Partial<Driver>) => {
    try {
      const driverRef = doc(db, 'drivers', id);
      await updateDoc(driverRef, driver);
    } catch (error) {
      console.error('Error updating driver:', error);
    }
  },

  deleteDriver: async (id: string) => {
    try {
      await deleteDoc(doc(db, 'drivers', id));
    } catch (error) {
      console.error('Error deleting driver:', error);
    }
  },

  // Novedades (History)
  createNovedad: async (novedad: Novedad) => {
    try {
      return await addDoc(collection(db, 'novedades'), novedad);
    } catch (error) {
      console.error('Error creating novedad:', error);
    }
  },

  getNovedades: async (fecha?: string) => {
    try {
      let q = query(collection(db, 'novedades'));
      if (fecha) {
        q = query(collection(db, 'novedades'), where('fecha', '==', fecha));
      }
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Novedad));
    } catch (error) {
      console.error('Error listing novedades:', error);
      return [];
    }
  },

  deleteNovedad: async (id: string) => {
    try {
      await deleteDoc(doc(db, 'novedades', id));
    } catch (error) {
      console.error('Error deleting novedad:', error);
    }
  },

  // Snapshots (Rodamiento History)
  createSnapshot: async (snapshot: Omit<RodamientoSnapshot, 'id'>) => {
    try {
      return await addDoc(collection(db, 'rodamiento_snapshots'), snapshot);
    } catch (error) {
      console.error('Error creating snapshot:', error);
    }
  },

  getSnapshots: async (fecha?: string) => {
    try {
      let q = query(collection(db, 'rodamiento_snapshots'));
      if (fecha) {
        q = query(collection(db, 'rodamiento_snapshots'), where('fecha', '==', fecha));
      }
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as RodamientoSnapshot));
    } catch (error) {
      console.error('Error listing snapshots:', error);
      return [];
    }
  },

  deleteSnapshot: async (id: string) => {
    try {
      await deleteDoc(doc(db, 'rodamiento_snapshots', id));
    } catch (error) {
      console.error('Error deleting snapshot:', error);
    }
  },

  // Config
  getNotificationConfig: async () => {
    try {
      const docRef = doc(db, 'config', 'notifications');
      const snapshot = await getDoc(docRef);
      if (!snapshot.exists()) return null;
      return snapshot.data() as { 
        whatsappNumber: string, 
        telegramGroup: string, 
        telegramBotToken?: string, 
        telegramBotUsername?: string,
        telegramChatId?: string, 
        autoNotify: boolean,
        nimbusToken?: string,
        nimbusResourceId?: string,
        nimbusBaseUrl?: string
      };
    } catch (error) {
      console.error('Error getting config:', error);
      return null;
    }
  },

  updateNotificationConfig: async (config: { 
    whatsappNumber: string, 
    telegramGroup: string, 
    telegramBotToken?: string, 
    telegramBotUsername?: string,
    telegramChatId?: string, 
    autoNotify: boolean,
    nimbusToken?: string,
    nimbusResourceId?: string,
    nimbusBaseUrl?: string
  }) => {
    try {
      const docRef = doc(db, 'config', 'notifications');
      await setDoc(docRef, config, { merge: true });
    } catch (error) {
      console.error('Error updating notification config:', error);
    }
  },

  // Users
  getUsers: async () => {
    try {
      const snapshot = await getDocs(collection(db, 'users'));
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as any));
    } catch (error) {
      console.error('Error listing users:', error);
      return [];
    }
  },

  updateUserRole: async (userId: string, role: string) => {
    try {
      const userRef = doc(db, 'users', userId);
      await updateDoc(userRef, { role });
    } catch (error) {
      console.error('Error updating user role:', error);
    }
  },

  // Shift Handovers
  getShiftHandovers: async (fecha?: string) => {
    try {
      let q = query(collection(db, 'shift_handovers'));
      if (fecha) {
        q = query(collection(db, 'shift_handovers'), where('fecha', '==', fecha));
      }
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as any));
    } catch (error) {
      console.error('Error listing shift handovers:', error);
      return [];
    }
  },

  createShiftHandover: async (handover: any) => {
    try {
      return await addDoc(collection(db, 'shift_handovers'), handover);
    } catch (error) {
      console.error('Error creating shift handover:', error);
    }
  },

  // Leave Requests
  getLeaveRequests: async () => {
    try {
      const snapshot = await getDocs(collection(db, 'leave_requests'));
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as LeaveRequest));
    } catch (error) {
      console.error('Error listing leave requests:', error);
      return [];
    }
  },

  createLeaveRequest: async (request: Omit<LeaveRequest, 'id'>) => {
    try {
      const docRef = await addDoc(collection(db, 'leave_requests'), request);
      return docRef.id;
    } catch (error) {
      console.error('Error creating leave request:', error);
    }
  },

  updateLeaveRequest: async (id: string, request: Partial<LeaveRequest>) => {
    try {
      const requestRef = doc(db, 'leave_requests', id);
      await updateDoc(requestRef, request);
    } catch (error) {
      console.error('Error updating leave request:', error);
    }
  },

  deleteLeaveRequest: async (id: string) => {
    try {
      await deleteDoc(doc(db, 'leave_requests', id));
    } catch (error) {
      console.error('Error deleting leave request:', error);
    }
  },

  // Ranking (Proxy to scoringService or direct implementation)
  getMonthRanking: async (fechaMes: string) => {
    try {
      const q = query(collection(db, 'driver_scores'), where('fecha_mes', '==', fechaMes));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as any));
    } catch (error) {
      console.error('Error listing driver scores:', error);
      return [];
    }
  },

  // Taller
  getTallerRegistros: async (): Promise<TallerRegistro[]> => {
    try {
      const snap = await getDocs(collection(db, 'taller_registros'));
      return snap.docs.map(d => ({ id: d.id, ...d.data() } as TallerRegistro));
    } catch (error) {
      console.error('Error listing taller registros:', error);
      return [];
    }
  },

  getTallerActivos: async (): Promise<TallerRegistro[]> => {
    try {
      const q = query(collection(db, 'taller_registros'), where('activo', '==', true));
      const snap = await getDocs(q);
      return snap.docs.map(d => ({ id: d.id, ...d.data() } as TallerRegistro));
    } catch (error) {
      console.error('Error listing active taller registros:', error);
      return [];
    }
  },

  getTallerByFecha: async (fecha: string): Promise<TallerRegistro[]> => {
    try {
      const q = query(
        collection(db, 'taller_registros'),
        where('fecha_entrada', '==', fecha)
      );
      const snap = await getDocs(q);
      return snap.docs.map(d => ({ id: d.id, ...d.data() } as TallerRegistro));
    } catch (error) {
      console.error('Error listing taller registros by date:', error);
      return [];
    }
  },

  createTallerRegistro: async (registro: Omit<TallerRegistro, 'id'>): Promise<string> => {
    try {
      const docRef = await addDoc(collection(db, 'taller_registros'), registro);
      // Marcar el vehículo como TALLER en la colección vehicles
      await updateDoc(doc(db, 'vehicles', registro.vehicle_id), { status: 'TALLER' });
      return docRef.id;
    } catch (error) {
      console.error('Error creating taller registro:', error);
      throw error;
    }
  },

  closeTallerRegistro: async (
    registroId: string,
    vehicleId: string,
    fecha_salida: string,
    hora_salida: string,
    horas_parado: number,
    turnos_cancelados: number
  ): Promise<void> => {
    try {
      await updateDoc(doc(db, 'taller_registros', registroId), {
        fecha_salida,
        hora_salida,
        activo: false,
        horas_parado,
        turnos_cancelados
      });
      // Liberar el vehículo
      await updateDoc(doc(db, 'vehicles', vehicleId), { status: 'OPERATIVO' });
    } catch (error) {
      console.error('Error closing taller registro:', error);
      throw error;
    }
  },

  updateTallerRegistro: async (id: string, updates: Partial<TallerRegistro>): Promise<void> => {
    try {
      await updateDoc(doc(db, 'taller_registros', id), updates);
    } catch (error) {
      console.error('Error updating taller registro:', error);
      throw error;
    }
  },

  deleteTallerRegistro: async (id: string, vehicleId?: string, wasActive?: boolean): Promise<void> => {
    try {
      await deleteDoc(doc(db, 'taller_registros', id));
      if (wasActive && vehicleId) {
        await updateDoc(doc(db, 'vehicles', vehicleId), { status: 'OPERATIVO' });
      }
    } catch (error) {
      console.error('Error deleting taller registro:', error);
      throw error;
    }
  },

  getDailyOperationsByVehicle: async (vehicleId: string, fechaInicio: string, fechaFin: string): Promise<DailyOperation[]> => {
    try {
      const q = query(
        collection(db, 'daily_operations'),
        where('vehicle_id', '==', vehicleId),
        where('fecha', '>=', fechaInicio),
        where('fecha', '<=', fechaFin)
      );
      const snap = await getDocs(q);
      return snap.docs.map(d => ({ id: d.id, ...d.data() } as DailyOperation));
    } catch (error) {
      console.error('Error listing daily operations by vehicle:', error);
      return [];
    }
  },

  // Rotation Templates
  getRotationTemplates: async () => {
    try {
      const snapshot = await getDocs(collection(db, 'rotation_templates'));
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as RotationTemplate));
    } catch (error) {
      console.error('Error listing rotation templates:', error);
      return [];
    }
  },

  saveRotationTemplate: async (template: RotationTemplate) => {
    try {
      const q = query(
        collection(db, 'rotation_templates'),
        where('title', '==', template.title),
        where('zona', '==', template.zona),
        where('type', '==', template.type)
      );
      const snapshot = await getDocs(q);
      
      const templateData = {
        ...template,
        updated_at: new Date().toISOString()
      };

      if (!snapshot.empty) {
        const docRef = doc(db, 'rotation_templates', snapshot.docs[0].id);
        const { id, ...dataToUpdate } = templateData as any;
        await updateDoc(docRef, dataToUpdate);
        return snapshot.docs[0].id;
      } else {
        const docRef = await addDoc(collection(db, 'rotation_templates'), templateData);
        return docRef.id;
      }
    } catch (error) {
      console.error('Error saving rotation template:', error);
      throw error;
    }
  },

  getAppliedRotationsByTemplate: async (title: string) => {
    try {
      const q = query(
        collection(db, 'rotations'),
        where('title', '==', title)
      );
      const snapshot = await getDocs(q);
      return snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() } as Rotation))
        .sort((a, b) => (a.fecha || '').localeCompare(b.fecha || ''));
    } catch (error) {
      console.error('Error listing applied rotations by template:', error);
      return [];
    }
  },

  // Rotations
  getRotations: async (startDate?: string, endDate?: string) => {
    try {
      let q = query(collection(db, 'rotations'));
      if (startDate && endDate) {
        q = query(collection(db, 'rotations'), 
          where('fecha', '>=', startDate),
          where('fecha', '<=', endDate)
        );
      } else if (startDate) {
        q = query(collection(db, 'rotations'), where('fecha', '==', startDate));
      }
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Rotation));
    } catch (error) {
      console.error('Error listing rotations:', error);
      return [];
    }
  },

  getRotationByDate: async (fecha: string) => {
    try {
      const q = query(collection(db, 'rotations'), where('fecha', '==', fecha));
      const snapshot = await getDocs(q);
      if (snapshot.empty) return null;
      return { id: snapshot.docs[0].id, ...snapshot.docs[0].data() } as Rotation;
    } catch (error) {
      console.error('Error getting rotation by date:', error);
      return null;
    }
  },

  createRotation: async (rotation: Omit<Rotation, 'id'>) => {
    try {
      const docRef = await addDoc(collection(db, 'rotations'), rotation);
      return docRef.id;
    } catch (error) {
      console.error('Error creating rotation:', error);
    }
  },

  updateRotation: async (id: string, rotation: Partial<Rotation>) => {
    try {
      await updateDoc(doc(db, 'rotations', id), rotation);
    } catch (error) {
      console.error('Error updating rotation:', error);
    }
  },

  deleteRotation: async (id: string) => {
    try {
      await deleteDoc(doc(db, 'rotations', id));
    } catch (error) {
      console.error('Error deleting rotation:', error);
    }
  },

  bootstrapWildcards: async () => {
    const wildcardsToAdd = ['5555', '6666', '7777', '8888', '9999'];
    const currentVehicles = await firestoreService.getVehicles();
    
    for (const num of wildcardsToAdd) {
      const exists = currentVehicles.some(v => v.numero_interno === num);
      if (!exists) {
        await firestoreService.createVehicle({
          numero_interno: num,
          placa: 'COMODÍN',
          active: true,
          status: 'OPERATIVO',
          nimbus_unit_id: ''
        });
      }
    }
  }
};
