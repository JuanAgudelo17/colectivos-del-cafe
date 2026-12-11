// Módulo mensualidades: lo que se cobra cada mes por buseta, quién lo paga
// (conductor o propietario), los pagos por mes y la tarjeta de Mi buseta.
import router from './rutas.js';

export default {
  ruta: '/mensualidades',
  router,
  restricciones: {},
};

export { estadosDeMensualidades } from './avisos.js';
