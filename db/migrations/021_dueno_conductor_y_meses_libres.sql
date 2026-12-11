-- 021_dueno_conductor_y_meses_libres.sql
-- 1. Conductor y propietario a la vez (ej. Carlos maneja la 2007 y es su dueño):
--    un conductor con `tambien_propietario` se puede elegir como propietario de
--    busetas. Ve su buseta como conductor y las suyas como dueño (con el selector).
-- 2. Mensualidad con meses que no se cobran (no siempre son seguidos: ej. junio,
--    julio, agosto y otra vez diciembre). Sin fila = ese mes se cobra.

ALTER TABLE usuario ADD COLUMN tambien_propietario BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE mensualidad_mes_libre (
  buseta_id  BIGINT NOT NULL REFERENCES buseta (id),
  anio       INT    NOT NULL,
  mes        INT    NOT NULL CHECK (mes BETWEEN 1 AND 12),
  PRIMARY KEY (buseta_id, anio, mes)
);

ALTER TABLE mensualidad_mes_libre ENABLE ROW LEVEL SECURITY;
