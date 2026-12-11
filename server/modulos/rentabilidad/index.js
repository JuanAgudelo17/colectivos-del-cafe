// Módulo rentabilidad: cuánto deja cada buseta (y la flota) mes a mes en un año,
// en qué se va la plata y cómo se comparan las busetas. Solo admin, solo lectura.
// Usa el mismo cálculo oficial del producido (calcularResumen).
import router from './rutas.js';

export default {
  ruta: '/rentabilidad',
  router,
  restricciones: {},
};

export { busetasBajoMeta } from './datos.js';
