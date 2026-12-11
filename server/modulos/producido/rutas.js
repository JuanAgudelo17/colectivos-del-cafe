import { Router } from 'express';
import { ErrorHttp, noEncontrado } from '../../compartido/http/errores.js';
import { idDeRuta, validar } from '../../compartido/http/validacion.js';
import { hoyBogota } from '../../compartido/fecha.js';
import { ROLES_BUSETA, alcance, autenticar, requiereRol } from '../../compartido/seguridad/middleware.js';
import { obtenerBuseta } from '../busetas/index.js';
import { enviadorDesdeEntorno, notificar } from '../notificaciones/index.js';
import { calcularResumen } from './calculo.js';
import { conciliar } from './conciliacion.js';
import { cierreDeLiquidacion, cierreDeResumen, netoDeLiquidacion, resumenDeCierre } from './liquidacion.js';
import {
  GASTOS_FIJOS,
  ajusteEsquema,
  diaEsquema,
  gastoFijoEsquema,
  liquidacionEsquema,
  mesConsulta,
  nominaEsquema,
  planillaEsquema,
  valoresMesEsquema,
  rutaEsquema,
} from './esquemas.js';
import {
  actualizarRuta,
  borrarAjuste,
  borrarCierre,
  borrarDia,
  borrarDiasDeNomina,
  borrarParametro,
  borrarPlanilla,
  crearAjuste,
  crearPlanilla,
  diasDeNomina,
  guardarCierre,
  guardarDia,
  guardarDiasDeNomina,
  guardarParametro,
  guardarValoresDelMes,
  listarAjustes,
  listarDias,
  listarParametros,
  listarPlanillas,
  listarRutas,
  mesCerrado,
  obtenerAjuste,
  obtenerCierre,
  obtenerParametro,
  obtenerPlanilla,
  parametrosDelMes,
  planillaPorConsecutivo,
  rangoDelMes,
  sumaPlanillasDelDia,
  valoresDelMes,
} from './repositorio.js';

const router = Router();

// ---- Conductor: solo consulta lo suyo -----------------------------------------
// Sus días (producido, peajes, salidas, ACPM propio y de La Guaca), los totales y
// el resumen del mes de su buseta (en qué se gastó: 20 %, fondo, arriendo,
// mantenimiento, préstamos, neto…). Todo de solo lectura.
router.get('/mio', autenticar, requiereRol(...ROLES_BUSETA), async (req, res) => {
  const db = req.app.locals.db;
  const { anio, mes } = validar(mesConsulta, req.query);
  const { busetaId, conductorId } = alcance(req.usuario);
  const buseta = busetaId && (await obtenerBuseta(db, busetaId));
  if (!buseta) return res.json({ buseta: null, anio, mes, dias: [], totales: null });

  const completo = await armarMes(db, buseta, anio, mes);
  const { desde, hasta } = rangoDelMes(anio, mes);
  const dias = (await listarDias(db, busetaId, desde, hasta, conductorId)).map(
    ({ fecha, ingreso, peajes, salidas, acpm, acpmCredito, relevo }) => ({
      fecha,
      ingreso,
      peajes,
      salidas,
      acpm,
      acpmCredito,
      relevo,
    }),
  );
  const sumar = (campo) => dias.reduce((t, d) => t + d[campo], 0);

  res.json({
    buseta: { numeroInterno: buseta.numeroInterno, placa: buseta.placa, tieneCupo: buseta.tieneCupo },
    anio,
    mes,
    cerrado: completo.cerrado,
    dias,
    // Mismo resumen que ve el admin (el componente del frontend lo muestra sin botones).
    resumen: completo.resumen,
    ajustes: completo.ajustes.map(({ id, tipo, descripcion, valor }) => ({ id, tipo, descripcion, valor })),
    diasNomina: completo.diasNomina,
    valoresMes: completo.valoresMes,
    porcentajeEmpresa: completo.porcentajeEmpresa,
    porcentajeReposicion: completo.porcentajeReposicion,
    valorRelevo: completo.valorRelevo,
    // Si el mes se cerró con la liquidación de la cooperativa, el documento.
    liquidacion: completo.liquidacion,
    totales: {
      ingreso: sumar('ingreso'),
      peajes: sumar('peajes'),
      salidas: sumar('salidas'),
      acpm: sumar('acpm'),
      acpmCredito: sumar('acpmCredito'),
      diasTrabajados: dias.filter((d) => d.ingreso > 0).length,
    },
  });
});

