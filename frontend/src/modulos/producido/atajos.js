// Atajos al digitar la cuadrícula: un número corto (menos de 1.000) son miles.
// En peajes y salidas se busca el valor exacto que empieza así según las tarifas
// de las rutas (84 → 84.800 = 4 peajes de 21.200; 14 → 14.200 = 2 salidas de
// 7.100), ruta por ruta en orden; si no hay ninguno, o en las demás columnas, ×1.000
// (560 → 560.000). Función pura.

const MAX_PEAJES = 12;
const MAX_SALIDAS = 8;

// Valores posibles de peajes: n peajes de cada tarifa.
function posiblesPeajes(rutas) {
  return rutas.flatMap((r) => (r.peajeTrayecto > 0 ? Array.from({ length: MAX_PEAJES }, (_, i) => r.peajeTrayecto * (i + 1)) : []));
}

// Valores posibles de salidas: combinaciones de salidas de ida y de regreso de cada ruta.
function posiblesSalidas(rutas) {
  const valores = [];
  for (const r of rutas) {
    for (let ida = 0; ida <= MAX_SALIDAS; ida++) {
      for (let regreso = 0; regreso <= MAX_SALIDAS; regreso++) {
        const v = ida * (r.salidaIda ?? 0) + regreso * (r.salidaRegreso ?? 0);
        if (v > 0) valores.push(v);
      }
    }
  }
  return valores;
}

/**
 * @param {string} campo  'ingreso' | 'peajes' | 'salidas' | 'acpm' | 'acpmCredito'
 * @param {string} texto  lo que se escribió (solo dígitos)
 * @param {Array<{peajeTrayecto, salidaIda, salidaRegreso}>} rutas  las rutas activas
 * @returns {string}  el valor completo (o el mismo texto si no es un atajo)
 */
export function expandirAtajo(campo, texto, rutas = []) {
  const v = Number(String(texto ?? '').replace(/\D/g, ''));
  if (!v || v >= 1000) return texto ?? '';
  // Ruta por ruta, en orden (Pereira – Cartago primero): 14 en salidas es 14.200
  // (2 de 7.100) antes que 14.100 (la salida a Manizales).
  for (const ruta of rutas) {
    const candidatos = campo === 'peajes' ? posiblesPeajes([ruta]) : campo === 'salidas' ? posiblesSalidas([ruta]) : [];
    const exacto = candidatos.filter((c) => Math.floor(c / 1000) === v).sort((a, b) => a - b)[0];
    if (exacto) return String(exacto);
  }
  return String(v * 1000);
}

// Las salidas que van con unos peajes (para llenar la fila completa): si los
// peajes son n peajes exactos de una ruta (en orden), n trayectos: la mitad (hacia
// arriba) de ida y el resto de regreso. 84.800 = 4 peajes de 21.200 → 2 idas y 2
// regresos a Cartago → 2 × 7.100 = 14.200. null si no cuadra con ninguna ruta.
export function salidasDePeajes(peajes, rutas = []) {
  const v = Number(peajes) || 0;
  if (!v) return null;
  const ruta = rutas.find((r) => r.peajeTrayecto > 0 && v % r.peajeTrayecto === 0);
  if (!ruta) return null;
  const trayectos = v / ruta.peajeTrayecto;
  const idas = Math.ceil(trayectos / 2);
  const regresos = Math.floor(trayectos / 2);
  return idas * (ruta.salidaIda ?? 0) + regresos * (ruta.salidaRegreso ?? 0);
}
