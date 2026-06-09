export interface TallerRegistro {
  id?: string;
  vehicle_id: string;
  numero_interno: string;
  tabla_id?: string;
  tabla_numero?: string;
  fecha_entrada: string;       // formato YYYY-MM-DD
  hora_entrada: string;        // formato HH:mm
  fecha_salida?: string;       // formato YYYY-MM-DD — vacío si aún está en taller
  hora_salida?: string;        // formato HH:mm — vacío si aún está en taller
  activo: boolean;             // true = sigue en taller, false = ya salió
  horas_parado?: number;       // calculado al salir
  turnos_cancelados?: number;  // calculado: cuántos turnos perdió mientras estuvo
  registrado_por: string;
  created_at: string;
}

export type UserRole = 'admin' | 'operator' | 'dispatcher' | 'viewer';

export interface UserProfile {
  id: string;
  email: string;
  nombre: string;
  role: UserRole;
}

export interface Vehicle {
  id?: string;
  numero_interno: string;
  placa?: string;
  active: boolean;
  status?: 'OPERATIVO' | 'TALLER' | 'INACTIVO';
  nimbus_unit_id?: string;
}

export interface ScheduleTable {
  id?: string;
  numero_tabla: string;
  zona: string;
  descripcion?: string;
  scheduleCount?: number;
}

export interface ScheduleEntry {
  id?: string;
  table_id: string;
  hora: string;
  origen: string;
  destino: string;
  via?: string;
}

export type OperationStatus = 'OPERATIVO' | 'CANCELADO' | 'REEMPLAZADO' | 'RETRASADO' | 'ADELANTADO' | 'REPARTIDO' | 'TALLER' | 'REPROGRAMADO' | 'DEMORADO' | 'ADICIONAL';

export interface DailyOperation {
  id?: string;
  fecha: string;
  vehicle_id: string;
  schedule_id?: string;
  driver_id?: string;
  responsable_nombre?: string;
  is_relevante?: boolean;
  status: OperationStatus;
  delay_minutes?: number;
  advanced_minutes?: number;
  new_time?: string;
  replacement_vehicle_id?: string;
  observations?: string;
  responsible_email: string;
  created_at: string;
  schedule?: ScheduleEntry;
  vehicle?: Vehicle;
  no_afecta_puntaje?: boolean;
}

export interface Driver {
  id?: string;
  nombre: string;
  apellido?: string;
  cedula: string;
  telefono?: string;
  telegramChatId?: string;
  active: boolean;
  vehicle_titular_id?: string;
  driver_relevante_id?: string;
  tipo: 'TITULAR' | 'RELEVANTE';
  isResting?: boolean;
}

export interface DriverAssignment {
  id?: string;
  fecha: string;
  vehicle_id: string;
  schedule_id: string;
  driver_id: string;
  is_relevante: boolean;
  status?: string;
}

export interface Novedad {
  id?: string;
  tipo: 'CAMBIO_ESTADO' | 'ASIGNACION' | 'ELIMINACION' | 'CONDUCTOR' | 'OTRO';
  descripcion: string;
  detalles?: any;
  usuario_id: string;
  usuario_nombre: string;
  operacion_id?: string;
  fecha: string;
  hora: string;
}

export interface RodamientoSnapshot {
  id?: string;
  fecha: string;
  timestamp: string;
  usuario_id: string;
  usuario_nombre: string;
  operaciones: any[]; // Array of DailyOperation with enriched data
  total_vehiculos: number;
  total_tablas: number;
}

export interface ShiftHandover {
  id?: string;
  fecha: string;
  hora: string;
  usuario_id: string;
  usuario_nombre: string;
  conductores: {
    driver_id: string;
    nombre: string;
    estado: 'INCAPACITADO' | 'LICENCIA' | 'PERMISO' | 'DISPONIBLE';
    observaciones?: string;
  }[];
  reemplazos: {
    vehicle_id: string;
    numero_interno: string;
    tabla_numero: string;
    zona: string;
    observaciones?: string;
  }[];
  taller: {
    vehicle_id: string;
    numero_interno: string;
    estado_taller: 'NO_SALE' | 'SALE_OTRO_TURNO' | 'SALE_RECORRIDO' | 'SALE_DOBLE';
    observaciones?: string;
  }[];
  mantenimiento: {
    vehicle_id: string;
    numero_interno: string;
    fecha_programada: string;
    zona: string;
    observaciones?: string;
  }[];
  tablas_faltantes: {
    numero_tabla: string;
    zona: string;
    observaciones?: string;
  }[];
  ordenes_operaciones: {
    tipo: 'PARAR_DESPACHOS' | 'CAPACITACION' | 'DESCARGOS' | 'OTRO';
    descripcion: string;
    prioridad?: 'ALTA' | 'MEDIA' | 'BAJA';
  }[];
  notas_generales?: {
    descripcion: string;
    prioridad: 'ALTA' | 'MEDIA' | 'BAJA';
  }[];
}