// ---- Admin --------------------------------------------------------------------
router.use(autenticar, requiereRol('admin'));

// Tarifas de las rutas (para proponer peajes y salidas según las vueltas).
router.get('/rutas', async (req, res) => {
  res.json({ rutas: await listarRutas(req.app.locals.db) });
});

router.put('/rutas/:id', async (req, res) => {
  const datos = validar(rutaEsquema, req.body);
  const ruta = await actualizarRuta(req.app.locals.db, idDeRuta(req), datos);
  if (!ruta) throw noEncontrado('La ruta');
  res.json({ ruta });
});

// Gastos fijos (salario, prestaciones, seguridad social, relevo, fondo sin cupo,
// seguro y porcentajes) con sus vigencias. Un cambio rige desde el mes que se
// elija; los meses cerrados no cambian (guardan sus valores).
const gastosFijos = async (db) =>
  (await listarParametros(db)).filter((p) => p.clave in GASTOS_FIJOS);

router.get('/gastos-fijos', async (req, res) => {
  res.json({ gastos: await gastosFijos(req.app.locals.db) });
});

router.put('/gastos-fijos/:clave', async (req, res) => {
  const { clave } = req.params;
  const tipo = Object.hasOwn(GASTOS_FIJOS, clave) ? GASTOS_FIJOS[clave] : null;
  if (!tipo) throw noEncontrado('El gasto fijo');
  const { valor, anio, mes } = validar(gastoFijoEsquema, req.body);
  if (tipo === 'pesos' && !Number.isInteger(valor)) {
    throw new ErrorHttp(400, 'Revisa los datos del formulario', { valor: 'Sin decimales' });
  }
  if (tipo === 'porcentaje' && valor > 100) {
    throw new ErrorHttp(400, 'Revisa los datos del formulario', { valor: 'No puede pasar de 100 %' });
  }
  const db = req.app.locals.db;
  await guardarParametro(db, {
    clave,
    valor: tipo === 'porcentaje' ? Math.round(valor * 100) / 10_000 : valor,
    vigenteDesde: rangoDelMes(anio, mes).desde,
  });
  res.json({ gastos: await gastosFijos(db) });
});

// Quita un cambio (vuelve a regir el anterior). El primero no se quita: sin él,
// los meses de antes quedarían sin valor.
router.delete('/gastos-fijos/:id', async (req, res) => {
  const db = req.app.locals.db;
  const parametro = await obtenerParametro(db, idDeRuta(req));
  if (!parametro || !(parametro.clave in GASTOS_FIJOS)) throw noEncontrado('El gasto fijo');
  const primero = (await listarParametros(db)).find((p) => p.clave === parametro.clave);
  if (primero.id === parametro.id) {
    throw new ErrorHttp(409, 'El primer valor no se puede quitar; cámbialo eligiendo ese mismo mes');
  }
  await borrarParametro(db, parametro.id);
  res.json({ gastos: await gastosFijos(db) });
});

async function busetaDeRuta(req, param = 'busetaId') {
  const buseta = await obtenerBuseta(req.app.locals.db, idDeRuta(req, param));
  if (!buseta) throw noEncontrado('La buseta');
  return buseta;
}

async function verificarMesAbierto(db, busetaId, anio, mes) {
  if (await mesCerrado(db, busetaId, anio, mes)) {
    throw new ErrorHttp(409, 'Ese mes ya está cerrado y no se puede modificar');
  }
}

