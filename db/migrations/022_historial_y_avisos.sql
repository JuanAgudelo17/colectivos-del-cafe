-- 022_historial_y_avisos.sql
-- 1. Historial de cambios: quién cambió qué y cuándo (lo anota solo el servidor
--    en cada cambio que sale bien; lo ve el admin en "Historial").
-- 2. Aviso de mensualidad (por vencer y vencida) al que la paga.

CREATE TABLE cambio (
  id          BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuario_id  BIGINT      REFERENCES usuario (id),
  metodo      TEXT        NOT NULL,
  ruta        TEXT        NOT NULL,
  entidad     TEXT        NOT NULL,
  buseta_id   BIGINT      REFERENCES buseta (id),
  resumen     TEXT        NOT NULL,
  detalle     JSONB,
  creado_en   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX cambio_creado ON cambio (creado_en DESC);
CREATE INDEX cambio_buseta ON cambio (buseta_id, creado_en DESC);

ALTER TABLE cambio ENABLE ROW LEVEL SECURITY;

ALTER TABLE notificacion DROP CONSTRAINT notificacion_tipo_check;
ALTER TABLE notificacion
  ADD CONSTRAINT notificacion_tipo_check
  CHECK (tipo IN ('documento', 'mantenimiento', 'kilometraje', 'colpass', 'producido', 'error', 'pendientes', 'mensualidad'));
