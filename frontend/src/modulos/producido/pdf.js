import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { fecha, nombreMes, numero } from '../../compartido/utilidades/formato.js';
import { NOMINA, OPERATIVOS } from './liquidacion.js';
import { lineasResumen } from './textos.js';

// PDF del mes de una buseta, generado en el navegador (nada sale del celular):
// encabezado, cifras principales, el resumen como en la planilla (o la
// liquidación de la cooperativa, si el mes se cerró con ella), la conciliación
// (solo admin) y los días. Sirve igual para el admin (`mes` de /producido) y
// para el conductor (`mes` de /producido/mio).
//
// Las fuentes del PDF (Helvetica) no traen "−" ni "✓": se usa "-" y texto.

const NEGRO = [0, 0, 0];
const BLANCO = [255, 255, 255];
const PIZARRA = [94, 94, 94];
const CENIZA = [175, 175, 175];
const LINEA = [226, 226, 226];
const NIEBLA = [246, 246, 246];
const VERDE = [31, 107, 58];
const ROJO = [161, 29, 20];
const TURQUESA = [157, 205, 214];
// Tonos de gris para repartir los gastos (el más grande, el más oscuro).
const TONOS = [26, 61, 94, 122, 149, 175, 196, 214].map((t) => [t, t, t]);
const tono = (i) => TONOS[Math.min(i, TONOS.length - 1)];
const MARGEN = 16;

// Helvetica no trae el "−" de los números negativos (ni espacios raros): sin
// esto jsPDF escribe la cifra letra por letra y con comillas.
const plano = (texto) => String(texto).replace(/−/g, '-').replace(/\s/g, ' ');
const enPesos = (valor) => `${valor < 0 ? '-' : ''}$ ${numero(Math.abs(valor))}`;
const menos = (valor) => (valor ? `- ${numero(valor)}` : '0');
const conSigno = (valor) => (valor === 0 ? 'Igual' : `${valor > 0 ? '+' : '-'} ${numero(Math.abs(valor))}`);
const porciento = (valor, base) => (base > 0 ? `${Math.round((valor / base) * 1000) / 10} %`.replace('.', ',') : '');
const mayuscula = (t) => t.replace(/^./, (l) => l.toUpperCase());
const semana = new Intl.DateTimeFormat('es-CO', { weekday: 'short', timeZone: 'UTC' });
const diaCorto = (iso) => `${semana.format(new Date(`${iso}T12:00:00Z`)).replace('.', '')} ${iso.slice(8)}`;

// En las tablas de números, el título y el total también van a la derecha
// (columnStyles solo alinea el cuerpo). Y todo el texto, limpio para Helvetica.
const numerosALaDerecha = ({ cell, column, section }) => {
  cell.text = cell.text.map(plano);
  if (column.index > 0 && section !== 'body') cell.styles.halign = 'right';
};

// Título de sección: una rayita negra a la izquierda y el texto.
function titulo(doc, texto, y, nota) {
  doc.setFillColor(...NEGRO).rect(MARGEN, y - 4, 1.4, 5.2, 'F');
  doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(...NEGRO);
  doc.text(plano(texto), MARGEN + 4, y);
  if (nota) {
    doc.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(...PIZARRA);
    doc.text(plano(nota), doc.internal.pageSize.getWidth() - MARGEN, y, { align: 'right' });
  }
  return y + 5;
}

// Si no cabe lo que sigue, a la página siguiente.
function espacio(doc, y, alto) {
  if (y + alto <= doc.internal.pageSize.getHeight() - 20) return y;
  doc.addPage();
  return 20;
}

// Píldora (rectángulo redondeado con texto centrado).
function pildora(doc, texto, xDerecha, y, { fondo, color }) {
  doc.setFont('helvetica', 'bold').setFontSize(7.5);
  const ancho = doc.getTextWidth(texto) + 8;
  doc.setFillColor(...fondo).roundedRect(xDerecha - ancho, y - 4.2, ancho, 6.4, 3.2, 3.2, 'F');
  doc.setTextColor(...color).text(texto, xDerecha - ancho / 2, y, { align: 'center' });
}

