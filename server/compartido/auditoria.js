// Historial de cambios: anota quién cambió qué y cuándo, solo, en cada petición
// que cambia algo (no GET) y sale bien (< 400). Se anota ANTES de responder (en
// Netlify la función se congela apenas responde), envolviendo res.json.
// `describir` (función pura, con pruebas) arma el texto según la ruta.

const pesos = (v) => `$ ${new Intl.NumberFormat('es-CO').format(Number(v) || 0)}`;
const dm = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');
const ma = (b) => (b?.mes && b?.anio ? `${b.mes}/${b.anio}` : '');
const maQ = (q) => (q?.mes && q?.anio ? `${q.mes}/${q.anio}` : '');

const NOMBRE_GASTO = {
  salario_conductor: 'salario',
  prestaciones_conductor: 'prestaciones',
  seguridad_social_conductor: 'seguridad social',
  valor_relevo: 'día de relevo',
  fondo_fijo_arriendo: 'fondo fijo',
  seguro_contractual: 'seguro contractual',
  porcentaje_empresa: 'administración (%)',
  porcentaje_reposicion: 'fondo con cupo (%)',
  mensualidad: 'mensualidad general',
};
const TIPO_AJUSTE = { prestamo: 'un préstamo', mantenimiento: 'un mantenimiento', bono: 'un bono' };

