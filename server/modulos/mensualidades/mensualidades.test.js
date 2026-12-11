import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { crearApp } from '../../app.js';
import { hoyBogota } from '../../compartido/fecha.js';
import { crearBdPrueba, crearUsuario, iniciarServidor } from '../../compartido/test/helpers.js';
import { estadoMensualidad, valorDelMes } from './estado.js';

const HISTORIAL = [
  { valor: 30000, vigenteDesde: '2026-01-01' },
  { valor: 35000, vigenteDesde: '2027-06-01' },
];
const CONFIG = { paga: 'conductor', valor: 25000, valorHasta: '2026-12-01', desde: '2026-09-01', diaPago: 5, activo: true };

test('valor del mes: el propio hasta su mes, después el general vigente', () => {
  assert.equal(valorDelMes(CONFIG, HISTORIAL, 2026, 12), 25000);
  assert.equal(valorDelMes(CONFIG, HISTORIAL, 2027, 1), 30000, 'en enero se unifica a 30.000');
  assert.equal(valorDelMes(CONFIG, HISTORIAL, 2027, 7), 35000);
  assert.equal(valorDelMes({ ...CONFIG, valor: null }, HISTORIAL, 2026, 10), 30000);
  assert.equal(valorDelMes({ ...CONFIG, valorHasta: null }, HISTORIAL, 2027, 7), 25000, 'sin "hasta", siempre el propio');
});

test('estado: pagada, vencida (pasó el día de pago) o pendiente; deuda y el próximo por pagar', () => {
  const e = estadoMensualidad({
    config: CONFIG,
    pagos: [{ id: 1, anio: 2026, mes: 9, valor: 25000, fecha: '2026-09-03' }],
    historial: HISTORIAL,
    hoy: '2026-12-03',
  });
  assert.deepEqual(
    e.meses.map((m) => [m.mes, m.estado]),
    [
      [9, 'pagada'],
      [10, 'vencida'],
      [11, 'vencida'],
      [12, 'pendiente'],
    ],
  );
  assert.equal(e.actual.vence, '2026-12-05');
  assert.equal(e.deuda, 50000);
  assert.equal(e.mesesVencidos, 2);
  assert.deepEqual([e.porPagar.anio, e.porPagar.mes], [2026, 10]);
  // El día 6, diciembre también queda vencido.
  assert.equal(estadoMensualidad({ config: CONFIG, pagos: [], historial: HISTORIAL, hoy: '2026-12-06' }).actual.estado, 'vencida');
});

test('meses que no se cobran: no suman deuda ni son el próximo por pagar', () => {
  // La 2031: junio, julio y agosto; septiembre a noviembre no se cobran; diciembre sí.
  const e = estadoMensualidad({
    config: { ...CONFIG, desde: '2026-06-01', valor: null, valorHasta: null },
    pagos: [6, 7, 8].map((mes, i) => ({ id: i + 1, anio: 2026, mes, valor: 30000, fecha: `2026-0${mes}-02` })),
    libres: [9, 10, 11].map((mes) => ({ anio: 2026, mes })),
    historial: HISTORIAL,
    hoy: '2026-12-11',
    ultimos: 12,
  });
  assert.deepEqual(
    e.meses.map((m) => m.estado),
    ['pagada', 'pagada', 'pagada', 'libre', 'libre', 'libre', 'vencida'],
  );
  assert.equal(e.deuda, 30000);
  assert.equal(e.mesesVencidos, 1);
  assert.deepEqual([e.porPagar.anio, e.porPagar.mes], [2026, 12]);
});

// ---- API ------------------------------------------------------------------------
let db;
let servidor;
let admin;
let carlos;
let duena;

before(async () => {
  db = await crearBdPrueba();
  await db.exec(`INSERT INTO buseta (numero_interno, placa) VALUES ('2045', 'SJU465'), ('2033', 'SOT112');`);
  admin = await crearUsuario(db, { usuario: 'admin' });
  carlos = await crearUsuario(db, { usuario: 'carlos', rol: 'conductor', busetaId: 1 });
  duena = await crearUsuario(db, { usuario: 'marta', rol: 'propietario' });
  await db.query('UPDATE buseta SET propietario_id = $1 WHERE id = 1', [duena.id]);
  servidor = await iniciarServidor(crearApp({ db }));
});