// Los gastos del mes, de mayor a menor, y la base (lo producido).
function gastosDelMes(mes) {
  const l = mes.liquidacion;
  if (l) {
    const lineas = [...OPERATIVOS, ...NOMINA].filter(([clave]) => l[clave] > 0).map(([clave, nombre]) => [nombre, l[clave]]);
    if (l.combustibleLaGuaca > 0) lineas.push(['Combustible La Guaca', l.combustibleLaGuaca]);
    return { base: l.totalBruto, lineas: lineas.sort((a, b) => b[1] - a[1]) };
  }
  const { descuentos, acpm } = lineasResumen(mes);
  return { base: mes.resumen.bruto, lineas: [...descuentos, ...acpm].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]) };
}

// "De cada $ 100 producidos": una barra con todo lo producido repartido en los
// gastos (grises) y lo que queda (verde), con la leyenda debajo.
function barraReparto(doc, y, { base, lineas, neto }) {
  const ancho = doc.internal.pageSize.getWidth() - MARGEN * 2;
  const total = Math.max(base, lineas.reduce((t, [, v]) => t + v, 0) + Math.max(neto, 0), 1);
  let x = MARGEN;
  const alto = 7;
  doc.setFillColor(...NIEBLA).roundedRect(MARGEN, y, ancho, alto, 1.5, 1.5, 'F');
  const partes = [...lineas.map(([nombre, v], i) => [nombre, v, tono(i)]), ...(neto > 0 ? [['Le queda', neto, VERDE]] : [])];
  partes.forEach(([, v, color]) => {
    const w = (v / total) * ancho;
    doc.setFillColor(...color).rect(x, y, w, alto, 'F');
    x += w;
    doc.setDrawColor(...BLANCO).setLineWidth(0.3).line(x, y, x, y + alto);
  });
  // Leyenda en 3 columnas
  const col = ancho / 3;
  partes.forEach(([nombre, v, color], i) => {
    const cx = MARGEN + (i % 3) * col;
    const cy = y + alto + 6 + Math.floor(i / 3) * 5;
    doc.setFillColor(...color).roundedRect(cx, cy - 2.4, 2.6, 2.6, 0.5, 0.5, 'F');
    doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(...NEGRO);
    const corto = nombre.replace(/ \(.*\)$/, '');
    doc.text(plano(corto.length > 30 ? `${corto.slice(0, 29)}…` : corto), cx + 4, cy);
    doc.setFont('helvetica', 'bold').setTextColor(...(color === VERDE ? VERDE : PIZARRA));
    doc.text(`$ ${Math.round((v / Math.max(base, 1)) * 100)}`, cx + col - 4, cy, { align: 'right' });
  });
  return y + alto + 6 + Math.ceil(partes.length / 3) * 5 + 4;
}

