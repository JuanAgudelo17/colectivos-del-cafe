import { test } from 'node:test';
import assert from 'node:assert/strict';
import { metaDiaria, proyectarMes } from './proyeccion.js';

// Mes en curso al día 10 de 30: el producido y lo que depende de él se triplica;
// lo fijo (sueldo, arriendo, mantenimiento…) queda igual.
const RESUMEN = {
  bruto: 4_000_000,
  empresa: 800_000,
  reposicion: 40_000,
  conductor: 3_066_000,
  peajes: 500_000,
  salidas: 100_000,
  acpm: 600_000,
  relevo: 0,
  arriendo: 0,
  seguroContractual: 0,
  mantenimiento: 200_000,
  bono: 0,
  prestamos: 0,
};

test('con cupo: escala lo variable (incluido el 1 %) y deja lo fijo', () => {
  const p = proyectarMes(RESUMEN, { diasDelMes: 30, diaDeHoy: 10, tieneCupo: true });
  assert.equal(p.bruto, 12_000_000);
  // variables (800+40+500+100+600 mil) × 3 + fijos (3.066.000 + 200.000)
  assert.equal(p.costos, 2_040_000 * 3 + 3_266_000);
  assert.equal(p.neto, 12_000_000 - p.costos);
  assert.deepEqual([p.diasTranscurridos, p.diasDelMes], [10, 30]);
});

test('sin cupo: el fondo fijo y el arriendo no se escalan', () => {
  const sinCupo = { ...RESUMEN, reposicion: 70_000, arriendo: 300_000 };
  const p = proyectarMes(sinCupo, { diasDelMes: 30, diaDeHoy: 10, tieneCupo: false });
  assert.equal(p.costos, 2_000_000 * 3 + 3_066_000 + 300_000 + 70_000 + 200_000);
});

test('muy temprano en el mes, o el último día, no hay proyección', () => {
  assert.equal(proyectarMes(RESUMEN, { diasDelMes: 31, diaDeHoy: 4, tieneCupo: true }), null);
  assert.equal(proyectarMes(RESUMEN, { diasDelMes: 31, diaDeHoy: 31, tieneCupo: true }), null);
});

test('meta del día: cubre los fijos en los días esperados más lo variable por día', () => {
  // 8 días trabajados en 10 corridos de un mes de 30 → se esperan 24 días.
  const r = { ...RESUMEN, diasTrabajados: 8 };
  const m = metaDiaria(r, { diasDelMes: 30, diaDeHoy: 10, tieneCupo: true });
  assert.equal(m.diasEsperados, 24);
  assert.equal(m.promedio, 500_000);
  // porcentaje (800 + 40 mil) / 4 M = 21 %; variables (500+100+600 mil) / 8 = 150.000;
  // fijos 3.266.000 / 24 = 136.083 → (136.083 + 150.000) / 0,79 = 362.130 → 363.000
  assert.equal(m.meta, 363_000);
  // Con la meta, en los 24 días el neto queda en cero (o un poco por encima).
  const bruto = m.meta * 24;
  const neto = bruto * 0.79 - 150_000 * 24 - 3_266_000;
  assert.ok(neto >= 0 && neto < 24_000);
});

test('meta del día: sin cupo el fondo es fijo; sin días trabajados no hay meta', () => {
  const r = { ...RESUMEN, diasTrabajados: 8, reposicion: 70_000, arriendo: 300_000 };
  const conCupo = metaDiaria({ ...r, reposicion: 40_000, arriendo: 0 }, { diasDelMes: 30, diaDeHoy: 10, tieneCupo: true });
  const sinCupo = metaDiaria(r, { diasDelMes: 30, diaDeHoy: 10, tieneCupo: false });
  assert.ok(sinCupo.meta > conCupo.meta, 'el arriendo sube la meta');
  assert.equal(metaDiaria({ ...RESUMEN, diasTrabajados: 0, bruto: 0 }, { diasDelMes: 30, diaDeHoy: 3, tieneCupo: true }), null);
});
