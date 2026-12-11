import { Router } from 'express';
import { autenticar, requiereRol } from '../../compartido/seguridad/middleware.js';
import { listarPendientes } from '../auth/index.js';
import { listarBusetas } from '../busetas/index.js';
import { listarConductores } from '../conductores/index.js';
import { estadoDeLaFlota } from '../mantenimiento/index.js';
import { calcularPendientes } from '../notificaciones/index.js';

const router = Router();
router.use(autenticar, requiereRol('admin'));

// Lo mismo que GET /busetas, /conductores, /mantenimiento y /auth/solicitudes, junto,
// más los pendientes del admin.
router.get('/', async (req, res) => {
  const db = req.app.locals.db;
  const [busetas, conductores, mantenimiento, solicitudes] = await Promise.all([
    listarBusetas(db),
    listarConductores(db),
    estadoDeLaFlota(db),
    listarPendientes(db),
  ]);
  // Lo que falta para dejar todo al día (meses sin cerrar, fechas, seguro…).
  const pendientes = await calcularPendientes(db, { busetas, flota: mantenimiento });
  res.json({ busetas, conductores, mantenimiento, solicitudes, pendientes });
});

export default router;
