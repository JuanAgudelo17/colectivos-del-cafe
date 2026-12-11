// Datos de rentabilidad que usan otros módulos (y las rutas de este).
import { listarBusetas } from '../busetas/index.js';
import { datosDelAnio, parametrosDelMes, primerAnio, rangoDelMes } from '../producido/index.js';
import { armarAnio } from './calculo.js';
import { metaDiaria } from './proyeccion.js';

// Rentabilidad de un año de las busetas que pase el filtro, con los años que
// tienen datos (del primero al actual, el más reciente primero) para el selector.
export async function calcularAnio(db, anio, mesActual, filtro = () => true) {
  const meses = Array.from({ length: 12 }, (_, i) => i + 1);
  const [busetas, { dias, ajustes, cierres, nominas, valores }, parametros, primero] = await Promise.all([
    listarBusetas(db),
    datosDelAnio(db, anio),
    Promise.all(meses.map((mes) => parametrosDelMes(db, rangoDelMes(anio, mes).hasta))),
    primerAnio(db),
  ]);

  const resultado = armarAnio({
    anio,
    mesActual,
    busetas: busetas.filter(filtro),
    dias,
    ajustes,
    cierres,
    nominas,
    valores,
    parametrosPorMes: Object.fromEntries(meses.map((mes, i) => [mes, parametros[i]])),
  });

  const desde = Math.min(primero ?? mesActual.anio, mesActual.anio);
  const anios = Array.from({ length: mesActual.anio - desde + 1 }, (_, i) => mesActual.anio - i);
  return { resultado, anios };
}

// Busetas que van por debajo de la meta del día: sus últimos 3 días trabajados
// del mes en curso quedaron todos por debajo (para avisarle al admin).
export async function busetasBajoMeta(db, hoy) {
  const [anio, mes, dia] = hoy.split('-').map(Number);
  const { resultado } = await calcularAnio(db, anio, { anio, mes }, (b) => b.activo);
  const diasDelMes = rangoDelMes(anio, mes).ultimoDia;
  const bajas = [];
  for (const { buseta, meses } of resultado.busetas) {
    const enCurso = meses.find((m) => m.enCurso);
    if (!enCurso || enCurso.deLiquidacion || enCurso.diasTrabajados < 3) continue;
    const meta = metaDiaria(enCurso, { diasDelMes, diaDeHoy: dia, tieneCupo: buseta.tieneCupo });
    if (!meta) continue;
    const { rows } = await db.query(
      `SELECT fecha::text AS fecha, ingreso::float AS ingreso FROM producido_diario
        WHERE buseta_id = $1 AND fecha BETWEEN $2 AND $3 AND ingreso > 0
        ORDER BY fecha DESC LIMIT 3`,
      [buseta.id, rangoDelMes(anio, mes).desde, hoy],
    );
    if (rows.length === 3 && rows.every((r) => r.ingreso < meta.meta)) {
      bajas.push({ busetaId: buseta.id, numeroInterno: buseta.numeroInterno, meta: meta.meta, dias: rows });
    }
  }
  return bajas;
}
