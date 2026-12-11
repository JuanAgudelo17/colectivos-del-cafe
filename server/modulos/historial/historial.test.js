import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { crearApp } from '../../app.js';
import { describir } from '../../compartido/auditoria.js';
import { crearBdPrueba, crearUsuario, iniciarServidor } from '../../compartido/test/helpers.js';

test('describir: arma el texto según la ruta y nunca guarda contraseñas', () => {
  const dia = describir({ metodo: 'PUT', ruta: '/api/producido/3/2026-12-05', cuerpo: { ingreso: 600000, peajes: 84800, salidas: 14200, acpm: 90000 } });
  assert.equal(dia.entidad, 'producido');
  assert.equal(dia.busetaId, 3);
  assert.equal(dia.resumen, 'Editó el día 05/12: producido $ 600.000, peajes $ 84.800, salidas $ 14.200, ACPM $ 90.000');

  const gasto = describir({ metodo: 'PUT', ruta: '/api/producido/gastos-fijos/salario_conductor', cuerpo: { valor: 2000000, anio: 2026, mes: 11 } });
  assert.equal(gasto.resumen, 'Cambió salario a $ 2.000.000 desde 11/2026');

  const clave = describir({ metodo: 'POST', ruta: '/api/auth/cambiar-password', cuerpo: { actual: 'x', nueva: 'y' } });
  assert.equal(clave.resumen, 'Cambió su contraseña');
  assert.deepEqual(clave.detalle, {}, 'sin las contraseñas');

  const factura = describir({ metodo: 'POST', ruta: '/api/facturas', cuerpo: { descripcion: 'Llanta', precio: 900000 }, busetaSesion: 7 });
  assert.equal(factura.busetaId, 7, 'la del conductor que la registró');

  assert.equal(describir({ metodo: 'POST', ruta: '/api/auth/login', cuerpo: {} }), null, 'entrar no es un cambio');
  assert.equal(describir({ metodo: 'POST', ruta: '/api/notificaciones/leidas', cuerpo: {} }), null);
});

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

const pedir = (metodo, ruta, quien, cuerpo) => servidor.pedir(metodo, `/api${ruta}`, quien?.cookie, cuerpo);

test('cada cambio que sale bien queda en el historial; los que fallan no', async () => {
  assert.equal((await pedir('PUT', '/producido/1/2026-10-05', admin, { ingreso: 650000 })).status, 200);
  assert.equal((await pedir('PUT', '/producido/1/2026-10-06', admin, { ingreso: -1 })).status, 400);
  assert.equal((await pedir('POST', '/mantenimiento/1/kilometraje', carlos, { fecha: '2026-10-07', kilometraje: 152340 })).status, 201);

  const { cambios } = (await pedir('GET', '/historial', admin)).cuerpo;
  assert.equal(cambios.length, 2);
  assert.equal(cambios[0].resumen, 'Reportó 152.340 km');
  assert.equal(cambios[0].usuario, 'Nombre carlos');
  assert.equal(cambios[1].numeroInterno, '2033');
  assert.match(cambios[1].resumen, /Editó el día 05\/10: producido \$ 650\.000/);
});

test('se filtra por buseta, usuario o tipo; solo lo ve el admin', async () => {
  const deCarlos = (await pedir('GET', `/historial?usuarioId=${carlos.id}`, admin)).cuerpo.cambios;
  assert.equal(deCarlos.length, 1);
  const producido = (await pedir('GET', '/historial?entidad=producido', admin)).cuerpo.cambios;
  assert.equal(producido.length, 1);
  assert.equal((await pedir('GET', '/historial', carlos)).status, 403);
});
