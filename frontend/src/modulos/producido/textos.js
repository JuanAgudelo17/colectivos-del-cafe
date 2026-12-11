import { numero } from '../../compartido/utilidades/formato.js';

// Textos compartidos entre el resumen en pantalla y el PDF.
// La línea del conductor dice los días cuando la nómina se cobra por días (de 30).
// Si la nómina tiene valores propios de este mes, también lo dice.
const NOMINA = ['salario_conductor', 'prestaciones_conductor', 'seguridad_social_conductor'];
export function textoConductor(mes) {
  const partes = [];
  if (mes.diasNomina != null) partes.push(`${mes.diasNomina} de 30 días`);
  if (NOMINA.some((c) => mes.valoresMes?.[c] != null)) partes.push('valores de este mes');
  return partes.length ? `Conductor (${partes.join(', ')})` : 'Conductor (salario, prestaciones y seg. social)';
}

const porciento = (v) => `${Math.round(v * 10000) / 100} %`;

// Líneas del resumen como en la planilla (igual que ResumenMes): las usan el PDF
// y el Excel.
export function lineasResumen(mes) {
  const r = mes.resumen;
  const ajustes = (tipo, titulo) =>
    mes.ajustes.filter((a) => a.tipo === tipo).map((a) => [`${titulo}${a.descripcion ? ` · ${a.descripcion}` : ''}`, a.valor]);
  return {
    descuentos: [
      [`Empresa (${porciento(mes.porcentajeEmpresa)})`, r.empresa],
      [r.fondoFijo ? 'Fondo de reposición (fijo, paga arriendo)' : `Fondo de reposición (${porciento(mes.porcentajeReposicion)})`, r.reposicion],
      [textoConductor(mes), r.conductor],
      ['Peajes', r.peajes],
      ['Salidas', r.salidas],
      r.mantenimiento > 0 && ['Mantenimiento', r.mantenimiento],
      r.arriendo > 0 && [mes.valoresMes?.valor_arriendo != null ? 'Arriendo (este mes)' : 'Arriendo', r.arriendo],
      r.relevo > 0 && [`Relevo (${r.diasRelevo} × ${numero(mes.valorRelevo)})`, r.relevo],
      r.seguroContractual > 0 && ['Seguro contractual', r.seguroContractual],
      ...ajustes('prestamo', 'Préstamo'),
      ...ajustes('bono', 'Bono'),
    ].filter(Boolean),
    acpm: [['ACPM conductor', r.acpmConductor], r.acpmCredito > 0 && ['ACPM La Guaca (crédito)', r.acpmCredito]].filter(Boolean),
  };
}
