import { supabase } from '../lib/supabase';
import { firestoreService } from './firestoreService';

export const supabaseService = {

  // Verificar conexión
  testConnection: async (): Promise<boolean> => {
    try {
      const { error } = await supabase.from('operaciones_diarias').select('id').limit(1);
      return !error;
    } catch {
      return false;
    }
  },

  // 1. Sincronizar operaciones del día → Supabase
  syncDailyOperations: async (fecha: string): Promise<{ success: boolean, registros: number }> => {
    const ops = await firestoreService.getDailyOperations(fecha);

    const rows = ops.map(op => ({
      firebase_id: op.id,
      fecha: op.fecha,
      vehicle_id: op.vehicle_id,
      numero_interno: (op as any).vehicle?.numero_interno || null,
      schedule_id: op.schedule_id || null,
      hora_programada: (op as any).schedule?.hora || null,
      origen: (op as any).schedule?.origen || null,
      destino: (op as any).schedule?.destino || null,
      driver_id: op.driver_id || null,
      driver_nombre: op.responsable_nombre || null,
      is_relevante: op.is_relevante || false,
      status: op.status,
      delay_minutes: op.delay_minutes || 0,
      observations: op.observations || null,
      responsible_email: op.responsible_email,
      created_at: op.created_at,
      sincronizado_at: new Date().toISOString()
    }));

    const { error } = await supabase
      .from('operaciones_diarias')
      .upsert(rows, { onConflict: 'firebase_id' });

    if (error) throw new Error(`Error sincronizando operaciones: ${error.message}`);
    return { success: true, registros: rows.length };
  },

  // 2. Guardar evento GPS de Nimbus → Supabase
  syncNimbusEvent: async (evento: {
    fecha: string,
    ride_id: number,
    vehicle_id: string,
    numero_interno: string,
    driver_id?: string,
    driver_nombre?: string,
    tipo_evento: string,
    hora_planificada?: string,
    hora_real: string,
    diferencia_minutos?: number,
    parada?: string
  }): Promise<void> => {
    const { error } = await supabase
      .from('nimbus_eventos')
      .insert({
        ...evento,
        sincronizado_at: new Date().toISOString()
      });

    if (error) throw new Error(`Error guardando evento Nimbus: ${error.message}`);
  },

  // 3. Sincronizar novedades del día → Supabase
  syncNovedades: async (fecha: string): Promise<{ registros: number }> => {
    const novedades = await firestoreService.getNovedades(fecha);

    const rows = novedades.map(n => ({
      firebase_id: n.id,
      fecha: n.fecha,
      hora: n.hora,
      tipo: n.tipo,
      descripcion: n.descripcion,
      usuario_id: n.usuario_id,
      usuario_nombre: n.usuario_nombre,
      operacion_id: n.operacion_id || null,
      sincronizado_at: new Date().toISOString()
    }));

    const { error } = await supabase
      .from('novedades_historial')
      .upsert(rows, { onConflict: 'firebase_id' });

    if (error) throw new Error(`Error sincronizando novedades: ${error.message}`);
    return { registros: novedades.length };
  },

  // 4. Sincronizar ranking mensual → Supabase
  syncMonthlyRanking: async (fechaMes: string): Promise<{ conductores: number }> => {
    const ranking = await firestoreService.getMonthRanking(fechaMes);

    const rows = ranking.map(r => ({
      firebase_id: r.id,
      driver_id: r.driver_id,
      driver_nombre: r.driver_nombre,
      fecha_mes: r.fecha_mes,
      puntos_total: r.puntos_total,
      rank: r.rank,
      estrellas: r.estrellas,
      salidas_a_tiempo: r.salidas_a_tiempo,
      salidas_tarde: r.salidas_tarde,
      servicios_titular: r.servicios_titular,
      servicios_relevante: r.servicios_relevante,
      cancelaciones: r.cancelaciones,
      ayudas_alta_afluencia: r.ayudas_alta_afluencia,
      no_contesta_telefono: r.no_contesta_telefono,
      reconocimientos: (r as any).reconocimientos || 0,
      total_servicios: r.total_servicios,
      sincronizado_at: new Date().toISOString()
    }));

    const { error } = await supabase
      .from('ranking_conductores')
      .upsert(rows, { onConflict: 'firebase_id' });

    if (error) throw new Error(`Error sincronizando ranking: ${error.message}`);
    return { conductores: rows.length };
  },

  // 5. Sincronización completa del día (se llama automáticamente a las 11:30 PM)
  syncFullDay: async (fecha: string): Promise<{ total: number }> => {
    const [ops, novedades] = await Promise.all([
      supabaseService.syncDailyOperations(fecha),
      supabaseService.syncNovedades(fecha)
    ]);
    return { total: ops.registros + novedades.registros };
  }
};
