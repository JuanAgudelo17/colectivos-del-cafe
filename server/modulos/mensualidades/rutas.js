import { Router } from 'express';
import { z } from 'zod';
import { ErrorHttp, noEncontrado } from '../../compartido/http/errores.js';
import { idDeRuta, validar } from '../../compartido/http/validacion.js';
import { hoyBogota } from '../../compartido/fecha.js';
import { ROLES_BUSETA, alcance, autenticar, esDuenoDe, requiereRol } from '../../compartido/seguridad/middleware.js';
import { listarBusetas, obtenerBuseta } from '../busetas/index.js';
import { estadoMensualidad, valorDelMes } from './estado.js';
import {
  borrarPago,
  guardarLibresDelAnio,
  libresDe,
  marcarLibre,
  todosLosLibres,
  crearPago,
  guardarConfig,
  historialGeneral,
  listarConfigs,
  obtenerConfig,
  obtenerPago,
  pagosDe,
  todosLosPagos,
} from './repositorio.js';

const router = Router();

// 'YYYY-MM' (o 'YYYY-MM-DD') → 'YYYY-MM-01'
const mes = z
  .string()
  .regex(/^\d{4}-\d{2}(-\d{2})?$/, 'Mes inválido')
  .transform((v) => `${v.slice(0, 7)}-01`);

const configEsquema = z.object({
  paga: z.enum(['conductor', 'propietario'], { message: 'Elige quién paga' }),
  valor: z.preprocess((v) => (v === '' || v == null ? null : v), z.coerce.number().int().positive().nullable()),
  valorHasta: z.preprocess((v) => (v === '' || v == null ? null : v), mes.nullable()),
  desde: mes,
  diaPago: z.coerce.number().int().min(1, 'Entre 1 y 28').max(28, 'Entre 1 y 28'),
  activo: z.boolean().default(true),
});

const libresEsquema = z.object({
  anio: z.coerce.number().int().min(2020).max(2100),
  // Los meses de ese año que NO se cobran.
  meses: z.array(z.coerce.number().int().min(1).max(12)).max(12),
});

const mesLibreEsquema = z.object({ cobrar: z.boolean() });

const pagoEsquema = z.object({
  anio: z.coerce.number().int().min(2020).max(2100),
  mes: z.coerce.number().int().min(1).max(12),
  fecha: z.iso.date({ message: 'Fecha inválida' }).optional(),
  valor: z.coerce.number().int().positive().optional(),
});

// ---- Quien paga: la tarjeta de Mi buseta --------------------------------------
// El conductor o el propietario la ven solo si a él le toca pagarla.
router.get('/mia', autenticar, requiereRol(...ROLES_BUSETA), async (req, res) => {
  const db = req.app.locals.db;
  const { busetaId } = alcance(req.usuario);
  const config = busetaId && (await obtenerConfig(db, busetaId));
  const lePaga =
    config?.activo &&
    ((config.paga === 'conductor' && req.usuario.busetaAsignada === busetaId) ||
      (config.paga === 'propietario' && esDuenoDe(req.usuario, busetaId)));
  if (!lePaga) return res.json({ mensualidad: null });
  const [pagos, historial, libres] = await Promise.all([pagosDe(db, busetaId), historialGeneral(db), libresDe(db, busetaId)]);
  res.json({ mensualidad: estadoMensualidad({ config, pagos, historial, libres, hoy: hoyBogota() }) });
});

// ---- Admin ----------------------------------------------------------------------
router.use(autenticar, requiereRol('admin'));