// [método, patrón de la ruta (sin /api), entidad, (partes, cuerpo, query) → resumen]
// El grupo con nombre `b` es la buseta.
const REGLAS = [
  ['PUT', /^\/producido\/rutas\/\d+$/, 'tarifas', () => 'Cambió las tarifas de una ruta'],
  ['PUT', /^\/producido\/gastos-fijos\/(?<clave>\w+)$/, 'gastos_fijos', (m, c) => `Cambió ${NOMBRE_GASTO[m.clave] ?? m.clave} a ${m.clave.startsWith('porcentaje') ? `${c.valor} %` : pesos(c.valor)} desde ${ma(c)}`],
  ['DELETE', /^\/producido\/gastos-fijos\/\d+$/, 'gastos_fijos', () => 'Quitó un cambio de gasto fijo'],
  ['PUT', /^\/producido\/(?<b>\d+)\/valores$/, 'producido', (m, c) => `Cambió los valores del mes ${ma(c)}`],
  ['PUT', /^\/producido\/(?<b>\d+)\/nomina$/, 'producido', (m, c) => `Nómina por días de ${ma(c)}: ${c.dias} de 30`],
  ['PUT', /^\/producido\/(?<b>\d+)\/liquidacion$/, 'producido', (m, c) => `Guardó la liquidación de ${ma(c)} (cerró el mes)`],
  ['DELETE', /^\/producido\/(?<b>\d+)\/liquidacion$/, 'producido', (m, c, q) => `Quitó la liquidación de ${maQ(q)}`],
  ['POST', /^\/producido\/(?<b>\d+)\/cierre$/, 'producido', (m, c) => `Cerró ${ma(c)}`],
  ['DELETE', /^\/producido\/(?<b>\d+)\/cierre$/, 'producido', (m, c, q) => `Reabrió ${maQ(q)}`],
  ['POST', /^\/producido\/(?<b>\d+)\/avisar$/, 'producido', (m, c) => `Le avisó el producido de ${ma(c)}`],
  ['POST', /^\/producido\/(?<b>\d+)\/ajustes$/, 'producido', (m, c) => `Agregó ${TIPO_AJUSTE[c.tipo] ?? 'un ajuste'} de ${pesos(c.valor)}${c.descripcion ? ` (${c.descripcion})` : ''} en ${ma(c)}`],
  ['DELETE', /^\/producido\/(?<b>\d+)\/ajustes\/\d+$/, 'producido', () => 'Quitó un préstamo, bono o mantenimiento del mes'],
  ['POST', /^\/producido\/(?<b>\d+)\/planillas$/, 'producido', (m, c) => `Digitó una planilla de ${pesos(c.valor)} del ${dm(c.fecha)}`],
  ['DELETE', /^\/producido\/(?<b>\d+)\/planillas\/\d+$/, 'producido', () => 'Quitó una planilla'],
  ['PUT', /^\/producido\/(?<b>\d+)\/(?<fecha>\d{4}-\d{2}-\d{2})$/, 'producido', (m, c) => `Editó el día ${dm(m.fecha)}: producido ${pesos(c.ingreso)}, peajes ${pesos(c.peajes)}, salidas ${pesos(c.salidas)}, ACPM ${pesos(c.acpm)}`],
  ['DELETE', /^\/producido\/(?<b>\d+)\/(?<fecha>\d{4}-\d{2}-\d{2})$/, 'producido', (m) => `Borró el día ${dm(m.fecha)}`],
  ['POST', /^\/busetas$/, 'busetas', (m, c) => `Creó la buseta ${c.numeroInterno ?? ''}`.trim()],
  ['PUT', /^\/busetas\/(?<b>\d+)$/, 'busetas', () => 'Editó la buseta (datos y documentos)'],
  ['PUT', /^\/busetas\/(?<b>\d+)\/foto$/, 'busetas', () => 'Cambió la foto de la buseta'],
  ['DELETE', /^\/busetas\/(?<b>\d+)\/foto$/, 'busetas', () => 'Quitó la foto de la buseta'],
  ['POST', /^\/conductores$/, 'usuarios', (m, c) => `Creó el usuario ${c.nombre ?? ''}`.trim()],
  ['PUT', /^\/conductores\/\d+$/, 'usuarios', (m, c) => `Editó al usuario ${c.nombre ?? ''}`.trim()],
  ['POST', /^\/conductores\/\d+\/restablecer-password$/, 'usuarios', () => 'Generó una contraseña temporal'],
  ['PUT', /^\/mensualidades\/(?<b>\d+)$/, 'mensualidades', (m, c) => `Configuró la mensualidad (paga el ${c.paga === 'propietario' ? 'propietario' : 'conductor'}${c.valor ? `, ${pesos(c.valor)}` : ''})`],
  ['PUT', /^\/mensualidades\/(?<b>\d+)\/libres$/, 'mensualidades', (m, c) => `Escogió los meses que se cobran en ${c.anio}`],
  ['PUT', /^\/mensualidades\/(?<b>\d+)\/meses\/(?<anio>\d+)\/(?<mes>\d+)$/, 'mensualidades', (m, c) => `Marcó ${m.mes}/${m.anio} como ${c.cobrar ? 'mes que se cobra' : 'mes que no se cobra'}`],
  ['POST', /^\/mensualidades\/(?<b>\d+)\/pagos$/, 'mensualidades', (m, c) => `Registró el pago de la mensualidad de ${ma(c)}`],
  ['DELETE', /^\/mensualidades\/(?<b>\d+)\/pagos\/\d+$/, 'mensualidades', () => 'Quitó un pago de mensualidad'],
  ['POST', /^\/facturas$/, 'facturas', (m, c) => `Registró la factura "${c.descripcion ?? ''}" de ${pesos(c.precio)}`],
  ['PUT', /^\/facturas\/\d+\/foto$/, 'facturas', () => 'Agregó la foto de una factura'],
  ['DELETE', /^\/facturas\/\d+$/, 'facturas', () => 'Borró una factura'],
  ['PUT', /^\/mantenimiento\/tipos\/(?<clave>\w+)$/, 'mantenimiento', (m) => `Cambió el intervalo de ${m.clave}`],
  ['POST', /^\/mantenimiento\/(?<b>\d+)\/kilometraje$/, 'mantenimiento', (m, c) => `Reportó ${new Intl.NumberFormat('es-CO').format(c.kilometraje ?? 0)} km`],
  ['DELETE', /^\/mantenimiento\/(?<b>\d+)\/kilometraje\/\d+$/, 'mantenimiento', () => 'Borró un reporte de kilometraje'],
  ['POST', /^\/mantenimiento\/(?<b>\d+)\/registros$/, 'mantenimiento', (m, c) => `Registró ${(c.items ?? []).length === 1 ? 'un mantenimiento' : `${(c.items ?? []).length} mantenimientos`} el ${dm(c.fecha)}`],
  ['PUT', /^\/mantenimiento\/(?<b>\d+)\/registros\/\d+$/, 'mantenimiento', () => 'Corrigió un mantenimiento'],
  ['DELETE', /^\/mantenimiento\/(?<b>\d+)\/registros\/\d+$/, 'mantenimiento', () => 'Borró un mantenimiento'],
  ['PUT', /^\/colpass\/(?<b>\d+)$/, 'colpass', () => 'Activó o cambió el Colpass'],
  ['DELETE', /^\/colpass\/(?<b>\d+)$/, 'colpass', () => 'Quitó el Colpass'],
  ['POST', /^\/colpass\/(?:(?<b>\d+)|mio)\/entregas$/, 'colpass', (m, c) => `Registró una entrega de Colpass de ${pesos(c.valor)}`],
  ['DELETE', /^\/colpass\/(?:(?<b>\d+)|mio)\/entregas\/\d+$/, 'colpass', () => 'Quitó una entrega de Colpass'],
  ['POST', /^\/auth\/solicitudes\/\d+\/descartar$/, 'usuarios', () => 'Quitó una solicitud de recuperación de contraseña'],
  ['POST', /^\/auth\/cambiar-password$/, 'usuarios', () => 'Cambió su contraseña'],
  ['POST', /^\/errores\/\d+\/resuelto$/, 'errores', () => 'Marcó un error como resuelto'],
];

