import { useState } from 'react';
import { SelectorMes } from '../../compartido/ui/SelectorMes.jsx';
import { nombreMes, pesos } from '../../compartido/utilidades/formato.js';
import { useDatos } from '../../compartido/utilidades/useDatos.js';
import { useMesVigente } from '../../compartido/utilidades/useMesVigente.js';
import './ranking.css';

// Las busetas ordenadas por lo producido en el mes (sin descontar nada): el podio
// con las tres primeras, dónde va la buseta propia y cuánto le falta para subir,
// y el resto en lista con su barra y el promedio por día.
// Por defecto el mes actual o, los primeros 15 días sin producido, el anterior.
const rutaRanking = ({ anio, mes }) => `/ranking?anio=${anio}&mes=${mes}`;
const hayProducido = (datos) => datos.busetas.some((b) => b.bruto > 0);
const porDia = (b) => (b.diasTrabajados > 0 ? Math.round(b.bruto / b.diasTrabajados) : null);
const textoDias = (b) =>
  b.liquidacion ? 'Según la liquidación' : `${b.diasTrabajados} ${b.diasTrabajados === 1 ? 'día' : 'días'}`;

export function PaginaRanking() {
  const [elegido, setPeriodo] = useState(null);
  const porDefecto = useMesVigente(rutaRanking, hayProducido, { activo: !elegido });
  const delElegido = useDatos(elegido ? rutaRanking(elegido) : null);
  const periodo = elegido ?? porDefecto.periodo;
  const { datos, error, cargando } = elegido ? delElegido : porDefecto;
  const vigente = datos && datos.anio === periodo.anio && datos.mes === periodo.mes ? datos : null;
  const busetas = vigente?.busetas ?? [];
  const conProducido = busetas.filter((b) => b.bruto > 0);
  const nadie = vigente && conProducido.length === 0;
  const maximo = Math.max(1, ...busetas.map((b) => b.bruto));

  // Podio solo si hay tres con producido; si no, todo va en la lista.
  const podio = conProducido.length >= 3 ? conProducido.slice(0, 3) : [];
  const resto = busetas.filter((b) => !podio.includes(b));
  const total = conProducido.reduce((t, b) => t + b.bruto, 0);
  const propias = busetas.filter((b) => b.propia);

  return (
    <>
      <div className="titulo-pagina">
        <div>
          <h1>Ranking</h1>
          <p className="subtitulo">Las busetas ordenadas por lo que produjeron en el mes.</p>
        </div>
        <div className="ranking-filtros">
          <SelectorMes valor={periodo} alCambiar={setPeriodo} />
        </div>
      </div>

      {error && <p className="error">{error}</p>}
      {cargando && !vigente && <p className="vacio">Cargando…</p>}
      {nadie && <p className="vacio">Todavía no hay producido registrado en {nombreMes(periodo.anio, periodo.mes)}.</p>}

      {vigente && !nadie && (
        <>
          {propias.map((b) => (
            <TuPuesto key={b.id} buseta={b} busetas={conProducido} />
          ))}

          <dl className="ranking-flota">
            <div>
              <dt>Producido de la flota</dt>
              <dd>{pesos(total)}</dd>
            </div>
            <div>
              <dt>Promedio por buseta</dt>
              <dd>{pesos(Math.round(total / conProducido.length))}</dd>
            </div>
            <div>
              <dt>Busetas con producido</dt>
              <dd>
                {conProducido.length} de {busetas.length}
              </dd>
            </div>
          </dl>

          {podio.length > 0 && (
            <ol className="ranking-podio" aria-label="Las tres primeras">
              {podio.map((b) => (
                <li key={b.id} className={`ranking-escalon ranking-escalon-${b.puesto}${b.propia ? ' ranking-escalon-propia' : ''}`}>
                  <span className="ranking-medalla" aria-label={`Puesto ${b.puesto}`}>
                    {b.puesto}
                  </span>
                  <span className="ranking-escalon-buseta">
                    <strong>{b.numeroInterno}</strong> {b.placa}
                  </span>
                  {b.propia && <span className="ranking-tuya">Tu buseta</span>}
                  <strong className="ranking-escalon-cifra">{pesos(b.bruto)}</strong>
                  <span className="ranking-escalon-detalle">
                    {textoDias(b)}
                    {porDia(b) !== null && ` · ${pesos(porDia(b))} por día`}
                  </span>
                </li>
              ))}
            </ol>
          )}

          {resto.length > 0 && (
            <ol className="ranking-lista" aria-label={`Ranking de ${nombreMes(vigente.anio, vigente.mes)}`}>
              {resto.map((b) => (
                <li key={b.id} className={b.propia ? 'ranking-fila ranking-propia' : 'ranking-fila'}>
                  <span className="ranking-puesto">{b.puesto ?? '—'}</span>
                  <span className="ranking-buseta">
                    <strong>{b.numeroInterno}</strong> {b.placa}
                    {b.propia && <span className="ranking-tuya">Tu buseta</span>}
                  </span>
                  <span className="ranking-datos">
                    <strong>{pesos(b.bruto)}</strong>
                    <small>
                      {textoDias(b)}
                      {porDia(b) !== null && ` · ${pesos(porDia(b))}/día`}
                    </small>
                  </span>
                  <span className="ranking-pista" aria-hidden="true">
                    <span style={{ width: `${(b.bruto / maximo) * 100}%` }} />
                  </span>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </>
  );
}

// Dónde va la buseta propia y cuánto le falta para pasar a la de adelante (o
// cuánto le saca a la de atrás, si va de primera).
function TuPuesto({ buseta, busetas }) {
  const i = busetas.findIndex((b) => b.id === buseta.id);
  const adelante = i > 0 ? busetas[i - 1] : null;
  const atras = i >= 0 && i < busetas.length - 1 ? busetas[i + 1] : null;
  let mensaje;
  if (i < 0) mensaje = 'Todavía no tiene producido este mes.';
  else if (!adelante) mensaje = atras ? `Va de primera: le saca ${pesos(buseta.bruto - atras.bruto)} a la ${atras.numeroInterno}.` : 'Va de primera.';
  else if (adelante.bruto === buseta.bruto) mensaje = `Va empatada con la ${adelante.numeroInterno}.`;
  else mensaje = `Le faltan ${pesos(adelante.bruto - buseta.bruto)} para pasar a la ${adelante.numeroInterno} (${adelante.puesto}.º).`;

  return (
    <section className="ranking-tu-puesto" aria-label={`Tu buseta ${buseta.numeroInterno}`}>
      <div className="ranking-tu-puesto-lugar">
        <span className="ranking-rotulo">Tu buseta · {buseta.numeroInterno}</span>
        <strong>{buseta.puesto ? `${buseta.puesto}.º` : '—'}</strong>
        <span>de {busetas.length}</span>
      </div>
      <div className="ranking-tu-puesto-datos">
        <span>
          <small>Producido</small>
          <strong>{pesos(buseta.bruto)}</strong>
        </span>
        {porDia(buseta) !== null && (
          <span>
            <small>Por día trabajado</small>
            <strong>{pesos(porDia(buseta))}</strong>
          </span>
        )}
        <p>{mensaje}</p>
      </div>
    </section>
  );
}