// Todas las busetas activas con su configuración (o null) y su estado.
router.get('/', async (req, res) => {
  const db = req.app.locals.db;
  const [busetas, configs, pagos, historial, libres] = await Promise.all([
    listarBusetas(db),
    listarConfigs(db),
    todosLosPagos(db),
    historialGeneral(db),
    todosLosLibres(db),
  ]);
  const hoy = hoyBogota();
  res.json({
    general: historial.at(-1)?.valor ?? 0,
    busetas: busetas
      .filter((b) => b.activo)
      .map((b) => {
        const config = configs.find((c) => c.busetaId === b.id) ?? null;
        const suyos = libres.filter((l) => l.busetaId === b.id).map(({ anio, mes }) => ({ anio, mes }));
        const estado =
          config?.activo && config.desde <= `${hoy.slice(0, 7)}-01`
            ? estadoMensualidad({
                config,
                pagos: pagos.filter((p) => p.busetaId === b.id),
                historial,
                libres: suyos,
                hoy,
                ultimos: 12,
              })
            : null;
        return {
          id: b.id,
          numeroInterno: b.numeroInterno,
          placa: b.placa,
          conductor: b.conductor,
          propietario: b.propietario,
          config,
          libres: suyos,
          estado,
        };
      }),
  });
});

async function busetaDeRuta(req) {
  const buseta = await obtenerBuseta(req.app.locals.db, idDeRuta(req, 'busetaId'));
  if (!buseta) throw noEncontrado('La buseta');
  return buseta;
}

router.put('/:busetaId', async (req, res) => {
  const buseta = await busetaDeRuta(req);
  const datos = validar(configEsquema, req.body);
  await guardarConfig(req.app.locals.db, buseta.id, datos, req.usuario.id);
  res.json({ config: await obtenerConfig(req.app.locals.db, buseta.id) });
});

// Los meses de un año que no se cobran (reemplaza los de ese año).
router.put('/:busetaId/libres', async (req, res) => {
  const buseta = await busetaDeRuta(req);
  const { anio, meses } = validar(libresEsquema, req.body);
  await guardarLibresDelAnio(req.app.locals.db, buseta.id, anio, [...new Set(meses)]);
  res.json({ libres: await libresDe(req.app.locals.db, buseta.id) });
});

// Un mes: se cobra o no.
router.put('/:busetaId/meses/:anio/:mes', async (req, res) => {
  const buseta = await busetaDeRuta(req);
  const anio = Number(req.params.anio);
  const mes = Number(req.params.mes);
  if (!Number.isInteger(anio) || !Number.isInteger(mes) || mes < 1 || mes > 12) throw noEncontrado('El mes');
  const { cobrar } = validar(mesLibreEsquema, req.body);
  await marcarLibre(req.app.locals.db, buseta.id, anio, mes, !cobrar);
  res.json({ libres: await libresDe(req.app.locals.db, buseta.id) });
});

// Registra el pago de un mes (por defecto, con el valor de ese mes y la fecha de hoy).
router.post('/:busetaId/pagos', async (req, res) => {
  const db = req.app.locals.db;
  const buseta = await busetaDeRuta(req);
  const datos = validar(pagoEsquema, req.body);
  const config = await obtenerConfig(db, buseta.id);
  if (!config) throw new ErrorHttp(400, 'Primero configura la mensualidad de esta buseta');
  const valor = datos.valor ?? valorDelMes(config, await historialGeneral(db), datos.anio, datos.mes);
  try {
    await crearPago(db, { ...datos, busetaId: buseta.id, valor, fecha: datos.fecha ?? hoyBogota(), registradoPor: req.usuario.id });
  } catch (err) {
    if (err.code === '23505') throw new ErrorHttp(409, 'Ese mes ya está pagado');
    throw err;
  }
  res.status(201).json({ pagos: await pagosDe(db, buseta.id) });
});

router.delete('/:busetaId/pagos/:id', async (req, res) => {
  const db = req.app.locals.db;
  const buseta = await busetaDeRuta(req);
  const pago = await obtenerPago(db, idDeRuta(req));
  if (!pago || pago.busetaId !== buseta.id) throw noEncontrado('El pago');
  await borrarPago(db, pago.id);
  res.json({ pagos: await pagosDe(db, buseta.id) });
});

export default router;