after(() => servidor.cerrar());

const pedir = (metodo, ruta, quien, cuerpo) => servidor.pedir(metodo, `/api/mensualidades${ruta}`, quien?.cookie, cuerpo);
const esteMes = hoyBogota().slice(0, 7);
const [anio, mes] = esteMes.split('-').map(Number);

test('sin configurar, nadie ve la tarjeta; solo el admin configura', async () => {
  assert.equal((await pedir('GET', '/mia', carlos)).cuerpo.mensualidad, null);
  assert.equal((await pedir('PUT', '/1', carlos, { paga: 'conductor', desde: esteMes, diaPago: 5 })).status, 403);
  const mala = await pedir('PUT', '/1', admin, { paga: 'nadie', desde: 'x', diaPago: 40 });
  assert.equal(mala.status, 400);
  assert.ok(mala.cuerpo.campos.paga && mala.cuerpo.campos.desde && mala.cuerpo.campos.diaPago);
});

test('la ve solo quien paga: el conductor o el propietario', async () => {
  const r = await pedir('PUT', '/1', admin, { paga: 'conductor', valor: 25000, desde: esteMes, diaPago: 28 });
  assert.equal(r.status, 200);
  const deCarlos = (await pedir('GET', '/mia', carlos)).cuerpo.mensualidad;
  assert.equal(deCarlos.actual.valor, 25000);
  assert.equal(deCarlos.paga, 'conductor');
  assert.equal((await pedir('GET', '/mia', duena)).cuerpo.mensualidad, null);

  await pedir('PUT', '/1', admin, { paga: 'propietario', valor: 25000, desde: esteMes, diaPago: 28 });
  assert.equal((await pedir('GET', '/mia', carlos)).cuerpo.mensualidad, null);
  assert.equal((await pedir('GET', '/mia', duena)).cuerpo.mensualidad.paga, 'propietario');
});

test('el admin registra el pago del mes (con su valor) y lo puede quitar', async () => {
  const r = await pedir('POST', '/1/pagos', admin, { anio, mes });
  assert.equal(r.status, 201);
  assert.equal(r.cuerpo.pagos[0].valor, 25000);
  assert.equal((await pedir('POST', '/1/pagos', admin, { anio, mes })).status, 409);
  assert.equal((await pedir('GET', '/mia', duena)).cuerpo.mensualidad.actual.estado, 'pagada');

  const lista = (await pedir('GET', '', admin)).cuerpo;
  assert.equal(lista.general, 30000);
  const b1 = lista.busetas.find((b) => b.id === 1);
  assert.equal(b1.estado.actual.estado, 'pagada');
  assert.equal(lista.busetas.find((b) => b.id === 2).config, null);

  const quitar = await pedir('DELETE', `/1/pagos/${r.cuerpo.pagos[0].id}`, admin);
  assert.deepEqual(quitar.cuerpo.pagos, []);
  assert.equal((await pedir('POST', '/2/pagos', admin, { anio, mes })).status, 400, 'sin configurar no hay pagos');
});

test('el admin escoge qué meses no se cobran (por año o uno por uno)', async () => {
  await pedir('PUT', '/1', admin, { paga: 'propietario', valor: 25000, desde: `${anio - 1}-01`, diaPago: 28 });
  const r = await pedir('PUT', '/1/libres', admin, { anio: anio - 1, meses: [9, 10, 11] });
  assert.equal(r.status, 200);
  assert.deepEqual(r.cuerpo.libres.map((l) => l.mes), [9, 10, 11]);
  const uno = await pedir('PUT', `/1/meses/${anio - 1}/10`, admin, { cobrar: true });
  assert.deepEqual(uno.cuerpo.libres.map((l) => l.mes), [9, 11]);
  const lista = (await pedir('GET', '', admin)).cuerpo.busetas.find((b) => b.id === 1);
  assert.deepEqual(lista.libres.map((l) => l.mes), [9, 11]);
  assert.equal((await pedir('PUT', '/1/libres', carlos, { anio, meses: [] })).status, 403);
});