// Todo lo del mes de una buseta: días, ajustes y el resumen. Si el mes está
// cerrado, el resumen sale del cierre guardado; si se cerró con la liquidación de
// la cooperativa, se devuelve el documento en `liquidacion` y, si hay días, la
// conciliación con la planilla (lo que da calcularResumen con esos días).
// Las claves que se pueden cambiar en un mes de una buseta y lo que valen en general.
const CLAVES_DEL_MES = [
  'salario_conductor',
  'prestaciones_conductor',
  'seguridad_social_conductor',
  'valor_relevo',
  'fondo_fijo_arriendo',
  'seguro_contractual',
  'porcentaje_empresa',
  'porcentaje_reposicion',
  'valor_arriendo',
];
const PORCENTAJES = ['porcentaje_empresa', 'porcentaje_reposicion'];
const valoresGeneralesDe = (generales, buseta) =>
  Object.fromEntries(
    CLAVES_DEL_MES.map((c) => [c, c === 'valor_arriendo' ? Number(buseta.valorArriendo ?? 0) : Number(generales[c] ?? 0)]),
  );

async function armarMes(db, buseta, anio, mes) {
  const { desde, hasta } = rangoDelMes(anio, mes);
  const [dias, ajustes, generales, cierre, diasNomina, valoresMes] = await Promise.all([
    listarDias(db, buseta.id, desde, hasta),
    listarAjustes(db, buseta.id, anio, mes),
    parametrosDelMes(db, hasta),
    obtenerCierre(db, buseta.id, anio, mes),
    diasDeNomina(db, buseta.id, anio, mes),
    valoresDelMes(db, buseta.id, anio, mes),
  ]);

  const planilla = calcularResumen({
    dias,
    ajustes,
    parametros: generales,
    buseta,
    mes,
    diasNomina: diasNomina ?? undefined,
    valoresMes,
  });
  const parametros = { ...generales, ...valoresMes };
  const liquidacion = cierre?.origen === 'liquidacion' ? cierre.liquidacion : null;

  return {
    buseta: {
      id: buseta.id,
      numeroInterno: buseta.numeroInterno,
      placa: buseta.placa,
      tieneCupo: buseta.tieneCupo,
      valorArriendo: buseta.valorArriendo,
      conductor: buseta.conductor,
    },
    anio,
    mes,
    cerrado: Boolean(cierre),
    cierre: cierre && { origen: cierre.origen, cerradoEn: cierre.cerradoEn },
    // Se puede cerrar cuando el mes ya terminó (hora Bogotá).
    mesTerminado: rangoDelMes(anio, mes).hasta < hoyBogota(),
    dias,
    ajustes,
    // Días de nómina del conductor (de 30); null = mes completo.
    diasNomina,
    // Valores que mandan en este mes de esta buseta (reemplazan los generales) y los
    // generales (Gastos fijos y el arriendo de la buseta), para mostrarlos al lado.
    valoresMes,
    valoresGenerales: valoresGeneralesDe(generales, buseta),
    valorRelevo: Number(parametros.valor_relevo ?? 0),
    porcentajeEmpresa: Number(parametros.porcentaje_empresa ?? 0),
    porcentajeReposicion: Number(parametros.porcentaje_reposicion ?? 0),
    fondoFijoArriendo: Number(parametros.fondo_fijo_arriendo ?? 0),
    resumen: cierre ? resumenDeCierre(cierre, dias) : planilla,
    liquidacion,
    conciliacion: liquidacion && dias.length > 0 ? conciliar(planilla, liquidacion) : null,
  };
}