// Tabla de concepto → barrita → % → valor, con filas de total en negro.
function tablaResumen(doc, y, filas, base) {
  autoTable(doc, {
    startY: y,
    margin: { left: MARGEN, right: MARGEN },
    theme: 'plain',
    styles: { font: 'helvetica', fontSize: 9.5, cellPadding: { top: 1.7, bottom: 1.7, left: 2.5, right: 2.5 }, textColor: NEGRO },
    columnStyles: {
      1: { cellWidth: 38 },
      2: { halign: 'right', cellWidth: 16, textColor: PIZARRA, fontSize: 8 },
      3: { halign: 'right', cellWidth: 34 },
    },
    body: filas.map(([concepto, valor, total, monto]) =>
      total
        ? [
            { content: concepto, colSpan: 3, styles: { fillColor: NEGRO, textColor: BLANCO, fontStyle: 'bold', fontSize: 10.5 } },
            { content: valor, styles: { fillColor: NEGRO, textColor: BLANCO, fontStyle: 'bold', fontSize: 10.5, halign: 'right' } },
          ]
        : [concepto, '', monto ? porciento(monto, base) : '', valor],
    ),
    didParseCell: ({ cell }) => {
      cell.text = cell.text.map(plano);
    },
    didDrawCell: ({ doc: d, cell, row, column, section }) => {
      const fila = filas[row.index];
      if (section !== 'body' || fila[2]) return;
      // Barrita: la parte de lo producido que se fue en este concepto
      if (column.index === 1 && fila[3] && base > 0) {
        const w = cell.width - 4;
        const cy = cell.y + cell.height / 2 - 1;
        d.setFillColor(...NIEBLA).roundedRect(cell.x + 2, cy, w, 2, 1, 1, 'F');
        d.setFillColor(...(fila[4] ?? NEGRO)).roundedRect(cell.x + 2, cy, Math.max(0.8, Math.min(1, fila[3] / base) * w), 2, 1, 1, 'F');
      }
      d.setDrawColor(...LINEA).setLineWidth(0.2);
      d.line(cell.x, cell.y + cell.height, cell.x + cell.width, cell.y + cell.height);
    },
  });
  return doc.lastAutoTable.finalY + 8;
}

const mejorDia = (mes) =>
  mes.dias.filter((d) => Number(d.ingreso) > 0).reduce((m, d) => (!m || Number(d.ingreso) > Number(m.ingreso) ? d : m), null);

// Producido de cada día en barras, con la raya del promedio y el mejor día.
function graficaDias(doc, y, mes) {
  const ancho = doc.internal.pageSize.getWidth() - MARGEN * 2;
  const alto = 30;
  const diasMes = new Date(Date.UTC(mes.anio, mes.mes, 0)).getUTCDate();
  const trabajados = mes.dias.filter((d) => Number(d.ingreso) > 0);
  const maximo = Math.max(...trabajados.map((d) => Number(d.ingreso)), 1);
  const promedio = Math.round(trabajados.reduce((t, d) => t + Number(d.ingreso), 0) / trabajados.length);
  const mejor = mejorDia(mes);
  const paso = ancho / diasMes;
  for (let dia = 1; dia <= diasMes; dia += 1) {
    const reg = mes.dias.find((d) => Number(d.fecha.slice(8)) === dia);
    const v = Number(reg?.ingreso ?? 0);
    const h = Math.max((v / maximo) * alto, 0.7);
    const x = MARGEN + (dia - 1) * paso + paso * 0.18;
    doc.setFillColor(...(v <= 0 ? LINEA : reg === mejor ? VERDE : NEGRO));
    doc.roundedRect(x, y + alto - h, paso * 0.64, h, 0.6, 0.6, 'F');
    if (dia === 1 || dia % 5 === 0) {
      doc.setFont('helvetica', 'normal').setFontSize(6.5).setTextColor(...PIZARRA);
      doc.text(String(dia), x + paso * 0.32, y + alto + 4, { align: 'center' });
    }
  }
  const yp = y + alto - (promedio / maximo) * alto;
  doc.setDrawColor(...TURQUESA.map((c) => c - 60)).setLineWidth(0.35).setLineDashPattern([1.2, 1], 0);
  doc.line(MARGEN, yp, MARGEN + ancho, yp);
  doc.setLineDashPattern([], 0);
  doc.setFont('helvetica', 'bold').setFontSize(7).setTextColor(60, 120, 130);
  doc.text(plano(`Promedio ${enPesos(promedio)}`), MARGEN + ancho, yp - 1.3, { align: 'right' });
  return y + alto + 10;
}

/**
 * @param {object} mes  el mes de /producido (admin) o de /producido/mio (conductor)
 * @param {{ conductor?: string }} [opciones]  nombre del conductor (el admin lo tiene en mes.buseta)
 */
