// Registro de módulos del backend. Para agregar uno nuevo:
//   1. Crea server/modulos/<nombre>/ con rutas.js e index.js (ver busetas/ como ejemplo).
//   2. Agrégalo a esta lista.
// Cada módulo queda montado en /api<ruta>.
import auth from './auth/index.js';
import busetas from './busetas/index.js';
import colpass from './colpass/index.js';
import conductores from './conductores/index.js';
import dashboard from './dashboard/index.js';
import errores from './errores/index.js';
import facturas from './facturas/index.js';
import historial from './historial/index.js';
import mantenimiento from './mantenimiento/index.js';
import mensualidades from './mensualidades/index.js';
import miBuseta from './mi-buseta/index.js';
import notificaciones from './notificaciones/index.js';
import producido from './producido/index.js';
import ranking from './ranking/index.js';
import rentabilidad from './rentabilidad/index.js';
import salud from './salud/index.js';

export const modulos = [salud, auth, busetas, conductores, dashboard, miBuseta, producido, mantenimiento, rentabilidad, colpass, ranking, notificaciones, errores, facturas, mensualidades, historial];