// ---- Valores de este mes de esta buseta (reemplazan los generales) ---------------
// (antes de /:busetaId/:fecha). Lo que llega en `valores` queda tal cual: null o
// ausente = vale el general. Porcentajes de 0 a 100.
router.put('/:busetaId/valores', async (req, res) => {
  const db = req.app.locals.db;
  const buseta = await busetaDeRuta(req);
  const { anio, mes, valores } = validar(valoresMesEsquema, req.body);
  const campos = {};
  for (const [clave, valor] of Object.entries(valores)) {
    if (!CLAVES_DEL_MES.includes(clave)) campos[clave] = 'No se puede cambiar';
    else if (valor != null && PORCENTAJES.includes(clave) && valor > 100) campos[clave] = 'No puede pasar de 100 %';
    else if (valor != null && !PORCENTAJES.includes(clave) && !Number.isInteger(valor)) campos[clave] = 'Sin decimales';
  }
  if (Object.keys(campos).length) throw new ErrorHttp(400, 'Revisa los datos del formulario', campos);
  await verificarMesAbierto(db, buseta.id, anio, mes);
  const aGuardar = Object.fromEntries(
    Object.entries(valores).map(([c, v]) => [c, v != null && PORCENTAJES.includes(c) ? Math.round(v * 100) / 10_000 : v]),
  );
  await guardarValoresDelMes(db, { busetaId: buseta.id, anio, mes, valores: aGuardar, creadoPor: req.usuario.id });
  res.json(await armarMes(db, buseta, anio, mes));
});

// ---- Nómina por días: la buseta trabajó solo parte del mes ----------------------
// (antes de /:busetaId/:fecha). 30 días = mes completo (se quita la fila).
router.put('/:busetaId/nomina', async (req, res) => {
  const db = req.app.locals.db;
  const buseta = await busetaDeRuta(req);
  const { anio, mes, dias } = validar(nominaEsquema, req.body);
  await verificarMesAbierto(db, buseta.id, anio, mes);
  if (dias === 30) await borrarDiasDeNomina(db, buseta.id, anio, mes);
  else await guardarDiasDeNomina(db, { busetaId: buseta.id, anio, mes, dias, creadoPor: req.usuario.id });
  res.json(await armarMes(db, buseta, anio, mes));
});

// ---- Liquidación de la cooperativa: cierra el mes con sus valores --------------
// (van antes de /:busetaId/:fecha para que "liquidacion" no se tome como fecha).
const enPesos = (valor) => `$ ${new Intl.NumberFormat('es-CO').format(valor)}`;

router.put('/:busetaId/liquidacion', async (req, res) => {
  const db = req.app.locals.db;
  const buseta = await busetaDeRuta(req);
  const datos = validar(liquidacionEsquema, req.body);
  const neto = netoDeLiquidacion(datos);
  if (neto !== datos.netoAPagar) {
    throw new ErrorHttp(400, `El neto a pagar no cuadra: con estos valores da ${enPesos(neto)}`, {
      netoAPagar: `Con estos valores da ${enPesos(neto)}`,
    });
  }
  const { anio, mes, ...liquidacion } = datos;

  // Manda sobre un cierre calculado por la app: lo reemplaza (la planilla se
  // sigue viendo en la conciliación, porque los días no cambian).
  await guardarCierre(db, {
    busetaId: buseta.id,
    anio,
    mes,
    cierre: cierreDeLiquidacion(datos),
    origen: 'liquidacion',
    liquidacion,
    cerradoPor: req.usuario.id,
  });
  res.json(await armarMes(db, buseta, anio, mes));
});

// ---- Cierre del mes con la planilla (los días de la cuadrícula) ----------------
// Guarda lo que da calcularResumen y el mes queda sin poder editarse.
router.post('/:busetaId/cierre', async (req, res) => {
  const db = req.app.locals.db;
  const buseta = await busetaDeRuta(req);
  const { anio, mes } = validar(mesConsulta, req.body);
  const actual = await armarMes(db, buseta, anio, mes);
  if (actual.cerrado) throw new ErrorHttp(409, 'Ese mes ya está cerrado');
  if (!actual.mesTerminado) throw new ErrorHttp(400, 'El mes se puede cerrar cuando termine');
  if (actual.resumen.bruto === 0) throw new ErrorHttp(400, 'No hay producido registrado en ese mes');

  const guardado = await guardarCierre(db, {
    busetaId: buseta.id,
    anio,
    mes,
    cierre: cierreDeResumen(actual.resumen),
    origen: 'calculado',
    cerradoPor: req.usuario.id,
  });
  if (!guardado) throw new ErrorHttp(409, 'Ese mes ya está cerrado');
  res.status(201).json(await armarMes(db, buseta, anio, mes));
});

