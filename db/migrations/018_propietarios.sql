-- 018_propietarios.sql
-- Propietarios (los dueños de las busetas). Ven lo mismo que el conductor de cada
-- buseta suya (Mi buseta, Mi producido, Rentabilidad, Facturas, Documentos y
-- Ranking) y pueden registrar facturas. Un propietario puede tener varias busetas;
-- cada buseta tiene a lo sumo un propietario (lo asigna el admin en Busetas).
ALTER TABLE usuario DROP CONSTRAINT usuario_rol_check;
ALTER TABLE usuario ADD CONSTRAINT usuario_rol_check CHECK (rol IN ('admin', 'conductor', 'propietario'));

ALTER TABLE buseta ADD COLUMN propietario_id BIGINT REFERENCES usuario (id);
CREATE INDEX buseta_propietario ON buseta (propietario_id);
