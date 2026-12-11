import { z } from 'zod';
import { id, opcionalConFormato, texto } from '../../compartido/http/validacion.js';

const camposConductor = {
  usuario: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9._-]{3,30}$/, 'De 3 a 30 caracteres: letras, números, punto o guion, sin espacios'),
  nombre: texto(120),
  cedula: opcionalConFormato(/^\d{5,12}$/, 'Cédula inválida: solo números', (v) => v.replace(/[.\s]/g, '')),
  telefono: opcionalConFormato(/^\+?\d{7,15}$/, 'Teléfono inválido', (v) => v.replace(/[\s()-]/g, '')),
  busetaId: id.nullish().transform((v) => v ?? null),
  // Conductor (maneja una buseta) o propietario (dueño de una o varias; se le
  // asignan en Busetas). El propietario no tiene buseta asignada como conductor.
  rol: z.enum(['conductor', 'propietario'], { message: 'Tipo de usuario inválido' }).default('conductor'),
  // Conductor que además es dueño de busetas (se le asignan en Busetas).
  tambienPropietario: z.boolean().default(false),
};

// El propietario no maneja (sin buseta asignada) y siempre puede ser dueño.
const sinBusetaSiEsPropietario = (u) =>
  u.rol === 'propietario' ? { ...u, busetaId: null, tambienPropietario: false } : u;
export const conductorCrear = z.object(camposConductor).transform(sinBusetaSiEsPropietario);
export const conductorEditar = z.object({ ...camposConductor, activo: z.boolean() }).transform(sinBusetaSiEsPropietario);