// Reabre un mes cerrado con la planilla (para corregir algo y volver a cerrarlo).
router.delete('/:busetaId/cierre', async (req, res) => {
  const db = req.app.locals.db;
  const buseta = await busetaDeRuta(req);
  const { anio, mes } = validar(mesConsulta, req.query);
  if (!(await borrarCierre(db, buseta.id, anio, mes, 'calculado'))) throw noEncontrado('El cierre');
  res.json(await armarMes(db, buseta, anio, mes));
});

// Avisarle al conductor que ya está su producido del mes (campanita y push al
// celular), con el resumen: días, producido y total neto.
const nombreDelMes = (anio, mes) =>
  new Intl.DateTimeFormat('es-CO', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(anio, mes - 1, 1)));

router.post('/:busetaId/avisar', async (req, res) => {
  const db = req.app.locals.db;
  const buseta = await busetaDeRuta(req);
  const { anio, mes } = validar(mesConsulta, req.body);
  if (!buseta.conductor) throw new ErrorHttp(400, 'Esta buseta no tiene conductor asignado');

  const { resumen, liquidacion } = await armarMes(db, buseta, anio, mes);
  if (resumen.bruto === 0) throw new ErrorHttp(400, 'Todavía no hay producido en ese mes');

  const dias = liquidacion
    ? 'Liquidación de la cooperativa'
    : `${resumen.diasTrabajados} ${resumen.diasTrabajados === 1 ? 'día' : 'días'}`;
  // Al conductor y al propietario (si tiene), cada aviso nuevo (se puede volver a
  // avisar si se corrige algo).
  const aviso = {
    clave: `producido-aviso:${buseta.id}:${anio}-${mes}:${Date.now()}`,
    tipo: 'producido',
    cuerpo: `${dias} · Producido ${enPesos(resumen.bruto)} · Total neto ${enPesos(resumen.neto)}`,
  };
  const resultado = await notificar(
    db,
    [
      {
        ...aviso,
        usuarioId: buseta.conductor.id,
        titulo: `Ya está tu producido de ${nombreDelMes(anio, mes)}`,
        url: `/conductor/mi-producido?anio=${anio}&mes=${mes}`,
      },
      ...(buseta.propietario && buseta.propietario.id !== buseta.conductor.id
        ? [
            {
              ...aviso,
              usuarioId: buseta.propietario.id,
              titulo: `Ya está el producido de ${nombreDelMes(anio, mes)} de la ${buseta.numeroInterno}`,
              url: `/conductor/mi-producido?anio=${anio}&mes=${mes}&buseta=${buseta.id}`,
            },
          ]
        : []),
    ],
    { enviador: (req.app.locals.enviador ??= enviadorDesdeEntorno()) },
  );
  res.json({ ...resultado, conductor: buseta.conductor.nombre });
});

// Quita la liquidación y el mes vuelve a quedar abierto.
router.delete('/:busetaId/liquidacion', async (req, res) => {
  const db = req.app.locals.db;
  const buseta = await busetaDeRuta(req);
  const { anio, mes } = validar(mesConsulta, req.query);
  if (!(await borrarCierre(db, buseta.id, anio, mes, 'liquidacion'))) throw noEncontrado('La liquidación');
  res.json(await armarMes(db, buseta, anio, mes));
});