// Lo que nunca se guarda en el detalle.
const OCULTOS = new Set(['password', 'actual', 'nueva', 'passwordHash']);

/**
 * @param {{metodo: string, ruta: string, cuerpo?: object, query?: object, busetaSesion?: number|null}} p
 * @returns {{entidad, busetaId, resumen, detalle}|null}  null = no se anota
 */
export function describir({ metodo, ruta, cuerpo = {}, query = {}, busetaSesion = null }) {
  const limpia = ruta.replace(/^\/(api|\.netlify\/functions\/api)/, '').split('?')[0];
  for (const [m, patron, entidad, texto] of REGLAS) {
    if (m !== metodo) continue;
    const r = limpia.match(patron);
    if (!r) continue;
    const partes = r.groups ?? {};
    const c = cuerpo && typeof cuerpo === 'object' && !Buffer.isBuffer(cuerpo) ? cuerpo : {};
    const detalle = Object.keys(c).length
      ? JSON.parse(JSON.stringify(c, (k, v) => (OCULTOS.has(k) ? undefined : v)))
      : null;
    const busetaId = partes.b ? Number(partes.b) : limpia.includes('/mio/') || entidad === 'facturas' ? (c.busetaId ?? busetaSesion) : null;
    return { entidad, busetaId: busetaId ?? null, resumen: texto(partes, c, query), detalle };
  }
  return null;
}

// Middleware: va antes de los módulos. Nunca hace fallar la petición.
export function auditar(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  const original = res.json.bind(res);
  res.json = (cuerpo) => {
    const info =
      res.statusCode < 400 && req.usuario
        ? describir({
            metodo: req.method,
            ruta: req.originalUrl,
            cuerpo: req.body,
            query: req.query,
            busetaSesion: req.usuario.busetaId ?? null,
          })
        : null;
    if (!info) return original(cuerpo);
    req.app.locals.db
      .query(
        `INSERT INTO cambio (usuario_id, metodo, ruta, entidad, buseta_id, resumen, detalle)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [req.usuario.id, req.method, req.originalUrl.slice(0, 300), info.entidad, info.busetaId, info.resumen.slice(0, 500), info.detalle ? JSON.stringify(info.detalle) : null],
      )
      .catch((err) => console.error('Historial: no se pudo anotar el cambio', err.message))
      .finally(() => original(cuerpo));
    return res;
  };
  next();
}
