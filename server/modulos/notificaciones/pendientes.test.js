import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anioDelSeguro, pendientesDelAdmin } from './pendientes.js';
import { armarRecordatorios } from './recordatorios.js';

const conFecha = (fecha = '2027-05-01') => ({ fecha, dias: 100, estado: 'vigente' });
const todos = () => ({
  soat: conFecha(),
  tecnomecanica: conFecha(),
  tarjetaOperacion: conFecha(),
  polizaRcc: conFecha(),
  polizaRce: conFecha(),
  extintor: conFecha(),
});
const BUSETAS = [
  { id: 1, numeroInterno: '2033', activo: true, conductor: { id: 9 }, documentos: todos() },
  { id: 2, numeroInterno: '2007', activo: true, conductor: { id: 8 }, documentos: { ...todos(), soat: { fecha: null }, polizaRce: { fecha: null } } },
  { id: 3, numeroInterno: '2045', activo: true, conductor: null, documentos: todos() },
  { id: 4, numeroInterno: '2099', activo: false, conductor: null, documentos: {} },
];
const FLOTA = [
  { id: 1, kilometraje: { fecha: '2026-12-09' } },
  { id: 2, kilometraje: { fecha: '2026-11-20' } },
  { id: 3, kilometraje: null },
];

test('lista lo que falta, lo más importante primero (las inactivas no cuentan)', () => {
  const p = pendientesDelAdmin({
    hoy: '2026-12-11',
    busetas: BUSETAS,
    flota: FLOTA,
    porCerrar: { anio: 2026, mes: 11, busetas: [{ busetaId: 2, numeroInterno: '2007' }] },
    seguroCargado: false,
  });
  assert.deepEqual(
    p.map((x) => x.clave),
    ['cierre', 'seguro', 'documentos', 'kilometraje', 'conductor'],
  );
  assert.equal(p[0].titulo, 'Falta cerrar noviembre');
  assert.equal(p[0].a, '/admin/producido?busetaId=2&anio=2026&mes=11');
  assert.match(p[1].texto, /2027/);
  assert.equal(p[2].texto, '2007: SOAT, RCE');
  assert.equal(p[2].a, '/admin/busetas/2', 'si es una sola, abre esa buseta');
  // El kilometraje solo cuenta busetas con conductor (la 2045 no tiene).
  assert.match(p[3].texto, /^2007:/);
  assert.match(p[4].texto, /^2045/);
});

test('sin nada pendiente, lista vacía; el seguro solo se pide de noviembre a julio', () => {
  const alDia = BUSETAS.slice(0, 1);
  assert.deepEqual(pendientesDelAdmin({ hoy: '2026-12-11', busetas: alDia, flota: FLOTA, seguroCargado: true }), []);
  assert.deepEqual(pendientesDelAdmin({ hoy: '2026-09-15', busetas: alDia, flota: [{ id: 1, kilometraje: { fecha: '2026-09-14' } }], seguroCargado: false }), []);
  assert.equal(anioDelSeguro('2026-12-11'), 2027);
  assert.equal(anioDelSeguro('2027-03-01'), 2027);
});

test('el aviso semanal de pendientes le llega solo al admin, una vez por semana', () => {
  const pendientes = [{ titulo: 'Falta cerrar noviembre' }, { titulo: '1 buseta sin conductor' }];
  const base = {
    usuarios: [
      { id: 1, rol: 'admin', busetaId: null },
      { id: 2, rol: 'conductor', busetaId: 1 },
    ],
    busetas: [],
    flota: [],
    colpass: [],
    pendientes,
  };
  const lunes = armarRecordatorios({ ...base, hoy: '2026-12-07' }).filter((a) => a.tipo === 'pendientes');
  const jueves = armarRecordatorios({ ...base, hoy: '2026-12-10' }).filter((a) => a.tipo === 'pendientes');
  assert.equal(lunes.length, 1);
  assert.equal(lunes[0].usuarioId, 1);
  assert.equal(lunes[0].titulo, 'Tienes 2 pendientes');
  assert.equal(lunes[0].cuerpo, 'Falta cerrar noviembre · 1 buseta sin conductor');
  assert.equal(lunes[0].clave, jueves[0].clave, 'misma semana, misma clave: no se repite');
});

test('mensualidad: aviso 3 días antes a quien la paga y semanal si está vencida; producido bajo al admin', () => {
  const base = {
    usuarios: [
      { id: 1, rol: 'admin', busetaId: null },
      { id: 2, rol: 'conductor', busetaId: 5 },
      { id: 3, rol: 'propietario', busetaId: null },
    ],
    busetas: [
      { id: 5, numeroInterno: '2031', activo: true, propietario: { id: 3 }, documentos: {} },
      { id: 6, numeroInterno: '2007', activo: true, propietario: { id: 3 }, documentos: {} },
    ],
    flota: [],
    colpass: [],
  };
  const avisos = armarRecordatorios({
    ...base,
    hoy: '2026-12-03',
    mensualidades: [
      { busetaId: 5, paga: 'conductor', actual: { anio: 2026, mes: 12, vence: '2026-12-05', valor: 25000, estado: 'pendiente' }, mesesVencidos: 0, deuda: 0 },
      { busetaId: 6, paga: 'propietario', actual: { anio: 2026, mes: 12, vence: '2026-12-20', valor: 30000, estado: 'pendiente' }, mesesVencidos: 2, deuda: 60000 },
    ],
    bajoMeta: [{ busetaId: 5, numeroInterno: '2031', meta: 450000, dias: [{ ingreso: 300000 }, { ingreso: 320000 }, { ingreso: 280000 }] }],
  });
  const mens = avisos.filter((a) => a.tipo === 'mensualidad');
  assert.deepEqual(
    mens.map((a) => [a.usuarioId, a.titulo]),
    [
      [2, 'Tu mensualidad vence el 05/12/2026'],
      [3, 'Tienes 2 mensualidades vencidas'],
    ],
  );
  assert.match(mens[1].url, /buseta=6/);
  const bajo = avisos.filter((a) => a.clave.startsWith('bajo:'));
  assert.equal(bajo.length, 1);
  assert.equal(bajo[0].usuarioId, 1);
  assert.match(bajo[0].cuerpo, /\$ 450\.000/);
});
