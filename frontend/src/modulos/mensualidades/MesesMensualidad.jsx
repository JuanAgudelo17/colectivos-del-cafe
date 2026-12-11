import { fecha, nombreMes, pesos } from '../../compartido/utilidades/formato.js';

const TEXTO = { pagada: 'pagada', pendiente: 'por pagar', vencida: 'vencida', libre: 'no se cobra' };
const inicial = (anio, mes) => nombreMes(anio, mes).slice(0, 3).replace(/^./, (l) => l.toUpperCase());

// Los meses de la mensualidad en fichas pequeñas: negra = pagada, borde rojo =
// vencida, punteada = por pagar, gris tachada = no se cobra. `alTocar` (admin): registrar o quitar un pago.
export function MesesMensualidad({ meses, alTocar }) {
  return (
    <ol className="mb-meses" aria-label="Meses de la mensualidad">
      {meses.map((m) => {
        const titulo =
          m.estado === 'libre'
            ? `${nombreMes(m.anio, m.mes)}: no se cobra`
            : `${nombreMes(m.anio, m.mes)}: ${pesos(m.valor)}, ${TEXTO[m.estado]}${m.pago ? ` el ${fecha(m.pago.fecha)}` : ''}`;
        const contenido = (
          <>
            <span aria-hidden="true">{inicial(m.anio, m.mes)}</span>
            <span className="visualmente-oculto">{titulo}</span>
          </>
        );
        return (
          <li key={`${m.anio}-${m.mes}`} className={`mb-mes mb-mes-${m.estado}`} title={titulo}>
            {alTocar ? (
              <button type="button" onClick={() => alTocar(m)} aria-label={titulo}>
                <span aria-hidden="true">{inicial(m.anio, m.mes)}</span>
              </button>
            ) : (
              contenido
            )}
          </li>
        );
      })}
    </ol>
  );
}
