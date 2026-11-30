-- 017_nomina_por_dias.sql
-- Nómina del conductor por días: cuando una buseta trabaja solo parte del mes
-- (ej. empezó el 16: una quincena), el admin elige en Producido cuántos días se
-- cobran. Salario, prestaciones y seguridad social se cobran por días sobre un mes
-- de 30 (como la nómina en Colombia: 15 días = la mitad). Lo demás sigue completo.
-- Sin fila = mes completo (30 días).
CREATE TABLE nomina_parcial (
  buseta_id   BIGINT      NOT NULL REFERENCES buseta (id),
  anio        INT         NOT NULL,
  mes         INT         NOT NULL CHECK (mes BETWEEN 1 AND 12),
  dias        INT         NOT NULL CHECK (dias BETWEEN 0 AND 29),
  creado_por  BIGINT      NOT NULL REFERENCES usuario (id),
  creado_en   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (buseta_id, anio, mes)
);

ALTER TABLE nomina_parcial ENABLE ROW LEVEL SECURITY;
