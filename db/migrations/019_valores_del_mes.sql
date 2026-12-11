-- 019_valores_del_mes.sql (valores de un mes de una buseta y aviso de pendientes)
-- Valores de un mes de una buseta: el admin puede cambiar, solo para esa buseta y
-- ese mes, cualquiera de los valores fijos del cálculo (salario, prestaciones,
-- seguridad social, día de relevo, fondo fijo, seguro, arriendo y porcentajes),
-- por ejemplo para que cuadre con la liquidación de la cooperativa. Sin fila =
-- vale el general (Gastos fijos) o el de la buseta (arriendo).
-- Los porcentajes se guardan como fracción (0.2 = 20 %), como en parametro.
CREATE TABLE valor_mes (
  buseta_id   BIGINT        NOT NULL REFERENCES buseta (id),
  anio        INT           NOT NULL,
  mes         INT           NOT NULL CHECK (mes BETWEEN 1 AND 12),
  clave       TEXT          NOT NULL CHECK (clave IN (
                'salario_conductor', 'prestaciones_conductor', 'seguridad_social_conductor',
                'valor_relevo', 'fondo_fijo_arriendo', 'seguro_contractual',
                'porcentaje_empresa', 'porcentaje_reposicion', 'valor_arriendo'
              )),
  valor       NUMERIC(14,4) NOT NULL CHECK (valor >= 0),
  creado_por  BIGINT        NOT NULL REFERENCES usuario (id),
  creado_en   TIMESTAMPTZ   NOT NULL DEFAULT now(),
  PRIMARY KEY (buseta_id, anio, mes, clave)
);

ALTER TABLE valor_mes ENABLE ROW LEVEL SECURITY;

-- Aviso semanal al admin con lo que tiene pendiente (fechas de documentos, seguro
-- contractual, kilometraje, busetas sin conductor, meses sin cerrar).
ALTER TABLE notificacion DROP CONSTRAINT notificacion_tipo_check;
ALTER TABLE notificacion
  ADD CONSTRAINT notificacion_tipo_check
  CHECK (tipo IN ('documento', 'mantenimiento', 'kilometraje', 'colpass', 'producido', 'error', 'pendientes'));
