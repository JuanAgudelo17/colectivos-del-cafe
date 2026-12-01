// Exportar a Excel (.xlsx), en el navegador. La librería se carga solo al tocar
// "Descargar Excel" (import dinámico desde DescargarExcel.jsx).
import writeExcelFile from 'write-excel-file/browser';
import { nombreMes } from '../../compartido/utilidades/formato.js';
import { lineasResumen } from './textos.js';

const FORMATO_PESOS = '"$" #,##0';
const negrita = (value) => ({ value, fontWeight: 'bold' });
const plata = (value, extra = {}) => ({ value: Number(value ?? 0), type: Number, format: FORMATO_PESOS, ...extra });
const dia = (iso) => ({ value: new Date(`${iso}T00:00:00Z`), type: Date, format: 'dd/mm/yyyy' });
const semana = new Intl.DateTimeFormat('es-CO', { weekday: 'long', timeZone: 'UTC' });
const mayuscula = (t) => t.replace(/^./, (l) => l.toUpperCase());

// El mes de una buseta: una hoja con los días (y el total) y otra con el resumen
// (los mismos descuentos del PDF y de la pantalla).
export async function exportarMesExcel(mes) {
  const { buseta, anio, dias, resumen: r } = mes;
  const nombre = mayuscula(nombreMes(anio, mes.mes));
  const suma = (campo) => dias.reduce((t, d) => t + Number(d[campo] ?? 0), 0);

  const hojaDias = [
    ['Fecha', 'Día', 'Producido', 'Peajes', 'Salidas', 'ACPM conductor', 'ACPM La Guaca', 'Mantenimiento', 'Relevo', 'Nota'].map(
      negrita,
    ),
    ...dias.map((d) => [
      dia(d.fecha),
      mayuscula(semana.format(new Date(`${d.fecha}T12:00:00Z`))),
      plata(d.ingreso),
      plata(d.peajes),
      plata(d.salidas),
      plata(d.acpm),
      plata(d.acpmCredito),
      plata(d.mantenimiento),
      d.relevo ? 'Sí' : '',
      d.observacion ?? '',
    ]),
    [
      negrita('Total'),
      negrita(`${dias.length} ${dias.length === 1 ? 'día' : 'días'}`),
      ...['ingreso', 'peajes', 'salidas', 'acpm', 'acpmCredito', 'mantenimiento'].map((c) =>
        plata(suma(c), { fontWeight: 'bold' }),
      ),
      negrita(String(dias.filter((d) => d.relevo).length || '')),
      null,
    ],
  ];

  const { descuentos, acpm } = lineasResumen(mes);
  const hojaResumen = [
    [negrita(`Buseta ${buseta.numeroInterno} · ${buseta.placa}`), negrita(nombre)],
    [],
    [negrita('Producido del mes'), plata(r.bruto, { fontWeight: 'bold' })],
    ...descuentos.map(([texto, valor]) => [texto, plata(-valor)]),
    [negrita('Total bruto'), plata(r.netoAntesAcpm, { fontWeight: 'bold' })],
    ...acpm.map(([texto, valor]) => [texto, plata(-valor)]),
    [negrita('Total neto'), plata(r.neto, { fontWeight: 'bold' })],
    [],
    [mes.cerrado ? 'Mes cerrado' : 'Mes abierto: puede cambiar'],
  ];

  await writeExcelFile([
    {
      data: hojaDias,
      sheet: 'Días',
      columns: [{ width: 12 }, { width: 12 }, ...Array(6).fill({ width: 15 }), { width: 8 }, { width: 30 }],
      stickyRowsCount: 1,
    },
    { data: hojaResumen, sheet: 'Resumen', columns: [{ width: 46 }, { width: 18 }] },
  ]).toFile(`Producido ${buseta.numeroInterno} ${nombre}.xlsx`);
}

// El año de toda la flota (Rentabilidad del admin): producido y utilidad de cada
// buseta mes a mes, con el total de la flota.
export async function exportarAnioExcel({ anio, busetas, flota }) {
  const meses = Array.from({ length: 12 }, (_, i) => i + 1);
  const corto = (m) => mayuscula(nombreMes(anio, m).split(' ')[0].slice(0, 3));
  const hoja = (campo) => [
    [negrita('Buseta'), ...meses.map((m) => negrita(corto(m))), negrita('Total')],
    ...busetas.map((b) => [
      `${b.numeroInterno} · ${b.placa}`,
      ...meses.map((m) => {
        const del = b.meses.find((x) => x.mes === m);
        return del ? plata(del[campo]) : null;
      }),
      plata(b.total[campo], { fontWeight: 'bold' }),
    ]),
    [
      negrita('Flota'),
      ...meses.map((m) => {
        const del = flota.meses.find((x) => x.mes === m);
        return del ? plata(del[campo], { fontWeight: 'bold' }) : null;
      }),
      plata(flota.total[campo], { fontWeight: 'bold' }),
    ],
  ];
  const columnas = [{ width: 18 }, ...Array(13).fill({ width: 14 })];
  await writeExcelFile([
    { data: hoja('neto'), sheet: 'Utilidad', columns: columnas, stickyRowsCount: 1, stickyColumnsCount: 1 },
    { data: hoja('bruto'), sheet: 'Producido', columns: columnas, stickyRowsCount: 1, stickyColumnsCount: 1 },
  ]).toFile(`Rentabilidad ${anio}.xlsx`);
}
