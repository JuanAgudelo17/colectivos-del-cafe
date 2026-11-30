import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { crearApp } from '../../app.js';
import { crearBdPrueba, crearUsuario, iniciarServidor } from '../../compartido/test/helpers.js';

let db;
let servidor;
let admin;
let carlos;

before(async () => {
  db = await crearBdPrueba();
  await db.exec(`INSERT INTO buseta (numero_interno, placa) VALUES ('2033', 'SOT112');`);
  admin = await crearUsuario(db, { usuario: 'admin' });
  carlos = await crearUsuario(db, { usuario: 'carlos', rol: 'conductor', busetaId: 1 });
  servidor = await iniciarServidor(crearApp({ db }));
});

after(() => servidor.cerrar());

const pedir = (metodo, ruta, quien, cuerpo) => servidor.pedir(metodo, `/api/producido${ruta}`, quien?.cookie, cuerpo);
const vigencias = (gastos, clave) => gastos.filter((g) => g.clave === clave).map((g) => [g.vigenteDesde, g.valor]);
const conductorDelMes = async (anio, mes) =>
  (await pedir('GET', `/?busetaId=1&anio=${anio}&mes=${mes}`, admin)).cuerpo.resumen;

test('solo el admin ve y cambia los gastos fijos', async () => {
  assert.equal((await pedir('GET', '/gastos-fijos', carlos)).status, 403);
  assert.equal((await pedir('PUT', '/gastos-fijos/salario_conductor', carlos, { valor: 1, anio: 2026, mes: 1 })).status, 403);
  assert.equal((await pedir('GET', '/gastos-fijos', null)).status, 401);
});

test('la nómina del conductor va separada y suma lo de antes', async () => {
  const { cuerpo } = await pedir('GET', '/gastos-fijos', admin);
  assert.deepEqual(vigencias(cuerpo.gastos, 'salario_conductor'), [['2026-01-01', 2_200_000]]);
  const r = await conductorDelMes(2026, 10);
  assert.equal(r.conductor, 3_066_000);
  assert.equal(r.salarioConductor + r.prestacionesConductor + r.seguridadSocialConductor, 3_066_000);
});

test('un cambio rige desde el mes elegido; los de antes no cambian', async () => {
  const r = await pedir('PUT', '/gastos-fijos/salario_conductor', admin, { valor: 2_400_000, anio: 2027, mes: 1 });
  assert.equal(r.status, 200);
  assert.deepEqual(vigencias(r.cuerpo.gastos, 'salario_conductor'), [
    ['2026-01-01', 2_200_000],
    ['2027-01-01', 2_400_000],
  ]);
  assert.equal((await conductorDelMes(2026, 12)).conductor, 3_066_000);
  assert.equal((await conductorDelMes(2027, 2)).conductor, 3_266_000);

  // El mismo mes otra vez corrige el valor (no crea otra vigencia).
  const otra = await pedir('PUT', '/gastos-fijos/salario_conductor', admin, { valor: 2_450_000, anio: 2027, mes: 1 });
  assert.deepEqual(vigencias(otra.cuerpo.gastos, 'salario_conductor').at(-1), ['2027-01-01', 2_450_000]);
});

test('los porcentajes llegan de 0 a 100 y se guardan como fracción', async () => {
  const r = await pedir('PUT', '/gastos-fijos/porcentaje_empresa', admin, { valor: 18.5, anio: 2027, mes: 3 });
  assert.deepEqual(vigencias(r.cuerpo.gastos, 'porcentaje_empresa').at(-1), ['2027-03-01', 0.185]);
  assert.equal((await pedir('PUT', '/gastos-fijos/porcentaje_empresa', admin, { valor: 120, anio: 2027, mes: 3 })).status, 400);
});

test('se valida el valor y la clave', async () => {
  assert.equal((await pedir('PUT', '/gastos-fijos/valor_relevo', admin, { valor: 1.5, anio: 2027, mes: 1 })).status, 400);
  assert.equal((await pedir('PUT', '/gastos-fijos/valor_relevo', admin, { valor: -1, anio: 2027, mes: 1 })).status, 400);
  assert.equal((await pedir('PUT', '/gastos-fijos/toString', admin, { valor: 1, anio: 2027, mes: 1 })).status, 404);
});

test('se puede quitar un cambio, pero no el primer valor', async () => {
  const { cuerpo } = await pedir('GET', '/gastos-fijos', admin);
  const salarios = cuerpo.gastos.filter((g) => g.clave === 'salario_conductor');
  assert.equal((await pedir('DELETE', `/gastos-fijos/${salarios[0].id}`, admin)).status, 409);
  const r = await pedir('DELETE', `/gastos-fijos/${salarios[1].id}`, admin);
  assert.equal(r.status, 200);
  assert.deepEqual(vigencias(r.cuerpo.gastos, 'salario_conductor'), [['2026-01-01', 2_200_000]]);
  assert.equal((await conductorDelMes(2027, 2)).conductor, 3_066_000);
});
