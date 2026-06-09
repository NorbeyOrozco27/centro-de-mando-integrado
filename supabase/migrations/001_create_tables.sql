-- Tabla de operaciones diarias históricas
CREATE TABLE IF NOT EXISTS operaciones_diarias (
  id BIGSERIAL PRIMARY KEY,
  firebase_id TEXT UNIQUE,
  fecha DATE NOT NULL,
  vehicle_id TEXT,
  numero_interno TEXT,
  schedule_id TEXT,
  hora_programada TEXT,
  origen TEXT,
  destino TEXT,
  driver_id TEXT,
  driver_nombre TEXT,
  is_relevante BOOLEAN DEFAULT FALSE,
  status TEXT,
  delay_minutes INTEGER DEFAULT 0,
  observations TEXT,
  responsible_email TEXT,
  created_at TIMESTAMPTZ,
  sincronizado_at TIMESTAMPTZ DEFAULT NOW()
);

-- Tabla de eventos GPS de Nimbus
CREATE TABLE IF NOT EXISTS nimbus_eventos (
  id BIGSERIAL PRIMARY KEY,
  fecha DATE NOT NULL,
  ride_id INTEGER,
  vehicle_id TEXT,
  numero_interno TEXT,
  driver_id TEXT,
  driver_nombre TEXT,
  tipo_evento TEXT,
  hora_planificada TEXT,
  hora_real TEXT,
  diferencia_minutos INTEGER,
  parada TEXT,
  sincronizado_at TIMESTAMPTZ DEFAULT NOW()
);

-- Tabla de novedades históricas
CREATE TABLE IF NOT EXISTS novedades_historial (
  id BIGSERIAL PRIMARY KEY,
  firebase_id TEXT UNIQUE,
  fecha DATE NOT NULL,
  hora TEXT,
  tipo TEXT,
  descripcion TEXT,
  usuario_id TEXT,
  usuario_nombre TEXT,
  operacion_id TEXT,
  sincronizado_at TIMESTAMPTZ DEFAULT NOW()
);

-- Tabla de ranking mensual de conductores
CREATE TABLE IF NOT EXISTS ranking_conductores (
  id BIGSERIAL PRIMARY KEY,
  firebase_id TEXT UNIQUE,
  driver_id TEXT NOT NULL,
  driver_nombre TEXT,
  fecha_mes TEXT NOT NULL,
  puntos_total INTEGER DEFAULT 0,
  rank TEXT,
  estrellas INTEGER DEFAULT 1,
  salidas_a_tiempo INTEGER DEFAULT 0,
  salidas_tarde INTEGER DEFAULT 0,
  servicios_titular INTEGER DEFAULT 0,
  servicios_relevante INTEGER DEFAULT 0,
  cancelaciones INTEGER DEFAULT 0,
  ayudas_alta_afluencia INTEGER DEFAULT 0,
  no_contesta_telefono INTEGER DEFAULT 0,
  reconocimientos INTEGER DEFAULT 0,
  total_servicios INTEGER DEFAULT 0,
  sincronizado_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(driver_id, fecha_mes)
);

-- Índices para consultas rápidas
CREATE INDEX IF NOT EXISTS idx_ops_fecha ON operaciones_diarias(fecha);
CREATE INDEX IF NOT EXISTS idx_ops_driver ON operaciones_diarias(driver_id);
CREATE INDEX IF NOT EXISTS idx_nimbus_fecha ON nimbus_eventos(fecha);
CREATE INDEX IF NOT EXISTS idx_novedades_fecha ON novedades_historial(fecha);
CREATE INDEX IF NOT EXISTS idx_ranking_mes ON ranking_conductores(fecha_mes);
CREATE INDEX IF NOT EXISTS idx_ranking_driver ON ranking_conductores(driver_id);