export type DriverRank = 'ORO' | 'PLATA' | 'BRONCE' | 'ALUMINIO';

export interface DriverScore {
  id?: string;
  driver_id: string;
  driver_nombre: string;
  fecha_mes: string; // formato YYYY-MM (ej: 2026-04)
  
  // Puntaje acumulado
  puntos_total: number;
  
  // Métricas detalladas
  salidas_a_tiempo: number;        // +10 pts c/u — status OPERATIVO sin delay
  salidas_tarde: number;           // -5 pts c/u — delay_minutes > 0
  salidas_adelantado: number;      // +5 pts c/u — status ADELANTADO
  servicios_titular: number;       // +8 pts c/u — tipo TITULAR completado
  servicios_relevante: number;     // +6 pts c/u — is_relevante = true completado
  cancelaciones: number;           // -15 pts c/u — status CANCELADO
  reemplazos_cubiertos: number;    // +12 pts c/u — cubrió un reemplazo
  
  // Eventos manuales (registrados por el operador)
  ayudas_alta_afluencia: number;   // +20 pts c/u
  no_contesta_telefono: number;    // -10 pts c/u
  se_fue_con_puesto: number;       // -8 pts c/u (huye del tiquete)
  disposicion: number;             // +15 pts c/u — disposición manual
  camisa_fuera: number;            // -10 pts c/u — camisa por fuera
  
  // Clasificación final
  rank: DriverRank;
  estrellas: number; // 1 a 5
  
  // Metadata
  total_servicios: number;
  created_at: string;
  updated_at: string;
}

export interface DriverScoreEvent {
  id?: string;
  driver_id: string;
  driver_nombre: string;
  fecha: string;
  tipo: 'SALIDA_TIEMPO' | 'SALIDA_TARDE' | 'SALIDA_ADELANTADO' | 
        'SERVICIO_TITULAR' | 'SERVICIO_RELEVANTE' | 'CANCELACION' | 
        'REEMPLAZO_CUBIERTO' | 'AYUDA_AFLUENCIA' | 'NO_CONTESTA' | 
        'SE_FUE_CON_PUESTO' | 'DISPOSICION' | 'CAMISA_FUERA' |
        'NEGO_COLABORAR' | 'MALA_RESPUESTA' | 'CAMBIO_TURNO_SIN_AUTORIZACION' |
        'INCUMPLE_RUTA' | 'HUYE_TIQUETE' | 'INASISTENCIA' | 'TALLER_SIN_PROG' |
        'LLENO_SIN_AVISO' | 'DEJA_PASAJEROS' | 'AYUDA_ADICIONAL' | 'AYUDA_REEMPLAZO' |
        'HONESTIDAD' | 'REPORTA_INVALIDACION';
  puntos: number;
  descripcion: string;
  operacion_id?: string;
  registrado_por: string;
}

export type LeaveRequestType = 'CITA_MEDICA' | 'TEMA_LEGAL' | 'CUMPLEANOS_EUCARISTIA' | 'NO_ULTIMO_DOBLE';
export type LeaveRequestStatus = 'PENDIENTE' | 'APROBADO' | 'NO_APROBADO';

export interface LeaveRequest {
  id?: string;
  driver_id: string;
  driver_nombre: string;
  tipo: LeaveRequestType;
  descripcion: string;
  fecha_solicitud: string;
  fecha_permiso: string;
  status: LeaveRequestStatus;
  aprobado_por?: string;
  fecha_aprobacion?: string;
  observaciones_director?: string;
  telegram_sent?: boolean;
}

export interface RotationEntry {
  table_id: string;
  table_number: string;
  vehicle_id?: string;
  numero_interno?: string;
  hora: string;
  origen: string;
  destino: string;
  via?: string;
  is_highlighted?: boolean;
  highlight_color?: 0 | 1 | 2 | 3;
}

export interface RotationTemplate {
  id?: string;
  title: string;
  zona: string;
  type: 'WEEK' | 'WEEKEND';
  novedades: string[];
  taller_numero?: string;
  vehicle_order: string[]; // lista ordenada de numero_interno que rota cíclicamente
  entries_base: {
    table_number: string;
    hora: string;
    origen: string;
    destino: string;
    via?: string;
    highlight_color?: 0 | 1 | 2 | 3;
    is_fixed?: boolean; // true = este vehículo no participa en la rotación cíclica (ej: XXX, DESCANSO)
  }[];
  updated_at: string;
}

export interface Rotation {
  id?: string;
  title: string;
  fecha: string;
  zona: string;
  type: 'WEEK' | 'WEEKEND';
  novedades: string[];
  taller_numero?: string;
  created_at: string;
  entries: RotationEntry[];
  status?: 'pending' | 'applied';
}