export function exportarMesPdf(mes, { conductor } = {}) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const ancho = doc.internal.pageSize.getWidth();
  const r = mes.resumen;
  const periodo = mayuscula(nombreMes(mes.anio, mes.mes));
  const nombreConductor = conductor ?? mes.buseta.conductor?.nombre;
  const laGuaca = mes.liquidacion?.combustibleLaGuaca ?? 0;
  const neto = mes.liquidacion ? mes.liquidacion.netoAPagar - laGuaca : r.neto;
  const { base, lineas } = gastosDelMes(mes);

  // ---- Encabezado negro: el mes en grande, la buseta y el estado
  doc.setFillColor(...NEGRO).rect(0, 0, ancho, 45, 'F');
  doc.setFont('helvetica', 'bold').setFontSize(8).setTextColor(...CENIZA);
  doc.text('EL PRODUCIDO  ·  RESUMEN DEL MES', MARGEN, 12);
  doc.setFontSize(26).setTextColor(...BLANCO);
  doc.text(periodo, MARGEN, 25);
  doc.setFont('helvetica', 'normal').setFontSize(12);
  doc.text(plano(`Buseta ${mes.buseta.numeroInterno}  ·  ${mes.buseta.placa}`), MARGEN, 33);
  doc.setFontSize(9).setTextColor(...CENIZA);
  const detalle = [
    nombreConductor && `Conductor: ${nombreConductor}`,
    mes.buseta.tieneCupo === false ? 'Sin cupo (paga arriendo)' : mes.buseta.tieneCupo && 'Con cupo',
  ].filter(Boolean);
  doc.text(plano(detalle.join('   ·   ')), MARGEN, 39);
  const estado = mes.liquidacion ? 'LIQUIDACIÓN DE LA COOPERATIVA' : mes.cerrado ? 'MES CERRADO' : 'MES ABIERTO';
  pildora(doc, estado, ancho - MARGEN, 14, mes.cerrado || mes.liquidacion ? { fondo: BLANCO, color: NEGRO } : { fondo: [60, 60, 60], color: BLANCO });
  doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(...CENIZA);
  const nota = mes.liquidacion
    ? `Liquidación${mes.liquidacion.fecha ? ` del ${fecha(mes.liquidacion.fecha)}` : ''}`
    : mes.cerrado
      ? 'Valores definitivos'
      : 'Valores preliminares: pueden cambiar';
  doc.text(plano(nota), ancho - MARGEN, 21, { align: 'right' });

  // ---- Cuatro cifras
  let y = 52;
  const promedio = r.diasTrabajados > 0 ? Math.round(r.bruto / r.diasTrabajados) : 0;
  const cifras = [
    ['PRODUCIDO', enPesos(base), mes.liquidacion ? 'Total bruto de la liquidación' : 'Lo que entró en el mes'],
    [
      'DÍAS TRABAJADOS',
      mes.liquidacion && r.diasTrabajados === 0 ? '-' : String(r.diasTrabajados),
      promedio ? `${enPesos(promedio)} por día` : '',
    ],
    ['GASTOS', enPesos(base - neto), base > 0 ? `${porciento(base - neto, base)} de lo producido` : ''],
    [neto < 0 ? 'PÉRDIDA' : mes.liquidacion && !laGuaca ? 'NETO A PAGAR' : 'LE QUEDA', enPesos(neto), base > 0 ? `${neto < 0 ? 'Pierde' : 'Quedan'} $ ${Math.abs(Math.round((neto / base) * 100))} de cada $ 100` : ''],
  ];
  const anchoCifra = (ancho - MARGEN * 2 - 9) / 4;
  cifras.forEach(([etiqueta, valor, pie], i) => {
    const x = MARGEN + i * (anchoCifra + 3);
    const destacada = i === 3;
    doc.setFillColor(...(destacada ? NEGRO : NIEBLA)).roundedRect(x, y, anchoCifra, 25, 2.5, 2.5, 'F');
    doc.setTextColor(...(destacada ? CENIZA : PIZARRA)).setFont('helvetica', 'bold').setFontSize(7);
    doc.text(plano(etiqueta), x + 4, y + 6.5);
    doc.setTextColor(...(destacada ? (neto < 0 ? [255, 138, 128] : BLANCO) : NEGRO)).setFontSize(14);
    doc.text(plano(valor), x + 4, y + 15);
    doc.setFont('helvetica', 'normal').setFontSize(7).setTextColor(...(destacada ? CENIZA : PIZARRA));
    doc.text(plano(pie), x + 4, y + 21);
  });
  y += 33;

  // ---- De cada $ 100 producidos
  if (base > 0 && lineas.length > 0) {
    y = titulo(doc, 'De cada $ 100 producidos', y, neto < 0 ? `Los gastos pasaron lo producido en ${enPesos(-neto)}` : `quedan $ ${Math.round((neto / base) * 100)}`);
    y = barraReparto(doc, y + 1, { base, lineas, neto });
  }

  // ---- Resumen (o la liquidación de la cooperativa)
  const tonoDe = (nombre) => tono(lineas.findIndex(([n]) => n === nombre));
  y = espacio(doc, y, 60);
  if (mes.liquidacion) {
    const l = mes.liquidacion;
    y = titulo(doc, 'Liquidación de la cooperativa', y);
    const filasDe = (grupo) =>
      grupo.filter(([clave]) => l[clave] > 0).map(([clave, nombre]) => [nombre, menos(l[clave]), false, l[clave], tonoDe(nombre)]);
    y = tablaResumen(
      doc,
      y,
      [
        ['Total bruto', enPesos(l.totalBruto), true],
        ...filasDe(OPERATIVOS),
        ...filasDe(NOMINA),
        ['Neto a pagar', enPesos(l.netoAPagar), true],
        ...(laGuaca > 0
          ? [
              ['Combustible La Guaca (cuenta de cobro)', menos(laGuaca), false, laGuaca, tonoDe('Combustible La Guaca')],
              ['Producido neto', enPesos(neto), true],
            ]
          : []),
      ],
      base,
    );
  } else {
    const { descuentos, acpm } = lineasResumen(mes);
    y = titulo(doc, 'En qué se fue la plata', y);
    y = tablaResumen(
      doc,
      y,
      [
        ['Producido del mes', enPesos(r.bruto)],
        ...descuentos.map(([c, v]) => [c, menos(v), false, v, tonoDe(c)]),
        ['Total bruto', enPesos(r.netoAntesAcpm), true],
        ...acpm.map(([c, v]) => [c, menos(v), false, v, tonoDe(c)]),
        ['Total neto', enPesos(r.neto), true],
        ...(r.acpmCredito > 0 ? [['Por pagar a La Guaca', enPesos(r.acpmCredito)]] : []),
      ],
      base,
    );
  }

  // ---- Producido por día
  if (mes.dias.some((d) => Number(d.ingreso) > 0)) {
    const mejor = mejorDia(mes);
    y = titulo(doc, 'Producido por día', espacio(doc, y, 50), `Mejor día: el ${Number(mejor.fecha.slice(8))}, con ${enPesos(Number(mejor.ingreso))}`);
    y = graficaDias(doc, y + 5, mes);
  }

