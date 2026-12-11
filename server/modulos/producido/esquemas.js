import { z } from 'zod';
import { hoyBogota } from '../../compartido/fecha.js';
import { fechaOpcional, pesos, textoOpcional } from '../../compartido/http/validacion.js';

// Vacío o ausente = 0 (en la planilla los días sin ACPM se dejan en blanco).
const pesosDia = z.preprocess((v) => (v === null || v === undefined || v === '' ? 0 : v), pesos);

export const mesConsulta = z.object({
  anio: z.coerce.number().int().min(2020).max(2100),
  mes: z.coerce.number().int().min(1).max(12),
});

export const diaEsquema = z.object({
  ingreso: pesosDia,
  peajes: pesosDia,
  salidas: pesosDia,
  acpm: pesosDia,
  // ACPM a crédito en la bomba La Guaca (lo paga el dueño, no el conductor).
  acpmCredito: pesosDia,
  mantenimiento: pesosDia,
  relevo: z.boolean().default(false),
  observacion: textoOpcional(300),
});

export const ajusteEsquema = z.object({
  anio: z.coerce.number().int().min(2020).max(2100),
  mes: z.coerce.number().int().min(1).max(12),
  tipo: z.enum(['bono', 'prestamo', 'mantenimiento'], { message: 'Tipo inválido' }),
  descripcion: textoOpcional(200),
  valor: pesos.refine((v) => v > 0, 'El valor debe ser mayor que cero'),
});

export const rutaEsquema = z.object({
  peajeTrayecto: pesos,
  salidaIda: pesos,
  salidaRegreso: pesos,
});

// Días de nómina del conductor en un mes (de 30): 30 = mes completo.
export const nominaEsquema = z.object({
  anio: z.coerce.number().int().min(2020).max(2100),
  mes: z.coerce.number().int().min(1).max(12),
  dias: z.coerce.number({ message: 'Escribe los días' }).int('Sin decimales').min(0, 'Entre 0 y 30').max(30, 'Entre 0 y 30'),
});

// Valores de un mes de una buseta (reemplazan los generales solo ahí). Cada clave
// con un número o null (= vuelve a valer el general). Porcentajes de 0 a 100.
export const valoresMesEsquema = z.object({
  anio: z.coerce.number().int().min(2020).max(2100),
  mes: z.coerce.number().int().min(1).max(12),
  valores: z.record(
    z.string(),
    z.preprocess((v) => (v === '' ? null : v), z.coerce.number({ message: 'Valor inválido' }).min(0, 'No puede ser negativo').nullable()),
  ),
});

// Gastos fijos que el admin puede cambiar (claves de parametro). Los porcentajes
// llegan de 0 a 100 y se guardan como fracción (20 → 0.2).
export const GASTOS_FIJOS = {
  salario_conductor: 'pesos',
  prestaciones_conductor: 'pesos',
  seguridad_social_conductor: 'pesos',
  valor_relevo: 'pesos',
  fondo_fijo_arriendo: 'pesos',
  seguro_contractual: 'pesos',
  mensualidad: 'pesos',
  porcentaje_empresa: 'porcentaje',
  porcentaje_reposicion: 'porcentaje',
};

// Un cambio de gasto fijo: el valor nuevo y el mes desde el que rige.
export const gastoFijoEsquema = z.object({
  valor: z.coerce.number({ message: 'Valor inválido' }).min(0, 'No puede ser negativo'),
  anio: z.coerce.number().int().min(2020).max(2100),
  mes: z.coerce.number().int().min(1).max(12),
});

// Liquidación mensual de la cooperativa: total bruto, descuentos (vacío = 0) y el
// neto a pagar del documento (se verifica que cuadre).
export const liquidacionEsquema = z.object({
  anio: z.coerce.number().int().min(2020).max(2100),
  mes: z.coerce.number().int().min(1).max(12),
  fecha: fechaOpcional,
  totalBruto: pesos,
  administracion: pesosDia,
  polizas: pesosDia,
  fondoReposicion: pesosDia,
  salidas: pesosDia,
  combustibles: pesosDia,
  peajes: pesosDia,
  prestamos: pesosDia,
  salarioConductor: pesosDia,
  prestacionesConductor: pesosDia,
  seguridadSocialConductor: pesosDia,
  salarioRelevo: pesosDia,
  prestacionesRelevo: pesosDia,
  seguridadSocialRelevo: pesosDia,
  vacacionesRelevo: pesosDia,
  // No es del documento de la cooperativa: la cuenta de cobro de La Guaca.
  combustibleLaGuaca: pesosDia,
  netoAPagar: z.coerce.number({ message: 'Valor inválido' }).int('Sin decimales'),
});

// Planilla de despacho (un tiquete): fecha, trayecto, valor y lo que se le entrega
// al conductor para el peaje y la salida. El consecutivo es opcional; se guardan
// solo sus dígitos para reconocer la misma planilla aunque se escriba distinto.
export const planillaEsquema = z.object({
  fecha: z.iso.date({ message: 'Fecha inválida' }).refine((f) => f <= hoyBogota(), 'No puede ser una fecha futura'),
  rutaId: z.preprocess((v) => (v === null || v === '' ? undefined : v), z.coerce.number().int().positive().optional()),
  sentido: z.enum(['ida', 'regreso']).default('ida'),
  consecutivo: textoOpcional(30).transform((v) => (v ? v.replace(/\D/g, '').replace(/^0+/, '') || null : null)),
  valor: pesos.min(1, 'Escribe el valor de la planilla'),
  peaje: pesosDia,
  salida: pesosDia,
});
