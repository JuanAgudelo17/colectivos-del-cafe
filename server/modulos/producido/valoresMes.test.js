import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { crearApp } from '../../app.js';
import { crearBdPrueba, crearUsuario, iniciarServidor } from '../../compartido/test/helpers.js';
import { calcularResumen } from './calculo.js';

let db;
let servidor;
let admin;
let carlos;

before(async () => {
  db = await crearBdPrueba();
  await db.exec(`
    INSERT INTO buseta (numero_interno, placa, tiene_cupo, valor_arriendo) VALUES ('2007', 'TXA235', false, 300000);
    INSERT INTO buseta (numero_interno, placa) VALUES ('2033', 'SOT112');
  `);
  admin = await crearUsuario(db, { usuario: 'admin' });
  carlos = await crearUsuario(db, { usuario: 'carlos', rol: 'conductor', busetaId: 1 });
  servidor = await iniciarServidor(crearApp({ db }));
});

after(() => servidor.cerrar());

const pedir = (metodo, ruta, quien, cuerpo) => servidor.pedir(metodo, `/api${ruta}`, quien?.cookie, cuerpo);
const SEPTIEMBRE = { anio: 2026, mes: 9 };
// Nómina de la liquidación de septiembre de la 2007.
const NOMINA_2007 = { salario_conductor: 2_000_000, prestaciones_conductor: 426_205, seguridad_social_conductor: 356_309 };

test('cálculo: los valores del mes mandan sobre los generales', () => {
  const parametros = {
    salario_conductor: '2200000',
    prestaciones_conductor: '469000',
    seguridad_social_conductor: '397000',
    porcentaje_empresa: '0.2',
    fondo_fijo_arriendo: '70000',
    seguro_contractual: '150000',
  };
  const base = { dias: [{ ingreso: 1_000_000 }], parametros, buseta: { tieneCupo: false, valorArriendo: 300000 }, mes: 9 };
  const general = calcularResumen(base);
  assert.equal(general.conductor, 3_066_000);
  assert.equal(general.seguroContractual, 0, 'en septiembre no hay seguro');

  const r = calcularResumen({
    ...base,
    valoresMes: { ...NOMINA_2007, valor_arriendo: 250_000, fondo_fijo_arriendo: 55_000, porcentaje_empresa: 0.18, seguro_contractual: 90_000 },
  });
  assert.equal(r.conductor, 2_782_514);
  assert.equal(r.arriendo, 250_000);
  assert.equal(r.reposicion, 55_000);
  assert.equal(r.empresa, 180_000);
  assert.equal(r.seguroContractual, 90_000, 'puesto para el mes, se cobra aunque sea septiembre');
});

test('solo el admin cambia los valores de un mes', async () => {
  assert.equal((await pedir('PUT', '/producido/1/valores', carlos, { ...SEPTIEMBRE, valores: {} })).status, 403);
  const r = await pedir('PUT', '/producido/1/valores', admin, {
    ...SEPTIEMBRE,
    valores: { salario_conductor: 1.5, porcentaje_empresa: 150, inventado: 3 },
  });
  assert.equal(r.status, 400);
  assert.deepEqual(Object.keys(r.cuerpo.campos).sort(), ['inventado', 'porcentaje_empresa', 'salario_conductor']);
});

test('la nómina de la liquidación queda solo en esa buseta y ese mes', async () => {
  await pedir('PUT', '/producido/1/2026-09-10', admin, { ingreso: 700000 });
  const r = await pedir('PUT', '/producido/1/valores', admin, { ...SEPTIEMBRE, valores: { ...NOMINA_2007, porcentaje_empresa: 18 } });
  assert.equal(r.status, 200);
  assert.equal(r.cuerpo.resumen.conductor, 2_782_514);
  assert.equal(r.cuerpo.resumen.empresa, 126_000);
  assert.equal(r.cuerpo.porcentajeEmpresa, 0.18);
  assert.deepEqual(r.cuerpo.valoresMes, { ...NOMINA_2007, porcentaje_empresa: 0.18 });
  assert.equal(r.cuerpo.valoresGenerales.salario_conductor, 2_200_000);
  assert.equal(r.cuerpo.valoresGenerales.valor_arriendo, 300_000);

  // Otro mes y otra buseta siguen con los generales.
  const octubre = (await pedir('GET', '/producido?busetaId=1&anio=2026&mes=10', admin)).cuerpo;
  assert.equal(octubre.resumen.conductor, 3_066_000);
  const otra = (await pedir('GET', '/producido?busetaId=2&anio=2026&mes=9', admin)).cuerpo;
  assert.equal(otra.resumen.conductor, 3_066_000);

  // El conductor y la rentabilidad lo ven igual.
  const mio = (await pedir('GET', '/producido/mio?anio=2026&mes=9', carlos)).cuerpo;
  assert.equal(mio.resumen.conductor, 2_782_514);
  assert.equal(mio.valoresMes.salario_conductor, 2_000_000, 'para que su resumen diga "valores de este mes"');
  const anio = (await pedir('GET', '/rentabilidad?anio=2026', admin)).cuerpo;
  assert.equal(anio.busetas.find((b) => b.id === 1).meses.find((m) => m.mes === 9).conductor, 2_782_514);
});

test('null o ausente vuelve al valor general', async () => {
  const r = await pedir('PUT', '/producido/1/valores', admin, { ...SEPTIEMBRE, valores: { salario_conductor: 2_000_000, prestaciones_conductor: null } });
  assert.deepEqual(r.cuerpo.valoresMes, { salario_conductor: 2_000_000 });
  assert.equal(r.cuerpo.resumen.conductor, 2_000_000 + 469_000 + 397_000);
  const limpio = await pedir('PUT', '/producido/1/valores', admin, { ...SEPTIEMBRE, valores: {} });
  assert.deepEqual(limpio.cuerpo.valoresMes, {});
  assert.equal(limpio.cuerpo.resumen.conductor, 3_066_000);
});

test('no se cambian los valores de un mes cerrado', async () => {
  await pedir('PUT', '/producido/1/valores', admin, { ...SEPTIEMBRE, valores: NOMINA_2007 });
  const cierre = await pedir('POST', '/producido/1/cierre', admin, SEPTIEMBRE);
  assert.equal(cierre.status, 201);
  assert.equal(cierre.cuerpo.resumen.conductor, 2_782_514, 'el cierre guarda la nómina del mes');
  assert.equal((await pedir('PUT', '/producido/1/valores', admin, { ...SEPTIEMBRE, valores: {} })).status, 409);
});
