// Textos compartidos entre el resumen en pantalla y el PDF.
// La línea del conductor dice los días cuando la nómina se cobra por días (de 30).
export const textoConductor = (mes) =>
  mes.diasNomina != null
    ? `Conductor (${mes.diasNomina} de 30 días)`
    : 'Conductor (salario, prestaciones y seg. social)';
