// Revisión de un día antes de guardarlo: avisa de valores raros, pero no bloquea
// (se puede guardar igual). Función pura.
//
//   Producido: más del doble o menos de un tercio del promedio del mes (con al
//              menos 3 días para comparar), o más de $ 2.500.000 en un día.
//   Peajes:    que no sean un número exacto de peajes de alguna tarifa (3 o 5
//              peajes sí pueden ser, por el doble peaje), o más de 8 en un día.
//   Salidas:   más de $ 120.000. ACPM: más de $ 600.000 (cada uno).
//   Gastos sin producido: peajes, salidas o ACPM con el producido en cero.

const pesos = (v) => `$ ${new Intl.NumberFormat('es-CO').format(v)}`;
const MAX_PRODUCIDO = 2_500_000;
const MAX_PEAJES = 8;
const MAX_SALIDAS = 120_000;
const MAX_ACPM = 600_000;
const DIAS_PARA_COMPARAR = 3;

/**
 * @param {{ingreso, peajes, salidas, acpm, acpmCredito}} dia  números (vacío = 0)
 * @param {object} p
 * @param {number[]} p.otrosIngresos  producido de los demás días del mes con producido
 * @param {number[]} p.tarifasPeaje   valor de un peaje en cada ruta (ej. 21.200, 23.500)
 * @returns {string[]}  un texto por cada cosa rara (vacío = todo bien)
 */
export function revisarDia(dia, { otrosIngresos = [], tarifasPeaje = [] } = {}) {
  const n = (v) => Number(v) || 0;
  const ingreso = n(dia.ingreso);
  const peajes = n(dia.peajes);
  const salidas = n(dia.salidas);
  const acpm = n(dia.acpm);
  const acpmCredito = n(dia.acpmCredito);
  const avisos = [];

  if (ingreso > 0 && otrosIngresos.length >= DIAS_PARA_COMPARAR) {
    const promedio = otrosIngresos.reduce((t, v) => t + v, 0) / otrosIngresos.length;
    if (ingreso > promedio * 2) {
      avisos.push(`El producido (${pesos(ingreso)}) es más del doble del promedio del mes (${pesos(Math.round(promedio))}).`);
    } else if (ingreso < promedio / 3) {
      avisos.push(`El producido (${pesos(ingreso)}) es muy bajo frente al promedio del mes (${pesos(Math.round(promedio))}).`);
    }
  }
  if (ingreso > MAX_PRODUCIDO) avisos.push(`${pesos(ingreso)} de producido en un solo día es mucho.`);

  const tarifas = tarifasPeaje.filter((t) => t > 0);
  if (peajes > 0 && tarifas.length) {
    const exacta = tarifas.find((t) => peajes % t === 0);
    if (!exacta) {
      avisos.push(
        `Los peajes (${pesos(peajes)}) no dan un número exacto de peajes de ${tarifas.map(pesos).join(' ni de ')}.`,
      );
    } else if (peajes / exacta > MAX_PEAJES) {
      avisos.push(`${peajes / exacta} peajes en un día son muchos.`);
    }
  }
  if (salidas > MAX_SALIDAS) avisos.push(`${pesos(salidas)} de salidas en un día es mucho.`);
  if (acpm > MAX_ACPM) avisos.push(`${pesos(acpm)} de ACPM en un día es mucho.`);
  if (acpmCredito > MAX_ACPM) avisos.push(`${pesos(acpmCredito)} de ACPM en La Guaca en un día es mucho.`);
  if (ingreso === 0 && peajes + salidas + acpm > 0) avisos.push('Hay peajes, salidas o ACPM pero el producido está en cero.');

  return avisos;
}
