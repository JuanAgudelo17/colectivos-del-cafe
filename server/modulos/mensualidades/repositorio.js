// Consultas del módulo mensualidades. Meses como 'YYYY-MM-01' (texto).

const CAMPOS_CONFIG = `
  buseta_id        AS "busetaId",
  paga,
  valor,
  valor_hasta::text AS "valorHasta",
  desde::text       AS "desde",
  dia_pago          AS "diaPago",
  activo
`;

export async function obtenerConfig(db, busetaId) {
  const { rows } = await db.query(`SELECT ${CAMPOS_CONFIG} FROM mensualidad WHERE buseta_id = $1`, [busetaId]);
  return rows[0] ?? null;
}

export async function listarConfigs(db) {
  const { rows } = await db.query(`SELECT ${CAMPOS_CONFIG} FROM mensualidad`);
  return rows;
}

export async function guardarConfig(db, busetaId, c, actualizadoPor) {
  await db.query(
    `INSERT INTO mensualidad (buseta_id, paga, valor, valor_hasta, desde, dia_pago, activo, actualizado_por)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (buseta_id) DO UPDATE
       SET paga = EXCLUDED.paga, valor = EXCLUDED.valor, valor_hasta = EXCLUDED.valor_hasta,
           desde = EXCLUDED.desde, dia_pago = EXCLUDED.dia_pago, activo = EXCLUDED.activo,
           actualizado_por = EXCLUDED.actualizado_por, actualizado_en = now()`,
    [busetaId, c.paga, c.valor, c.valorHasta, c.desde, c.diaPago, c.activo, actualizadoPor],
  );
}

const CAMPOS_PAGO = `id, buseta_id AS "busetaId", anio, mes, valor, fecha::text AS fecha`;

export async function pagosDe(db, busetaId) {
  const { rows } = await db.query(`SELECT ${CAMPOS_PAGO} FROM pago_mensualidad WHERE buseta_id = $1 ORDER BY anio, mes`, [
    busetaId,
  ]);
  return rows;
}

export async function todosLosPagos(db) {
  const { rows } = await db.query(`SELECT ${CAMPOS_PAGO} FROM pago_mensualidad ORDER BY anio, mes`);
  return rows;
}

export async function obtenerPago(db, id) {
  const { rows } = await db.query(`SELECT ${CAMPOS_PAGO} FROM pago_mensualidad WHERE id = $1`, [id]);
  return rows[0] ?? null;
}

export async function crearPago(db, p) {
  await db.query(
    `INSERT INTO pago_mensualidad (buseta_id, anio, mes, valor, fecha, registrado_por) VALUES ($1, $2, $3, $4, $5, $6)`,
    [p.busetaId, p.anio, p.mes, p.valor, p.fecha, p.registradoPor],
  );
}

export async function borrarPago(db, id) {
  await db.query('DELETE FROM pago_mensualidad WHERE id = $1', [id]);
}

// Valor general de la mensualidad (Gastos fijos), con sus vigencias.
export async function historialGeneral(db) {
  const { rows } = await db.query(
    `SELECT valor::float AS valor, vigente_desde::text AS "vigenteDesde"
       FROM parametro WHERE clave = 'mensualidad' ORDER BY vigente_desde`,
  );
  return rows;
}

// ---- Meses que no se cobran ----------------------------------------------------

export async function libresDe(db, busetaId) {
  const { rows } = await db.query('SELECT anio, mes FROM mensualidad_mes_libre WHERE buseta_id = $1 ORDER BY anio, mes', [
    busetaId,
  ]);
  return rows;
}

export async function todosLosLibres(db) {
  const { rows } = await db.query('SELECT buseta_id AS "busetaId", anio, mes FROM mensualidad_mes_libre');
  return rows;
}

export async function marcarLibre(db, busetaId, anio, mes, libre) {
  if (libre) {
    await db.query(
      'INSERT INTO mensualidad_mes_libre (buseta_id, anio, mes) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
      [busetaId, anio, mes],
    );
  } else {
    await db.query('DELETE FROM mensualidad_mes_libre WHERE buseta_id = $1 AND anio = $2 AND mes = $3', [busetaId, anio, mes]);
  }
}

// Deja exactamente esos meses libres en ese año.
export async function guardarLibresDelAnio(db, busetaId, anio, meses) {
  await db.query('DELETE FROM mensualidad_mes_libre WHERE buseta_id = $1 AND anio = $2', [busetaId, anio]);
  for (const mes of meses) await marcarLibre(db, busetaId, anio, mes, true);
}
