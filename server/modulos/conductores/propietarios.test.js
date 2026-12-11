import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { crearApp } from '../../app.js';
import { crearBdPrueba, crearUsuario, iniciarServidor } from '../../compartido/test/helpers.js';
import { armarRecordatorios } from '../notificaciones/recordatorios.js';

let db;
let servidor;
let admin;
let carlos;
let duena;

before(async () => {
  db = await crearBdPrueba();
  await db.exec(`
    INSERT INTO buseta (numero_interno, placa) VALUES ('2045', 'SJU465');
    INSERT INTO buseta (numero_interno, placa) VALUES ('2055', 'ASC245');
    INSERT INTO buseta (numero_interno, placa) VALUES ('2033', 'SOT112');
  `);
  admin = await crearUsuario(db, { usuario: 'admin' });
  carlos = await crearUsuario(db, { usuario: 'carlos', rol: 'conductor', busetaId: 2 });
  duena = await crearUsuario(db, { usuario: 'marta', rol: 'propietario' });
  servidor = await iniciarServidor(crearApp({ db }));
});

after(() => servidor.cerrar());

// Como servidor.pedir, pero con la buseta elegida en el encabezado X-Buseta.
async function pedir(metodo, ruta, quien, { cuerpo, buseta } = {}) {
  const res = await fetch(`${servidor.base}/api${ruta}`, {
    method: metodo,
    headers: {
      'Content-Type': 'application/json',
      ...(quien && { Cookie: quien.cookie }),
      ...(buseta && { 'X-Buseta': String(buseta) }),
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  return { status: res.status, cuerpo: await res.json().catch(() => null) };
}

async function asignarPropietario(busetaId, propietarioId) {
  const { buseta } = (await pedir('GET', `/busetas/${busetaId}`, admin)).cuerpo;
  const { numeroInterno, placa, modelo, tieneCupo, valorArriendo, activo } = buseta;
  return pedir('PUT', `/busetas/${busetaId}`, admin, {
    cuerpo: { numeroInterno, placa, modelo, tieneCupo, valorArriendo, activo, propietarioId },
  });
}

test('el admin crea un propietario (sin buseta de conductor)', async () => {
  const r = await pedir('POST', '/conductores', admin, {
    cuerpo: { usuario: 'pedro.dueno', nombre: 'Pedro Dueño', rol: 'propietario', busetaId: 1 },
  });
  assert.equal(r.status, 201);
  assert.equal(r.cuerpo.conductor.rol, 'propietario');
  assert.equal(r.cuerpo.conductor.busetaId, null);
  assert.ok(r.cuerpo.password);
});

test('solo un propietario activo se asigna a una buseta', async () => {
  const conConductor = await asignarPropietario(1, carlos.id);
  assert.equal(conConductor.status, 400);
  assert.ok(conConductor.cuerpo.campos.propietarioId);

  assert.equal((await asignarPropietario(1, duena.id)).status, 200);
  const r = await asignarPropietario(2, duena.id);
  assert.deepEqual(r.cuerpo.buseta.propietario, { id: duena.id, nombre: 'Nombre marta' });

  // Editar sin propietarioId no lo quita.
  const { buseta } = (await pedir('GET', '/busetas/2', admin)).cuerpo;
  const { numeroInterno, placa, modelo, tieneCupo, valorArriendo, activo } = buseta;
  const sinCampo = await pedir('PUT', '/busetas/2', admin, {
    cuerpo: { numeroInterno, placa, modelo, tieneCupo, valorArriendo, activo },
  });
  assert.equal(sinCampo.cuerpo.buseta.propietario.id, duena.id);

  const lista = (await pedir('GET', '/conductores', admin)).cuerpo.conductores;
  assert.deepEqual(
    lista.find((u) => u.id === duena.id).busetasPropias.map((b) => b.numeroInterno),
    ['2045', '2055'],
  );
});

test('el propietario ve sus busetas y elige una (nunca una ajena)', async () => {
  const yo = (await pedir('GET', '/auth/yo', duena)).cuerpo.usuario;
  assert.deepEqual(
    yo.busetas.map((b) => b.numeroInterno),
    ['2045', '2055'],
  );
  assert.equal(yo.busetaId, 1, 'por defecto, la primera');

  assert.equal((await pedir('GET', '/mi-buseta', duena)).cuerpo.buseta.numeroInterno, '2045');
  assert.equal((await pedir('GET', '/mi-buseta', duena, { buseta: 2 })).cuerpo.buseta.numeroInterno, '2055');
  // La 2033 no es suya: le muestra la primera de las suyas.
  assert.equal((await pedir('GET', '/mi-buseta', duena, { buseta: 3 })).cuerpo.buseta.numeroInterno, '2045');
});

test('ve el producido de la buseta con los días de cualquier conductor', async () => {
  await pedir('PUT', '/producido/2/2026-10-05', admin, { cuerpo: { ingreso: 600000 } });
  const r = await pedir('GET', '/producido/mio?anio=2026&mes=10', duena, { buseta: 2 });
  assert.equal(r.status, 200);
  assert.equal(r.cuerpo.buseta.numeroInterno, '2055');
  assert.equal(r.cuerpo.dias.length, 1);
  assert.equal(r.cuerpo.resumen.bruto, 600000);
  assert.equal((await pedir('GET', '/rentabilidad/mia?anio=2026', duena, { buseta: 2 })).status, 200);
});

test('registra facturas en la buseta elegida', async () => {
  const r = await pedir('POST', '/facturas', duena, {
    buseta: 2,
    cuerpo: { fecha: '2026-10-06', categoria: 'mantenimiento', descripcion: 'Llantas', precio: 900000 },
  });
  assert.equal(r.status, 201);
  assert.equal(r.cuerpo.factura.busetaId, 2);
  assert.equal(r.cuerpo.factura.editable, true);
  const lista = await pedir('GET', '/facturas?anio=2026&mes=10', duena, { buseta: 2 });
  assert.equal(lista.cuerpo.facturas.length, 1);
  const otra = await pedir('GET', '/facturas?anio=2026&mes=10', duena, { buseta: 1 });
  assert.equal(otra.cuerpo.facturas.length, 0);
});

test('en el ranking se marcan todas sus busetas', async () => {
  const { busetas } = (await pedir('GET', '/ranking?anio=2026&mes=10', duena)).cuerpo;
  assert.deepEqual(
    busetas.filter((b) => b.propia).map((b) => b.numeroInterno).sort(),
    ['2045', '2055'],
  );
});

test('resumen de todas sus busetas', async () => {
  const r = await pedir('GET', '/rentabilidad/mis-busetas', duena);
  assert.equal(r.status, 200);
  assert.equal(r.cuerpo.busetas.length, 2);
  assert.equal(r.cuerpo.total.anio.bruto, r.cuerpo.busetas.reduce((t, b) => t + b.anio.bruto, 0));
  assert.equal((await pedir('GET', '/rentabilidad/mis-busetas', carlos)).status, 403);
});

test('no entra a lo del admin ni registra entregas de Colpass', async () => {
  assert.equal((await pedir('GET', '/busetas', duena)).status, 403);
  assert.equal((await pedir('GET', '/producido?busetaId=1&anio=2026&mes=10', duena)).status, 403);
  assert.equal((await pedir('POST', '/colpass/mio/entregas', duena, { cuerpo: { valor: 1 } })).status, 403);
  assert.equal((await pedir('GET', '/colpass/mio', duena)).status, 200);
});

test('al dejar de ser propietario, sus busetas quedan sin dueño', async () => {
  const pedro = (await pedir('GET', '/conductores', admin)).cuerpo.conductores.find((u) => u.usuario === 'pedro.dueno');
  await asignarPropietario(3, pedro.id);
  const r = await pedir('PUT', `/conductores/${pedro.id}`, admin, {
    cuerpo: { usuario: 'pedro.dueno', nombre: 'Pedro Dueño', rol: 'conductor', busetaId: null, activo: true },
  });
  assert.equal(r.cuerpo.conductor.rol, 'conductor');
  assert.equal((await pedir('GET', '/busetas/3', admin)).cuerpo.buseta.propietario, null);
});

test('los recordatorios también le llegan al propietario (con la buseta en la dirección)', () => {
  const avisos = armarRecordatorios({
    hoy: '2026-12-01',
    usuarios: [
      { id: 1, rol: 'admin', busetaId: null },
      { id: 2, rol: 'conductor', busetaId: 7 },
      { id: 3, rol: 'propietario', busetaId: null },
    ],
    busetas: [
      {
        id: 7,
        numeroInterno: '2045',
        activo: true,
        propietario: { id: 3, nombre: 'Marta' },
        documentos: { soat: { fecha: '2026-12-08', dias: 7, estado: 'por_vencer' } },
      },
    ],
    flota: [{ id: 7, kilometraje: null, estados: [] }],
    colpass: [],
    producidoNuevo: [{ busetaId: 7, dias: 2, desde: '2026-11-29', hasta: '2026-11-30', producido: 1200000 }],
  });
  const deMarta = avisos.filter((a) => a.usuarioId === 3);
  assert.deepEqual(deMarta.map((a) => a.tipo).sort(), ['documento', 'producido']);
  assert.ok(deMarta.every((a) => a.url.includes('buseta=7')));
  assert.match(deMarta.find((a) => a.tipo === 'producido').titulo, /2045/);
  // El kilometraje es tarea del conductor.
  assert.ok(avisos.some((a) => a.usuarioId === 2 && a.tipo === 'kilometraje'));
  assert.ok(!deMarta.some((a) => a.tipo === 'kilometraje'));
});

test('un conductor también puede ser dueño: ve la suya como conductor y las suyas como dueño', async () => {
  // Carlos maneja la 2055 (id 2). Se marca "también propietario" y se le da la 2033 (id 3).
  const r = await pedir('PUT', `/conductores/${carlos.id}`, admin, {
    cuerpo: { usuario: 'carlos', nombre: 'Nombre carlos', rol: 'conductor', tambienPropietario: true, busetaId: 2, activo: true },
  });
  assert.equal(r.status, 200);
  assert.equal(r.cuerpo.conductor.tambienPropietario, true);
  assert.equal((await asignarPropietario(3, carlos.id)).status, 200, 'ya se puede elegir como dueño');

  const yo = (await pedir('GET', '/auth/yo', carlos)).cuerpo.usuario;
  assert.deepEqual(
    yo.busetas.map((b) => b.numeroInterno),
    ['2055', '2033'],
    'primero la que maneja',
  );
  assert.equal(yo.busetaId, 2);
  assert.equal((await pedir('GET', '/mi-buseta', carlos, { buseta: 3 })).cuerpo.buseta.numeroInterno, '2033');
  // En la 2033 es dueño: no registra entregas de Colpass ahí (eso es del conductor de esa buseta).
  await db.query('INSERT INTO colpass (buseta_id, desde) VALUES (3, $1) ON CONFLICT DO NOTHING', ['2026-01-01']);
  const entrega = await pedir('POST', '/colpass/mio/entregas', carlos, { buseta: 3, cuerpo: { valor: 1000 } });
  assert.equal(entrega.status, 403);
  // Ve el resumen de sus busetas y en el ranking salen las dos.
  assert.equal((await pedir('GET', '/rentabilidad/mis-busetas', carlos)).cuerpo.busetas.length, 2);
  const propias = (await pedir('GET', '/ranking?anio=2026&mes=10', carlos)).cuerpo.busetas.filter((b) => b.propia);
  assert.deepEqual(propias.map((b) => b.numeroInterno).sort(), ['2033', '2055']);

  // Si deja de ser también dueño, la 2033 queda sin dueño.
  await pedir('PUT', `/conductores/${carlos.id}`, admin, {
    cuerpo: { usuario: 'carlos', nombre: 'Nombre carlos', rol: 'conductor', tambienPropietario: false, busetaId: 2, activo: true },
  });
  assert.equal((await pedir('GET', '/busetas/3', admin)).cuerpo.buseta.propietario, null);
});
