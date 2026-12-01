import { useNavigate } from 'react-router';
import { nombreMes, pesos } from '../../compartido/utilidades/formato.js';
import { useDatos } from '../../compartido/utilidades/useDatos.js';

// Propietario: todas sus busetas de un vistazo (producido y utilidad del mes y
// del año) y la suma. Tocar una la deja elegida para ver su detalle abajo.
export function MisBusetas({ elegida }) {
  const { datos, error } = useDatos('/rentabilidad/mis-busetas');
  const navegar = useNavigate();
  if (error) return <p className="error">{error}</p>;
  if (!datos) return null;
  const { mesActual, busetas, total } = datos;
  const mes = nombreMes(mesActual.anio, mesActual.mes).split(' ')[0];

  return (
    <section className="mis-busetas" aria-labelledby="titulo-mis-busetas">
      <div className="mis-busetas-cabeza">
        <h2 id="titulo-mis-busetas">{busetas.length === 1 ? 'Tu buseta' : `Tus ${busetas.length} busetas`}</h2>
        <p className="detalle">Utilidad = lo que queda después de todos los gastos.</p>
      </div>
      <div className="mis-busetas-tabla" role="table" aria-label="Producido y utilidad por buseta">
        <div className="mis-busetas-fila mis-busetas-titulos" role="row">
          <span role="columnheader">Buseta</span>
          <span role="columnheader">Producido de {mes}</span>
          <span role="columnheader">Utilidad de {mes}</span>
          <span role="columnheader">Utilidad del año</span>
        </div>
        {busetas.map((b) => (
          <button
            key={b.id}
            type="button"
            role="row"
            className={b.id === elegida ? 'mis-busetas-fila elegida' : 'mis-busetas-fila'}
            onClick={() => navegar(`?buseta=${b.id}`)}
            aria-current={b.id === elegida ? 'true' : undefined}
          >
            <span role="cell" className="mis-busetas-nombre">
              <strong>{b.numeroInterno}</strong> {b.placa}
            </span>
            <span role="cell" data-titulo={`Producido de ${mes}`}>
              {pesos(b.mes.bruto)}
            </span>
            <span role="cell" data-titulo={`Utilidad de ${mes}`} className={b.mes.neto < 0 ? 'negativo' : undefined}>
              {pesos(b.mes.neto)}
            </span>
            <span role="cell" data-titulo="Utilidad del año" className={b.anio.neto < 0 ? 'negativo' : undefined}>
              {pesos(b.anio.neto)}
            </span>
          </button>
        ))}
        {busetas.length > 1 && (
          <div className="mis-busetas-fila mis-busetas-total" role="row">
            <span role="cell">Todas</span>
            <span role="cell" data-titulo={`Producido de ${mes}`}>
              {pesos(total.mes.bruto)}
            </span>
            <span role="cell" data-titulo={`Utilidad de ${mes}`}>
              {pesos(total.mes.neto)}
            </span>
            <span role="cell" data-titulo="Utilidad del año">
              {pesos(total.anio.neto)}
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