router.get('/', async (req, res) => {
  const { anio, mes } = validar(mesConsulta, req.query);
  const busetaId = Number(req.query.busetaId);
  const buseta = Number.isSafeInteger(busetaId) && busetaId > 0 && (await obtenerBuseta(req.app.locals.db, busetaId));
  if (!buseta) throw noEncontrado('La buseta');
  res.json(await armarMes(req.app.locals.db, buseta, anio, mes));
});

// Fecha 'YYYY-MM-DD' válida, del pasado o de hoy (hora Bogotá).
function fechaDeRuta(req) {
  const { fecha } = req.params;
  const valida = /^\d{4}-\d{2}-\d{2}$/.test(fecha) && !Number.isNaN(Date.parse(fecha));
  if (!valida || new Date(fecha).toISOString().slice(0, 10) !== fecha) {
    throw new ErrorHttp(400, 'Fecha inválida');
  }
  if (fecha > hoyBogota()) throw new ErrorHttp(400, 'No se pueden registrar días que todavía no han pasado');
  return { fecha, anio: Number(fecha.slice(0, 4)), mes: Number(fecha.slice(5, 7)) };
}

// Guarda un día. Si queda todo en cero (sin relevo ni nota), se borra: así
// "vaciar" una celda en la cuadrícula equivale a quitar el registro.
router.put('/:busetaId/:fecha', async (req, res) => {
  const db = req.app.locals.db;
  const buseta = await busetaDeRuta(req);
  const { fecha, anio, mes } = fechaDeRuta(req);
  const datos = validar(diaEsquema, req.body);
  await verificarMesAbierto(db, buseta.id, anio, mes);

  const vacio =
    !datos.relevo &&
    !datos.observacion &&
    ['ingreso', 'peajes', 'salidas', 'acpm', 'acpmCredito', 'mantenimiento'].every((c) => datos[c] === 0);

  if (vacio) {
    await borrarDia(db, buseta.id, fecha);
  } else {
    if (!buseta.conductor) {
      throw new ErrorHttp(400, 'Asigna un conductor a la buseta antes de registrar su producido');
    }
    await guardarDia(db, { busetaId: buseta.id, fecha, conductorId: buseta.conductor.id, creadoPor: req.usuario.id }, datos);
  }

  res.json(await armarMes(db, buseta, anio, mes));
});

router.delete('/:busetaId/:fecha', async (req, res) => {
  const db = req.app.locals.db;
  const buseta = await busetaDeRuta(req);
  const { fecha, anio, mes } = fechaDeRuta(req);
  await verificarMesAbierto(db, buseta.id, anio, mes);
  await borrarDia(db, buseta.id, fecha);
  res.json(await armarMes(db, buseta, anio, mes));
});

// ---- Ajustes del mes: bono y préstamos ----------------------------------------
router.post('/:busetaId/ajustes', async (req, res) => {
  const db = req.app.locals.db;
  const buseta = await busetaDeRuta(req);
  const datos = validar(ajusteEsquema, req.body);
  await verificarMesAbierto(db, buseta.id, datos.anio, datos.mes);
  await crearAjuste(db, { ...datos, busetaId: buseta.id, creadoPor: req.usuario.id });
  res.status(201).json(await armarMes(db, buseta, datos.anio, datos.mes));
});

router.delete('/:busetaId/ajustes/:id', async (req, res) => {
  const db = req.app.locals.db;
  const buseta = await busetaDeRuta(req);
  const ajuste = await obtenerAjuste(db, idDeRuta(req));
  if (!ajuste || ajuste.busetaId !== buseta.id) throw noEncontrado('El ajuste');
  await verificarMesAbierto(db, buseta.id, ajuste.anio, ajuste.mes);
  await borrarAjuste(db, ajuste.id);
  res.json(await armarMes(db, buseta, ajuste.anio, ajuste.mes));
});

// ---- Planillas de despacho: se digitan una por una y el día suma solo ----------
const CAMPOS_DEL_DIA = ['ingreso', 'peajes', 'salidas', 'acpm', 'acpmCredito', 'mantenimiento'];
const ddmm = (fecha) => `${fecha.slice(8, 10)}/${fecha.slice(5, 7)}`;

