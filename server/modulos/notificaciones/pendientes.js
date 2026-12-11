// Lo que el admin tiene pendiente para dejar todo al día. Función pura: la usan
// el panel del admin ("Para dejar todo al día") y el aviso semanal.
//
//   Cierre: el mes anterior con producido sin cerrar.
//   Documentos: busetas activas a las que les falta alguna fecha.
//   Kilometraje: busetas activas con conductor sin reporte en más de 7 días.
//   Seguro contractual: sin valor para el próximo febrero (se avisa de noviembre a julio).
//   Sin conductor: busetas activas sin conductor asignado.
import { diasEntre } from '../../compartido/fecha.js';

const NOMBRES_DOCUMENTO = {
  soat: 'SOAT',
  tecnomecanica: 'Tecnomecánica',
  tarjetaOperacion: 'Tarjeta de operación',
  polizaRcc: 'RCC',
  polizaRce: 'RCE',
  extintor: 'Extintor',
};

const DIAS_KILOMETRAJE = 7;

const nombreDelMes = (anio, mes) =>
  new Intl.DateTimeFormat('es-CO', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(anio, mes - 1, 1)));

const enLista = (nombres) =>
  nombres.length === 1 ? nombres[0] : `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`;

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

// Año del febrero que importa para el seguro: de agosto en adelante, el siguiente.
export const anioDelSeguro = (hoy) => {
  const [anio, mes] = hoy.split('-').map(Number);
  return mes >= 8 ? anio + 1 : anio;
};

/**
 * @param {object} p
 * @param {string} p.hoy  'YYYY-MM-DD' (Bogotá)
 * @param {Array<{id, numeroInterno, activo, conductor, documentos}>} p.busetas
 * @param {Array<{id, kilometraje: {fecha}|null}>} p.flota
 * @param {{anio, mes, busetas: Array<{busetaId, numeroInterno}>}|null} p.porCerrar  mes anterior sin cerrar
 * @param {boolean} p.seguroCargado  ¿hay valor de seguro contractual para el febrero que viene?
 * @returns {Array<{clave, gravedad, titulo, texto, a}>}  lo más importante primero
 */
export function pendientesDelAdmin({ hoy, busetas, flota, porCerrar = null, seguroCargado = true }) {
  const activas = busetas.filter((b) => b.activo);
  const pendientes = [];

  if (porCerrar?.busetas.length) {
    const { anio, mes } = porCerrar;
    const numeros = porCerrar.busetas.map((b) => b.numeroInterno);
    pendientes.push({
      clave: 'cierre',
      gravedad: 'advertencia',
      titulo: `Falta cerrar ${nombreDelMes(anio, mes)}`,
      texto: `${numeros.length === 1 ? 'La' : 'Las'} ${enLista(numeros)} ${numeros.length === 1 ? 'tiene' : 'tienen'} producido sin cerrar.`,
      a: `/admin/producido?busetaId=${porCerrar.busetas[0].busetaId}&anio=${anio}&mes=${mes}`,
    });
  }

  const mesHoy = Number(hoy.slice(5, 7));
  if (!seguroCargado && (mesHoy >= 11 || mesHoy <= 7)) {
    pendientes.push({
      clave: 'seguro',
      gravedad: 'advertencia',
      titulo: 'Falta el valor del seguro contractual',
      texto: `Se cobra de febrero a julio de ${anioDelSeguro(hoy)}. Cárgalo en Gastos fijos.`,
      a: '/admin/producido?gastos=1',
    });
  }

  const sinFechas = activas
    .map((b) => ({
      b,
      faltan: Object.entries(NOMBRES_DOCUMENTO)
        .filter(([clave]) => !b.documentos?.[clave]?.fecha)
        .map(([, nombre]) => nombre),
    }))
    .filter((x) => x.faltan.length > 0);
  if (sinFechas.length) {
    pendientes.push({
      clave: 'documentos',
      gravedad: 'info',
      titulo: `${plural(sinFechas.length, 'buseta', 'busetas')} sin todas las fechas de documentos`,
      texto: sinFechas
        .slice(0, 4)
        .map(({ b, faltan }) => `${b.numeroInterno}: ${faltan.length === 6 ? 'todas' : faltan.join(', ')}`)
        .join(' · ')
        .concat(sinFechas.length > 4 ? ` · y ${sinFechas.length - 4} más` : ''),
      a: sinFechas.length === 1 ? `/admin/busetas/${sinFechas[0].b.id}` : '/admin/busetas',
    });
  }

  const sinKilometraje = activas.filter((b) => {
    if (!b.conductor) return false;
    const ultimo = flota.find((f) => f.id === b.id)?.kilometraje?.fecha;
    return !ultimo || diasEntre(ultimo, hoy) > DIAS_KILOMETRAJE;
  });
  if (sinKilometraje.length) {
    pendientes.push({
      clave: 'kilometraje',
      gravedad: 'info',
      titulo: `${plural(sinKilometraje.length, 'buseta', 'busetas')} sin kilometraje reciente`,
      texto: `${enLista(sinKilometraje.map((b) => b.numeroInterno))}: sin reporte en más de ${DIAS_KILOMETRAJE} días. Sin él no se avisa a tiempo el mantenimiento; recuérdaselo a los conductores.`,
      a: '/admin/busetas',
    });
  }

  const sinConductor = activas.filter((b) => !b.conductor);
  if (sinConductor.length) {
    pendientes.push({
      clave: 'conductor',
      gravedad: 'info',
      titulo: `${plural(sinConductor.length, 'buseta', 'busetas')} sin conductor`,
      texto: `${enLista(sinConductor.map((b) => b.numeroInterno))}: asígnalo en Usuarios.`,
      a: '/admin/conductores',
    });
  }

  return pendientes;
}

// El resumen de la semana para el aviso: los títulos, uno detrás de otro.
export const resumenDePendientes = (pendientes) => pendientes.map((p) => p.titulo).join(' · ');

