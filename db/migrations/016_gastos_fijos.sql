-- 016_gastos_fijos.sql
-- La nómina del conductor deja de ser un solo valor (sueldo_conductor) y se
-- separa como en la liquidación de la cooperativa: salario, prestaciones sociales
-- y seguridad social. El admin cambia estos y los demás gastos fijos desde
-- Producido → "Gastos fijos", eligiendo el mes desde el que rigen (cada cambio es
-- una fila nueva en parametro; los meses anteriores no cambian).
--
-- El único sueldo_conductor (3.066.000 desde 2026-01-01) se reparte en salario
-- 2.200.000 (el de la liquidación) y prestaciones y seguridad social redondeadas
-- a miles (469.864 y 397.009 en la de julio): suman lo mismo, ningún mes cambia.

ALTER TABLE parametro DROP CONSTRAINT parametro_clave_check;

INSERT INTO parametro (clave, valor, vigente_desde)
SELECT c.clave, c.valor, p.vigente_desde
  FROM parametro p
 CROSS JOIN (VALUES
   ('salario_conductor', 2200000),
   ('prestaciones_conductor', 469000),
   ('seguridad_social_conductor', 397000)
 ) AS c (clave, valor)
 WHERE p.clave = 'sueldo_conductor';

DELETE FROM parametro WHERE clave = 'sueldo_conductor';

ALTER TABLE parametro ADD CONSTRAINT parametro_clave_check
  CHECK (clave IN (
    'porcentaje_empresa', 'porcentaje_reposicion',
    'salario_conductor', 'prestaciones_conductor', 'seguridad_social_conductor',
    'valor_relevo', 'fondo_fijo_arriendo', 'seguro_contractual'
  ));
