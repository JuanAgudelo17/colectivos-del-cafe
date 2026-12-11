import { PaginaProducido } from './PaginaProducido.jsx';

// Lo que otros módulos pueden usar de este (ver docs/MODULOS.md).
export { DescargarExcel } from './DescargarExcel.jsx';
export { DescargarInforme } from './DescargarInforme.jsx';
export { DescargarPdf } from './DescargarPdf.jsx';
export { LiquidacionCooperativa } from './LiquidacionCooperativa.jsx';
export { ResumenMes } from './ResumenMes.jsx';
export { lineasResumen } from './textos.js';

export default { id: 'producido', titulo: 'Producido', icono: 'dinero', ruta: 'producido', Pagina: PaginaProducido };
