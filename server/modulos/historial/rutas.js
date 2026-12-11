import { Router } from 'express';
import { z } from 'zod';
import { validar } from '../../compartido/http/validacion.js';
import { autenticar, requiereRol } from '../../compartido/seguridad/middleware.js';

const router = Router();
router.use(autenticar, requiereRol('admin'));

const consulta = z.object({
  dias: z.coerce.number().int().min(1).max(365).default(30),
  usuarioId: z.coerce.number().int().positive().optional(),
  busetaId: z.coerce.number().int().positive().optional(),
  entidad: z.string().max(40).optional(),
});

// Quién cambió qué y cuándo, lo más reciente primero (máximo 400).
router.get('/', async (req, res) => {
  const { dias, usuarioId, busetaId, entidad } = validar(consulta, req.query);
  const filtros = ["c.creado_en >= now() - make_interval(days => $1)"];
  const valores = [dias];
  if (usuarioId) filtros.push(`c.usuario_id = $${valores.push(usuarioId)}`);
  if (busetaId) filtros.push(`c.buseta_id = $${valores.push(busetaId)}`);
  if (entidad) filtros.push(`c.entidad = $${valores.push(entidad)}`);
  const { rows } = await req.app.locals.db.query(
    `SELECT c.id, c.entidad, c.resumen, c.detalle, c.creado_en AS "creadoEn",
            c.usuario_id AS "usuarioId", u.nombre AS usuario, u.rol,
            c.buseta_id AS "busetaId", b.numero_interno AS "numeroInterno", b.placa
       FROM cambio c
       LEFT JOIN usuario u ON u.id = c.usuario_id
       LEFT JOIN buseta b ON b.id = c.buseta_id
      WHERE ${filtros.join(' AND ')}
      ORDER BY c.creado_en DESC, c.id DESC
      LIMIT 400`,
    valores,
  );
  res.json({ cambios: rows });
});

export default router;
