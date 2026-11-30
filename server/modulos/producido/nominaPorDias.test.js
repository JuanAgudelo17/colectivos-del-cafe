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
  await db.exec(`INSERT INTO buseta (numero_interno, placa) VALUES ('2045', 'SJU465');`);
  admin = await crearUsuario(db, { usuario: 'admin' });
  carlos = await crearUsuario(db, { usuario: 'carlos', rol: 'conductor', busetaId: 1 });
  servidor = await iniciarServidor(crearApp({ db }));
});

after(() => servidor.cerrar());

const pedir = (metodo, ruta, quien, cuerpo) => servidor.pedir(metodo, `/api${ruta}`, quien?.cookie, cuerpo);
const nomina = (r) => [r.salarioConductor, r.prestacionesConductor, r.seguridadSocialConductor, r.conductor];
const OCTUBRE = { anio: 2026, mes: 10 };

test('cálculo: la nómina se cobra por días sobre un mes de 30', () => {
  const parametros = { salario_conductor: '2200000', prestaciones_conductor: '469000', seguridad_social_conductor: '397000' };
  const base = { dias: [], parametros, buseta: { tieneCupo: true }, mes: 10 };
  assert.deepEqual(nomina(calcularResumen(base)), [2_200_000, 469_000, 397_000, 3_066_000]);
  assert.deepEqual(nomina(calcularResumen({ ...base, diasNomina: 15 })), [1_100_000, 234_500, 198_500, 1_533_000]);
  // Como en la liquidación de agosto de la 2007: 25 días de salario = 1.833.333.
  assert.equal(calcularResumen({ ...base, diasNomina: 25 }).salarioConductor, 1_833_333);
  assert.equal(calcularResumen({ ...base, diasNomina: 0 }).conductor, 0);
});

test('solo el admin elige los días de nómina', async () => {
  assert.equal((await pedir('PUT', '/producido/1/nomina', carlos, { ...OCTUBRE, dias: 15 })).status, 403);
  assert.equal((await pedir('PUT', '/producido/1/nomina', null, { ...OCTUBRE, dias: 15 })).status, 401);
  const r = await pedir('PUT', '/producido/1/nomina', admin, { ...OCTUBRE, dias: 31 });
  assert.equal(r.status, 400);
  assert.ok(r.cuerpo.campos.dias);
});

test('una quincena cobra la mitad de la nómina; lo demás no cambia', async () => {
  await pedir('PUT', '/producido/1/2026-10-20', admin, { ingreso: 600000, peajes: 84800, salidas: 14200, acpm: 90000 });
  const completo = (await pedir('GET', '/producido?busetaId=1&anio=2026&mes=10', admin)).cuerpo;
  assert.equal(completo.diasNomina, null);

  const r = await pedir('PUT', '/producido/1/nomina', admin, { ...OCTUBRE, dias: 15 });
  assert.equal(r.status, 200);
  assert.equal(r.cuerpo.diasNomina, 15);
  assert.deepEqual(nomina(r.cuerpo.resumen), [1_100_000, 234_500, 198_500, 1_533_000]);
  assert.equal(r.cuerpo.resumen.neto, completo.resumen.neto + 1_533_000);
  assert.equal(r.cuerpo.resumen.empresa, completo.resumen.empresa);

  // Otro mes no cambia.
  const noviembre = (await pedir('GET', '/producido?busetaId=1&anio=2026&mes=11', admin)).cuerpo;
  assert.equal(noviembre.diasNomina, null);
});

test('el conductor y la rentabilidad ven la nómina por días', async () => {
  const mio = (await pedir('GET', '/producido/mio?anio=2026&mes=10', carlos)).cuerpo;
  assert.equal(mio.resumen.conductor, 1_533_000);
  assert.equal(mio.diasNomina, 15);
  const anio = (await pedir('GET', '/rentabilidad?anio=2026', admin)).cuerpo;
  const octubre = anio.busetas[0].meses.find((m) => m.mes === 10);
  assert.equal(octubre.conductor, 1_533_000);
});

test('30 días vuelve al mes completo', async () => {
  const r = await pedir('PUT', '/producido/1/nomina', admin, { ...OCTUBRE, dias: 30 });
  assert.equal(r.cuerpo.diasNomina, null);
  assert.equal(r.cuerpo.resumen.conductor, 3_066_000);
});

test('el cierre guarda la nómina por días y el mes cerrado no se cambia', async () => {
  await pedir('PUT', '/producido/1/nomina', admin, { ...OCTUBRE, dias: 15 });
  const cierre = await pedir('POST', '/producido/1/cierre', admin, OCTUBRE);
  assert.equal(cierre.status, 201, JSON.stringify(cierre.cuerpo));
  assert.equal(cierre.cuerpo.resumen.conductor, 1_533_000);
  assert.equal((await pedir('PUT', '/producido/1/nomina', admin, { ...OCTUBRE, dias: 30 })).status, 409);
});
