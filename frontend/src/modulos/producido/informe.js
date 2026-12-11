// Informe del mes para el dueño (PDF de una hoja, en el navegador): lo producido,
// en qué se fue la plata, lo que queda, el mes en números frente al anterior y
// el producido por día. Se carga solo al tocar "Informe del mes".
import { jsPDF } from 'jspdf';
import { fechaLargaHoy, nombreMes, numero } from '../../compartido/utilidades/formato.js';
import { lineasResumen } from './textos.js';

const M = 16; // margen
const ANCHO = 216; // carta, en mm
const NEGRO = [0, 0, 0];
const GRIS = [94, 94, 94];
const CLARO = [238, 238, 238];
const VERDE = [31, 107, 58];
const TONOS = [17, 51, 80, 107, 134, 160, 185, 207, 222];
const pesos = (v) => `${v < 0 ? '-' : ''}$ ${numero(Math.abs(v))}`;
const mayuscula = (t) => t.replace(/^./, (l) => l.toUpperCase());
const porcentaje = (a, b) => (b > 0 ? Math.round(((a - b) / b) * 100) : null);

/**
 * @param {object} mes       el mes (de /producido o /producido/mio)
 * @param {object} [anterior] el mes anterior (para comparar), si hay
 */
export function exportarInforme(mes, anterior = null) {
  const doc = new jsPDF({ unit: 'mm', format: 'letter' });
  const r = mes.resumen;
  const nombre = mayuscula(nombreMes(mes.anio, mes.mes));
  const ancho = ANCHO - 2 * M;

  // ---- Encabezado negro
  doc.setFillColor(...NEGRO);
  doc.rect(0, 0, ANCHO, 42, 'F');
  doc.setTextColor(175, 175, 175);
  doc.setFontSize(9);
  doc.text('INFORME DEL MES · EL PRODUCIDO', M, 14);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(22);
  doc.text(nombre, M, 26);
  doc.setFontSize(11);
  doc.text(`Buseta ${mes.buseta.numeroInterno} · ${mes.buseta.placa}`, M, 34);

  // ---- Tres cifras
  const gastos = r.bruto - r.neto;
  const cajas = [
    ['Producido', r.bruto, NEGRO],
    ['Gastos', gastos, GRIS],
    [r.neto < 0 ? 'Pérdida' : 'Le queda', r.neto, r.neto < 0 ? [161, 29, 20] : VERDE],
  ];
  const anchoCaja = (ancho - 8) / 3;
  cajas.forEach(([texto, valor, color], i) => {
    const x = M + i * (anchoCaja + 4);
    doc.setDrawColor(226, 226, 226);
    doc.roundedRect(x, 50, anchoCaja, 26, 2, 2, 'S');
    doc.setTextColor(...GRIS);
    doc.setFontSize(9);
    doc.text(texto, x + 5, 58);
    doc.setTextColor(...color);
    doc.setFontSize(16);
    doc.text(pesos(valor), x + 5, 70);
  });
  if (r.bruto > 0) {
    doc.setTextColor(...GRIS);
    doc.setFontSize(9);
    doc.text(`De cada $ 100 producidos quedan $ ${Math.round((r.neto / r.bruto) * 100)}.`, M, 83);
  }

  // ---- En qué se fue la plata (barras)
  let y = 94;
  doc.setTextColor(...NEGRO);
  doc.setFontSize(12);
  doc.text('En qué se fue la plata', M, y);
  y += 6;
  const { descuentos, acpm } = lineasResumen(mes);
  const lineas = [...descuentos, ...acpm].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const base = Math.max(r.bruto, 1);
  lineas.forEach(([texto, valor], i) => {
    const tono = TONOS[Math.min(i, TONOS.length - 1)];
    doc.setFontSize(9);
    doc.setTextColor(...NEGRO);
    doc.text(texto.length > 48 ? `${texto.slice(0, 46)}…` : texto, M, y + 4);
    doc.text(pesos(valor), M + ancho, y + 4, { align: 'right' });
    doc.setTextColor(...GRIS);
    doc.text(`${Math.round((valor / base) * 100)} %`, M + ancho - 34, y + 4, { align: 'right' });
    doc.setFillColor(...CLARO);
    doc.rect(M, y + 6, ancho, 1.6, 'F');
    doc.setFillColor(tono, tono, tono);
    doc.rect(M, y + 6, Math.max((valor / base) * ancho, 0.5), 1.6, 'F');
    y += 10;
  });

  // ---- El mes en números (y frente al anterior)
  y += 4;
  doc.setTextColor(...NEGRO);
  doc.setFontSize(12);
  doc.text('El mes en números', M, y);
  y += 4;
  const trabajados = mes.dias.filter((d) => Number(d.ingreso) > 0);
  const promedio = trabajados.length ? Math.round(r.bruto / trabajados.length) : 0;
  const mejor = trabajados.reduce((m, d) => (Number(d.ingreso) > Number(m?.ingreso ?? 0) ? d : m), null);
  const datos = [
    ['Días trabajados', String(r.diasTrabajados ?? trabajados.length)],
    ['Promedio por día', pesos(promedio)],
    ['Mejor día', mejor ? `${pesos(Number(mejor.ingreso))} (el ${Number(mejor.fecha.slice(8))})` : '—'],
  ];
  if (r.diasRelevo > 0) datos.push(['Días de relevo', String(r.diasRelevo)]);
  if (anterior?.resumen?.bruto > 0) {
    const nomAnt = nombreMes(anterior.anio, anterior.mes).replace(/ de \d+$/, '');
    const pb = porcentaje(r.bruto, anterior.resumen.bruto);
    datos.push([`Producido frente a ${nomAnt}`, `${pb >= 0 ? '+' : ''}${pb} %`]);
    if (anterior.resumen.neto > 0) {
      const pn = porcentaje(r.neto, anterior.resumen.neto);
      datos.push([`Lo que queda frente a ${nomAnt}`, `${pn >= 0 ? '+' : ''}${pn} %`]);
    }
  }
  const col = ancho / 2;
  datos.forEach(([texto, valor], i) => {
    const x = M + (i % 2) * col;
    const fila = y + Math.floor(i / 2) * 12;
    doc.setFontSize(8);
    doc.setTextColor(...GRIS);
    doc.text(texto, x, fila + 5);
    doc.setFontSize(12);
    doc.setTextColor(...NEGRO);
    doc.text(valor, x, fila + 11);
  });
  y += Math.ceil(datos.length / 2) * 12 + 8;

  // ---- Producido por día (barras)
  if (trabajados.length && y < 240) {
    doc.setFontSize(12);
    doc.setTextColor(...NEGRO);
    doc.text('Producido por día', M, y);
    const alto = Math.min(40, 255 - y);
    const top = y + 4;
    const diasMes = new Date(Date.UTC(mes.anio, mes.mes, 0)).getUTCDate();
    const maximo = Math.max(...trabajados.map((d) => Number(d.ingreso)), 1);
    const anchoBarra = ancho / diasMes;
    for (let d = 1; d <= diasMes; d++) {
      const reg = mes.dias.find((x) => Number(x.fecha.slice(8)) === d);
      const v = Number(reg?.ingreso ?? 0);
      const h = (v / maximo) * alto;
      doc.setFillColor(...(v > 0 ? NEGRO : CLARO));
      doc.rect(M + (d - 1) * anchoBarra + 0.4, top + alto - Math.max(h, 0.6), anchoBarra - 0.8, Math.max(h, 0.6), 'F');
      if (d === 1 || d % 5 === 0) {
        doc.setFontSize(7);
        doc.setTextColor(...GRIS);
        doc.text(String(d), M + (d - 0.5) * anchoBarra, top + alto + 4, { align: 'center' });
      }
    }
    // promedio
    const yp = top + alto - (promedio / maximo) * alto;
    doc.setDrawColor(...VERDE);
    doc.setLineDashPattern([1, 1], 0);
    doc.line(M, yp, M + ancho, yp);
    doc.setLineDashPattern([], 0);
    doc.setFontSize(7);
    doc.setTextColor(...VERDE);
    doc.text(`Promedio ${pesos(promedio)}`, M + ancho, yp - 1.2, { align: 'right' });
  }

  // ---- Pie
  doc.setFontSize(8);
  doc.setTextColor(...GRIS);
  doc.text(`Generado el ${fechaLargaHoy()} · El Producido · Colectivos del Café`, M, 270);
  if (mes.liquidacion) doc.text('Mes cerrado con la liquidación de la cooperativa.', M + ancho, 270, { align: 'right' });

  doc.save(`Informe ${mes.buseta.numeroInterno} ${nombre}.pdf`);
}
