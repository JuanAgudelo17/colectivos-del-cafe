import { Router } from 'express';
import { ErrorHttp } from '../../compartido/http/errores.js';
import { validar } from '../../compartido/http/validacion.js';
import { hoyBogota, mesActualBogota } from '../../compartido/fecha.js';
import { ROLES_BUSETA, alcance, autenticar, requiereRol } from '../../compartido/seguridad/middleware.js';
import { rangoDelMes } from '../producido/index.js';
import { calcularAnio } from './datos.js';
import { anioConsulta } from './esquemas.js';
import { metaDiaria, proyectarMes } from './proyeccion.js';

const router = Router();


// ---- Conductor: la rentabilidad de su buseta (nunca la de otras) ---------------
router.get('/mia', autenticar, requiereRol(...ROLES_BUSETA), async (req, res) => {
  const db = req.app.locals.db;
  const mesActual = mesActualBogota();
  const { anio = mesActual.anio } = validar(anioConsulta, req.query);
  const { busetaId } = alcance(req.usuario);
  if (!busetaId) return res.json({ buseta: null, anio, anios: [anio] });

  const { resultado, anios } = await calcularAnio(db, anio, mesActual, (b) => b.id === busetaId);
  const suya = resultado.busetas[0];
  if (!suya) return res.json({ buseta: null, anio, anios });

  // Proyección del cierre solo para el mes en curso.
  const enCurso = suya.meses.find((m) => m.enCurso);
  const ritmo = enCurso && {
    diasDelMes: rangoDelMes(anio, enCurso.mes).ultimoDia,
    diaDeHoy: Number(hoyBogota().slice(8)),
    tieneCupo: suya.buseta.tieneCupo,
  };
  const proyeccion = enCurso && proyectarMes(enCurso, ritmo);
  // Meta del día (punto de equilibrio), solo si el mes en curso no está cerrado.
  const meta = enCurso && !enCurso.deLiquidacion ? metaDiaria(enCurso, ritmo) : null;

  res.json({
    anio,
    anios,
    mesActual,
    ultimoMes: resultado.ultimoMes,
    buseta: { numeroInterno: suya.buseta.numeroInterno, placa: suya.buseta.placa, tieneCupo: suya.buseta.tieneCupo },
    meses: suya.meses,
    total: suya.total,
    proyeccion: proyeccion ?? null,
    meta: meta ?? null,
  });
});

// ---- Propietario: el resumen de todas sus busetas -------------------------------
// Producido y utilidad del mes actual y del año de cada buseta suya, y la suma.
router.get('/mis-busetas', autenticar, requiereRol(...ROLES_BUSETA), async (req, res) => {
  const db = req.app.locals.db;
  const mesActual = mesActualBogota();
  if (!req.usuario.busetas?.length) throw new ErrorHttp(403, 'No tienes busetas como dueño');
  const suyas = new Set(req.usuario.busetas.map((b) => b.id));
  const { resultado } = await calcularAnio(db, mesActual.anio, mesActual, (b) => suyas.has(b.id));
  const cifras = (m) => (m ? { bruto: m.bruto, neto: m.neto } : { bruto: 0, neto: 0 });
  const busetas = req.usuario.busetas.map((b) => {
    const fila = resultado.busetas.find((x) => x.buseta.id === b.id);
    return {
      ...b,
      mes: cifras(fila?.meses.find((m) => m.mes === mesActual.mes)),
      anio: cifras(fila?.total),
    };
  });
  const sumar = (campo) => ({
    bruto: busetas.reduce((t, b) => t + b[campo].bruto, 0),
    neto: busetas.reduce((t, b) => t + b[campo].neto, 0),
  });
  res.json({ mesActual, busetas, total: { mes: sumar('mes'), anio: sumar('anio') } });
});

// ---- Admin --------------------------------------------------------------------
router.use(autenticar, requiereRol('admin'));

// Rentabilidad de un año (por defecto el actual): cada buseta mes a mes y la flota.
router.get('/', async (req, res) => {
  const db = req.app.locals.db;
  const mesActual = mesActualBogota();
  const { anio = mesActual.anio } = validar(anioConsulta, req.query);
  const { resultado, anios } = await calcularAnio(db, anio, mesActual);

  res.json({
    ...resultado,
    anios,
    mesActual,
    busetas: resultado.busetas.map(({ buseta: b, meses: delAnio, total }) => ({
      id: b.id,
      numeroInterno: b.numeroInterno,
      placa: b.placa,
      tieneCupo: b.tieneCupo,
      activo: b.activo,
      conductor: b.conductor?.nombre ?? null,
      meses: delAnio,
      total,
    })),
  });
});

export default router;
