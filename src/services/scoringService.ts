import { 
  collection, 
  addDoc, 
  updateDoc, 
  doc, 
  getDoc, 
  getDocs, 
  query, 
  where, 
  setDoc,
  increment,
  Timestamp
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { DriverScore, DriverScoreEvent, DriverRank, DailyOperation, Driver } from '../types';
import { firestoreService } from './firestoreService';

export const scoringService = {

  // Calcular rank y estrellas según puntos
  calculateRank: (puntos: number, totalServicios: number): { rank: DriverRank, estrellas: number } => {
    if (totalServicios === 0) return { rank: 'ALUMINIO', estrellas: 1 };
    const promedio = puntos / totalServicios;
    if (promedio >= 12) return { rank: 'ORO', estrellas: 5 };
    if (promedio >= 8) return { rank: 'PLATA', estrellas: 4 };
    if (promedio >= 4) return { rank: 'BRONCE', estrellas: 3 };
    if (promedio >= 0) return { rank: 'BRONCE', estrellas: 2 };
    return { rank: 'ALUMINIO', estrellas: 1 };
  },

  // Obtener o crear score del mes para un conductor
  getOrCreateMonthScore: async (driverId: string, driverNombre: string, fechaMes: string): Promise<DriverScore> => {
    try {
      const scoreId = `${driverId}_${fechaMes}`;
      const scoreRef = doc(db, 'driver_scores', scoreId);
      const scoreDoc = await getDoc(scoreRef);

      if (scoreDoc.exists()) {
        return { id: scoreDoc.id, ...scoreDoc.data() } as DriverScore;
      }

      const newScore: DriverScore = {
        driver_id: driverId,
        driver_nombre: driverNombre,
        fecha_mes: fechaMes,
        puntos_total: 0,
        salidas_a_tiempo: 0,
        salidas_tarde: 0,
        salidas_adelantado: 0,
        servicios_titular: 0,
        servicios_relevante: 0,
        cancelaciones: 0,
        reemplazos_cubiertos: 0,
        ayudas_alta_afluencia: 0,
        no_contesta_telefono: 0,
        se_fue_con_puesto: 0,
        disposicion: 0,
        camisa_fuera: 0,
        rank: 'ALUMINIO',
        estrellas: 1,
        total_servicios: 0,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      await setDoc(scoreRef, newScore);
      return { id: scoreId, ...newScore };
    } catch (error) {
      console.error('Error getting or creating month score:', error);
      throw error;
    }
  },

  // Registrar un evento de puntuación
  registerEvent: async (event: Omit<DriverScoreEvent, 'id'>) => {
    try {
      const fechaMes = event.fecha.substring(0, 7); // YYYY-MM
      
      // 1. Registrar el evento
      await addDoc(collection(db, 'driver_score_events'), {
        ...event,
        created_at: Timestamp.now()
      });

      // 2. Actualizar el score del mes
      const score = await scoringService.getOrCreateMonthScore(event.driver_id, event.driver_nombre, fechaMes);
      const scoreRef = doc(db, 'driver_scores', score.id!);

      const fieldMap: Record<string, string> = {
        'SALIDA_TIEMPO': 'salidas_a_tiempo',
        'SALIDA_TARDE': 'salidas_tarde',
        'SALIDA_ADELANTADO': 'salidas_adelantado',
        'SERVICIO_TITULAR': 'servicios_titular',
        'SERVICIO_RELEVANTE': 'servicios_relevante',
        'CANCELACION': 'cancelaciones',
        'REEMPLAZO_CUBIERTO': 'reemplazos_cubiertos',
        'AYUDA_AFLUENCIA': 'ayudas_alta_afluencia',
        'NO_CONTESTA': 'no_contesta_telefono',
        'SE_FUE_CON_PUESTO': 'se_fue_con_puesto',
        'DISPOSICION': 'disposicion',
        'CAMISA_FUERA': 'camisa_fuera'
      };

      const fieldToUpdate = fieldMap[event.tipo];
      const isServicio = ['SALIDA_TIEMPO', 'SALIDA_TARDE', 'SALIDA_ADELANTADO', 'SERVICIO_TITULAR', 'SERVICIO_RELEVANTE'].includes(event.tipo);

      const updates: any = {
        puntos_total: increment(event.puntos),
        updated_at: new Date().toISOString()
      };

      if (fieldToUpdate) {
        updates[fieldToUpdate] = increment(1);
      }

      if (isServicio) {
        updates.total_servicios = increment(1);
      }

      await updateDoc(scoreRef, updates);

      // 3. Recalcular rank y estrellas (necesitamos los datos actuales)
      const updatedDoc = await getDoc(scoreRef);
      if (updatedDoc.exists()) {
        const data = updatedDoc.data() as DriverScore;
        const { rank, estrellas } = scoringService.calculateRank(data.puntos_total, data.total_servicios);
        await updateDoc(scoreRef, { rank, estrellas });
      }

    } catch (error) {
      console.error('Error registering score event:', error);
    }
  },

  // Obtener ranking completo de un mes - ALPHABETICAL BY NAME
  getMonthRanking: async (fechaMes: string): Promise<DriverScore[]> => {
    try {
      const q = query(collection(db, 'driver_scores'), where('fecha_mes', '==', fechaMes));
      const snapshot = await getDocs(q);
      const scores = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as DriverScore));
      // Always sort alphabetically by name for consistency as requested
      return scores.sort((a, b) => (a.driver_nombre || '').localeCompare(b.driver_nombre || ''));
    } catch (error) {
      console.error('Error listing month ranking:', error);
      return [];
    }
  },

  // Score a single operation (more efficient than full day)
  scoreOperation: async (op: DailyOperation) => {
    if (!op.driver_id || !op.id) return;
    try {
      const drivers = await firestoreService.getDrivers();
      const driver = drivers.find(d => d.id === op.driver_id);
      if (!driver) return;

      // Check for existing event to avoid duplicates
      const q = query(
        collection(db, 'driver_score_events'), 
        where('operacion_id', '==', op.id),
        where('driver_id', '==', op.driver_id)
      );
      const existingEvents = await getDocs(q);
      if (!existingEvents.empty) return;

      const fecha = op.fecha;
      
      // Lógica de puntos
      if (op.status === 'OPERATIVO') {
        const delay = op.delay_minutes || 0;
        if (delay <= 0) {
          await scoringService.registerEvent({
            driver_id: op.driver_id,
            driver_nombre: driver.nombre,
            fecha: fecha,
            tipo: 'SALIDA_TIEMPO',
            puntos: 10,
            descripcion: `Salida a tiempo - Op: ${op.id}`,
            operacion_id: op.id,
            registrado_por: 'SYSTEM'
          });
        } else {
          await scoringService.registerEvent({
            driver_id: op.driver_id,
            driver_nombre: driver.nombre,
            fecha: fecha,
            tipo: 'SALIDA_TARDE',
            puntos: -5,
            descripcion: `Salida tarde (${delay} min) - Op: ${op.id}`,
            operacion_id: op.id,
            registrado_por: 'SYSTEM'
          });
        }

        if (op.is_relevante) {
          await scoringService.registerEvent({
            driver_id: op.driver_id,
            driver_nombre: driver.nombre,
            fecha: fecha,
            tipo: 'SERVICIO_RELEVANTE',
            puntos: 6,
            descripcion: `Servicio relevante completado - Op: ${op.id}`,
            operacion_id: op.id,
            registrado_por: 'SYSTEM'
          });
        } else {
          await scoringService.registerEvent({
            driver_id: op.driver_id,
            driver_nombre: driver.nombre,
            fecha: fecha,
            tipo: 'SERVICIO_TITULAR',
            puntos: 8,
            descripcion: `Servicio titular completado - Op: ${op.id}`,
            operacion_id: op.id,
            registrado_por: 'SYSTEM'
          });
        }
      } else if (op.status === 'ADELANTADO') {
        await scoringService.registerEvent({
          driver_id: op.driver_id,
          driver_nombre: driver.nombre,
          fecha: fecha,
          tipo: 'SALIDA_ADELANTADO',
          puntos: 5,
          descripcion: `Salida adelantada - Op: ${op.id}`,
          operacion_id: op.id,
          registrado_por: 'SYSTEM'
        });
      } else if (op.status === 'CANCELADO') {
        if (op.no_afecta_puntaje) {
          console.log(`Excluyendo puntuación para operación cancelada ${op.id} debido a no_afecta_puntaje`);
          return;
        }
        await scoringService.registerEvent({
          driver_id: op.driver_id,
          driver_nombre: driver.nombre,
          fecha: fecha,
          tipo: 'CANCELACION',
          puntos: -15,
          descripcion: `Servicio cancelado - Op: ${op.id}`,
          operacion_id: op.id,
          registrado_por: 'SYSTEM'
        });
      }
    } catch (error) {
      console.error('Error scoring single operation:', error);
    }
  },

  // Calcular score automático desde daily_operations de un día
  calculateDayScore: async (fecha: string) => {
    try {
      const operations = await firestoreService.getDailyOperations(fecha);
      for (const op of operations) {
        await scoringService.scoreOperation(op);
      }
    } catch (error) {
      console.error('Error calculating day score:', error);
    }
  },

  // Agregar evento manual
  addManualEvent: async (
    driverId: string, 
    driverNombre: string,
    tipo: DriverScoreEvent['tipo'], 
    descripcion: string,
    registradoPor: string
  ) => {
    const pointsMap: Record<string, number> = {
      'AYUDA_AFLUENCIA': 20,
      'AYUDA_ADICIONAL': 25,
      'AYUDA_REEMPLAZO': 50,
      'DISPOSICION': 15,
      'HONESTIDAD': 20,
      'REPORTA_INVALIDACION': 15,
      'NO_CONTESTA': -10,
      'NEGO_COLABORAR': -50,
      'MALA_RESPUESTA': -20,
      'CAMBIO_TURNO_SIN_AUTORIZACION': -25,
      'INCUMPLE_RUTA': -30,
      'HUYE_TIQUETE': -35,
      'SE_FUE_CON_PUESTO': -35,
      'INASISTENCIA': -40,
      'TALLER_SIN_PROG': -15,
      'LLENO_SIN_AVISO': -10,
      'DEJA_PASAJEROS': -20,
      'CAMISA_FUERA': -10,
      'REEMPLAZO_CUBIERTO': 50, // Updated from 12
      'SALIDA_TARDE': -5
    };

    await scoringService.registerEvent({
      driver_id: driverId,
      driver_nombre: driverNombre,
      fecha: new Date().toISOString().split('T')[0],
      tipo,
      puntos: pointsMap[tipo] || 0,
      descripcion,
      registrado_por: registradoPor
    });
  },

  // Obtener eventos de un conductor en un mes
  getDriverEvents: async (driverId: string, fechaMes: string): Promise<DriverScoreEvent[]> => {
    try {
      const start = `${fechaMes}-01`;
      const end = `${fechaMes}-31`;
      
      // We only filter by driver_id in the query to avoid needing a composite index for equality + range.
      // If the user still gets an index error, they should click the link in the console.
      const q = query(
        collection(db, 'driver_score_events'),
        where('driver_id', '==', driverId)
      );
      
      const snapshot = await getDocs(q);
      const events = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as DriverScoreEvent));
      
      // Filter by date range and sort in memory for maximum safety/efficiency without indexes
      return events
        .filter(event => event.fecha && event.fecha >= start && event.fecha <= end)
        .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
    } catch (error) {
      console.error('Error listing driver events:', error);
      // Fallback for UI if indexing is absolutely required by backend due to size
      return [];
    }
  }
};
