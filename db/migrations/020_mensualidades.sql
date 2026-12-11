-- 020_mensualidades.sql
-- Mensualidad: lo que se cobra cada mes por buseta. Para cada buseta el admin elige
-- quién la paga (y la ve en Mi buseta): el conductor o el propietario; el valor
-- (si no, vale el general `mensualidad` de Gastos fijos, con vigencia) y hasta qué
-- mes vale ese valor propio (ej. 25.000 hasta diciembre de 2026 y desde enero el
-- general de 30.000); desde qué mes se cobra y el día de pago. Cada pago queda
-- registrado por mes.

ALTER TABLE parametro DROP CONSTRAINT parametro_clave_check;
ALTER TABLE parametro ADD CONSTRAINT parametro_clave_check
  CHECK (clave IN (
    'porcentaje_empresa', 'porcentaje_reposicion',
    'salario_conductor', 'prestaciones_conductor', 'seguridad_social_conductor',
    'valor_relevo', 'fondo_fijo_arriendo', 'seguro_contractual', 'mensualidad'
  ));

INSERT INTO parametro (clave, valor, vigente_desde) VALUES ('mensualidad', 30000, '2026-01-01');

CREATE TABLE mensualidad (
  buseta_id        BIGINT      PRIMARY KEY REFERENCES buseta (id),
  paga             TEXT        NOT NULL DEFAULT 'conductor' CHECK (paga IN ('conductor', 'propietario')),
  valor            BIGINT      CHECK (valor > 0),   -- null = el general
  valor_hasta      DATE,                            -- último mes con ese valor (día 1); null = sin fin
  desde            DATE        NOT NULL,            -- primer mes que se cobra (día 1)
  dia_pago         INT         NOT NULL DEFAULT 5 CHECK (dia_pago BETWEEN 1 AND 28),
  activo           BOOLEAN     NOT NULL DEFAULT TRUE,
  actualizado_por  BIGINT      NOT NULL REFERENCES usuario (id),
  actualizado_en   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE pago_mensualidad (
  id              BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  buseta_id       BIGINT      NOT NULL REFERENCES buseta (id),
  anio            INT         NOT NULL,
  mes             INT         NOT NULL CHECK (mes BETWEEN 1 AND 12),
  valor           BIGINT      NOT NULL CHECK (valor > 0),
  fecha           DATE        NOT NULL,
  registrado_por  BIGINT      NOT NULL REFERENCES usuario (id),
  creado_en       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (buseta_id, anio, mes)
);

ALTER TABLE mensualidad      ENABLE ROW LEVEL SECURITY;
ALTER TABLE pago_mensualidad ENABLE ROW LEVEL SECURITY;