// ---- Conciliación (solo la trae el admin)
  if (mes.conciliacion) {
    const c = mes.conciliacion;
    y = titulo(doc, 'Planilla vs. cooperativa', espacio(doc, y, 40));
    autoTable(doc, {
      startY: y,
      margin: { left: MARGEN, right: MARGEN },
      theme: 'plain',
      styles: { fontSize: 9, cellPadding: 1.8, textColor: NEGRO },
      headStyles: { fontStyle: 'bold', textColor: PIZARRA, lineWidth: { bottom: 0.4 }, lineColor: NEGRO },
      footStyles: { fontStyle: 'bold', fillColor: NIEBLA },
      columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right', fontStyle: 'bold' } },
      didParseCell: numerosALaDerecha,
      head: [['Concepto', 'Planilla', 'Cooperativa', 'Diferencia']],
      body: c.lineas.map((l) => [l.nota ? `${l.nombre} (${l.nota.toLowerCase()})` : l.nombre, numero(l.planilla), numero(l.cooperativa), conSigno(l.diferencia)]),
      foot: [['Neto', numero(c.neto.planilla), numero(c.neto.cooperativa), conSigno(c.neto.diferencia)]],
    });
    y = doc.lastAutoTable.finalY + 4;
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(...PIZARRA);
    doc.text('Diferencia = cooperativa - planilla (en un descuento, + = la cooperativa descontó más).', MARGEN, y);
    y += 10;
  }

  // ---- Días del mes
  if (mes.dias.length > 0) {
    const hay = (campo) => mes.dias.some((d) => Number(d[campo] ?? 0) > 0);
    const columnas = [
      ['ingreso', 'Producido'],
      ['peajes', 'Peajes'],
      ['salidas', 'Salidas'],
      ['acpm', 'ACPM'],
      hay('acpmCredito') && ['acpmCredito', 'La Guaca'],
      hay('mantenimiento') && ['mantenimiento', 'Mantenim.'],
    ].filter(Boolean);
    const conRelevo = mes.dias.some((d) => d.relevo);
    const total = (campo) => mes.dias.reduce((t, d) => t + Number(d[campo] ?? 0), 0);

    y = titulo(doc, 'Días del mes', espacio(doc, y, 30), `${r.diasTrabajados} trabajados`);
    autoTable(doc, {
      startY: y,
      margin: { left: MARGEN, right: MARGEN },
      theme: 'plain',
      styles: { fontSize: 9, cellPadding: 1.6, textColor: NEGRO },
      headStyles: { fillColor: NEGRO, textColor: BLANCO, fontStyle: 'bold' },
      footStyles: { fillColor: NIEBLA, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: NIEBLA },
      columnStyles: Object.fromEntries(columnas.map((_, i) => [i + 1, { halign: 'right' }])),
      didParseCell: numerosALaDerecha,
      head: [['Día', ...columnas.map(([, nombre]) => nombre), ...(conRelevo ? ['Relevo'] : [])]],
      body: mes.dias.map((d) => [
        diaCorto(d.fecha),
        ...columnas.map(([campo]) => (Number(d[campo] ?? 0) ? numero(d[campo]) : '')),
        ...(conRelevo ? [d.relevo ? 'Sí' : ''] : []),
      ]),
      foot: [['Total', ...columnas.map(([campo]) => numero(total(campo))), ...(conRelevo ? [String(mes.dias.filter((d) => d.relevo).length)] : [])]],
    });
  }

  // ---- Pie de página en todas las hojas
  const generado = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', dateStyle: 'long', timeStyle: 'short' }).format(new Date());
  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i += 1) {
    doc.setPage(i);
    const alto = doc.internal.pageSize.getHeight();
    doc.setDrawColor(...LINEA).setLineWidth(0.2).line(MARGEN, alto - 12, ancho - MARGEN, alto - 12);
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(...PIZARRA);
    doc.setFillColor(...NEGRO).roundedRect(MARGEN, alto - 9.6, 3.2, 3.2, 0.6, 0.6, 'F');
    doc.text(plano(`El Producido · Colectivos del Café   ·   Generado el ${generado}`), MARGEN + 5, alto - 7);
    doc.text(`Página ${i} de ${paginas}`, ancho - MARGEN, alto - 7, { align: 'right' });
  }

  doc.save(`producido-${mes.buseta.numeroInterno}-${mes.anio}-${String(mes.mes).padStart(2, '0')}.pdf`);
}
