import { Icono, IconoEstado } from '../../compartido/ui/Iconos.jsx';
import { fecha, nombreMes, pesos } from '../../compartido/utilidades/formato.js';
import { useDatos } from '../../compartido/utilidades/useDatos.js';
import { MesesMensualidad } from './MesesMensualidad.jsx';
import './mensualidades.css';

const ESTADO = {
  pagada: { texto: 'Pagada', icono: 'bien' },
  pendiente: { texto: 'Por pagar', icono: 'pronto' },
  vencida: { texto: 'Vencida', icono: 'vencido' },
  libre: { texto: 'No se cobra', icono: 'sin_fecha' },
};
const mesCorto = (anio, mes) => nombreMes(anio, mes).replace(/ de \d+$/, '').replace(/^./, (l) => l.toUpperCase());

// Tarjeta pequeña de la mensualidad: este mes (valor, cuándo vence o si ya se
// pagó), los últimos meses en fichas y lo que se debe. Solo la ve quien la paga
// (el admin elige si el conductor o el propietario).
export function TarjetaMensualidad() {
  const { datos } = useDatos('/mensualidades/mia');
  const m = datos?.mensualidad;
  if (!m?.actual) return null;
  const { actual } = m;
  const estado = ESTADO[actual.estado];

  return (
    <section className={`mb-mensualidad mb-mensualidad-${actual.estado}`} aria-label="Mensualidad">
      <span className="mb-mensualidad-icono" aria-hidden="true">
        <Icono nombre="calendario" tamano={18} />
      </span>
      <div className="mb-mensualidad-texto">
        <span className="mb-mensualidad-titulo">
          <strong>Mensualidad</strong>
          <span className="mb-mensualidad-estado">
            <IconoEstado estado={estado.icono} tamano={12} /> {estado.texto}
          </span>
        </span>
        <span className="mb-mensualidad-detalle">
          {mesCorto(actual.anio, actual.mes)} · <strong>{pesos(actual.valor)}</strong> ·{' '}
          {actual.estado === 'libre'
            ? 'este mes no se cobra'
            : actual.pago
            ? `pagada el ${fecha(actual.pago.fecha)}`
            : actual.estado === 'vencida'
              ? `venció el ${fecha(actual.vence)}`
              : `vence el ${fecha(actual.vence)}`}
        </span>
        {m.mesesVencidos > 0 && (
          <span className="mb-mensualidad-deuda">
            Debes {m.mesesVencidos === 1 ? '1 mes' : `${m.mesesVencidos} meses`}: {pesos(m.deuda)}
          </span>
        )}
      </div>
      <MesesMensualidad meses={m.meses} />
    </section>
  );
}