// El día toma de sus planillas el producido, los peajes y las salidas; lo demás
// (ACPM, La Guaca, mantenimiento, relevo, nota) queda como estaba. Sin planillas
// ni nada más, el día se borra (como al vaciarlo en la cuadrícula).
async function sincronizarDia(db, buseta, fecha, usuarioId) {
  const suma = await sumaPlanillasDelDia(db, buseta.id, fecha);
  const [actual] = await listarDias(db, buseta.id, fecha, fecha);
  const dia = {
    acpm: 0,
    acpmCredito: 0,
    mantenimiento: 0,
    relevo: false,
    observacion: null,
    ...actual,
    ingreso: suma.ingreso,
    peajes: suma.peajes,
    salidas: suma.salidas,
  };
  const vacio = !dia.relevo && !dia.observacion && CAMPOS_DEL_DIA.every((c) => Number(dia[c]) === 0);
  if (vacio) return borrarDia(db, buseta.id, fecha);
  const conductorId = actual?.conductorId ?? buseta.conductor?.id;
  await guardarDia(db, { busetaId: buseta.id, fecha, conductorId, creadoPor: usuarioId }, dia);
}

async function conPlanillas(db, buseta, anio, mes) {
  const { desde, hasta } = rangoDelMes(anio, mes);
  return { planillas: await listarPlanillas(db, buseta.id, desde, hasta), mes: await armarMes(db, buseta, anio, mes) };
}

router.get('/:busetaId/planillas', async (req, res) => {
  const buseta = await busetaDeRuta(req);
  const { anio, mes } = validar(mesConsulta, req.query);
  const { desde, hasta } = rangoDelMes(anio, mes);
  res.json({ planillas: await listarPlanillas(req.app.locals.db, buseta.id, desde, hasta) });
});

router.post('/:busetaId/planillas', async (req, res) => {
  const db = req.app.locals.db;
  const buseta = await busetaDeRuta(req);
  const datos = validar(planillaEsquema, req.body);
  const anio = Number(datos.fecha.slice(0, 4));
  const mes = Number(datos.fecha.slice(5, 7));
  await verificarMesAbierto(db, buseta.id, anio, mes);
  if (!buseta.conductor) throw new ErrorHttp(400, 'Asigna un conductor a la buseta antes de registrar su producido');

  const repetida = (fecha) => {
    const texto = `La planilla ${datos.consecutivo} ya está registrada${fecha ? ` (el ${ddmm(fecha)})` : ''}`;
    return new ErrorHttp(409, texto, { consecutivo: texto });
  };
  if (datos.consecutivo) {
    const existente = await planillaPorConsecutivo(db, buseta.id, datos.consecutivo);
    if (existente) throw repetida(existente.fecha);
  }
  try {
    await crearPlanilla(db, { ...datos, busetaId: buseta.id, creadoPor: req.usuario.id });
  } catch (err) {
    if (err.code === '23505') throw repetida(null); // la guardaron al mismo tiempo
    throw err;
  }
  await sincronizarDia(db, buseta, datos.fecha, req.usuario.id);
  res.status(201).json(await conPlanillas(db, buseta, anio, mes));
});

router.delete('/:busetaId/planillas/:id', async (req, res) => {
  const db = req.app.locals.db;
  const buseta = await busetaDeRuta(req);
  const planilla = await obtenerPlanilla(db, idDeRuta(req));
  if (!planilla || planilla.busetaId !== buseta.id) throw noEncontrado('La planilla');
  const anio = Number(planilla.fecha.slice(0, 4));
  const mes = Number(planilla.fecha.slice(5, 7));
  await verificarMesAbierto(db, buseta.id, anio, mes);
  await borrarPlanilla(db, planilla.id);
  await sincronizarDia(db, buseta, planilla.fecha, req.usuario.id);
  res.json(await conPlanillas(db, buseta, anio, mes));
});

export default router;
