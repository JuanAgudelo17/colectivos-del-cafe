// Estado de la mensualidad de una buseta. Función pura: de la configuración, los
// pagos y el historial del valor general, a cada mes con lo que vale, cuándo vence
// y si está pagado.
//
//   valor del mes = el propio de la buseta (si tiene y el mes no pasa de
//                   `valorHasta`) o el general vigente ese mes (Gastos fijos)
//   vence         = el día de pago de ese mes
//   estado        = pagada | vencida (pasó el día sin pago) | pendiente (aún no vence)
//                   | libre (ese mes no se cobra; los meses no siempre son seguidos)

const dd = (n) => String(n).padStart(2, '0');
const primeroDe = (anio, mes) => `${anio}-${dd(mes)}-01`;
const siguiente = ({ anio, mes }) => (mes === 12 ? { anio: anio + 1, mes: 1 } : { anio, mes: mes + 1 });

// El general vigente el día 1 del mes (historial ordenado por vigencia).
export function valorGeneral(historial, anio, mes) {
  const dia = primeroDe(anio, mes);
  return historial.filter((h) => h.vigenteDesde <= dia).at(-1)?.valor ?? 0;
}

export function valorDelMes(config, historial, anio, mes) {
  const propio = config.valor != null && (!config.valorHasta || primeroDe(anio, mes) <= config.valorHasta);
  return propio ? config.valor : valorGeneral(historial, anio, mes);
}

/**
 * @param {object} p
 * @param {{paga, valor, valorHasta, desde, diaPago, activo}} p.config
 * @param {Array<{id, anio, mes, valor, fecha}>} p.pagos
 * @param {Array<{anio, mes}>} [p.libres]  meses que no se cobran
 * @param {Array<{valor, vigenteDesde}>} p.historial  valor general `mensualidad`, ordenado
 * @param {string} p.hoy  'YYYY-MM-DD' (Bogotá)
 * @param {number} [p.ultimos]  cuántos meses devolver en `meses` (los más recientes)
 */
export function estadoMensualidad({ config, pagos, historial, hoy, ultimos = 6, libres = [] }) {
  const [anioHoy, mesHoy] = hoy.split('-').map(Number);
  const meses = [];
  let m = { anio: Number(config.desde.slice(0, 4)), mes: Number(config.desde.slice(5, 7)) };
  while (m.anio < anioHoy || (m.anio === anioHoy && m.mes <= mesHoy)) {
    const vence = `${m.anio}-${dd(m.mes)}-${dd(config.diaPago)}`;
    const pago = pagos.find((p) => p.anio === m.anio && p.mes === m.mes) ?? null;
    meses.push({
      anio: m.anio,
      mes: m.mes,
      valor: valorDelMes(config, historial, m.anio, m.mes),
      vence,
      pago,
      estado: pago
        ? 'pagada'
        : libres.some((l) => l.anio === m.anio && l.mes === m.mes)
          ? 'libre'
          : hoy > vence
            ? 'vencida'
            : 'pendiente',
    });
    m = siguiente(m);
  }
  const vencidas = meses.filter((x) => x.estado === 'vencida');
  const actual = meses.at(-1) ?? null;
  return {
    paga: config.paga,
    diaPago: config.diaPago,
    actual,
    meses: meses.slice(-ultimos),
    deuda: vencidas.reduce((t, x) => t + x.valor, 0),
    mesesVencidos: vencidas.length,
    // El primero sin pagar (el que se paga primero).
    porPagar: meses.find((x) => x.estado === 'vencida' || x.estado === 'pendiente') ?? null,
  };
}
