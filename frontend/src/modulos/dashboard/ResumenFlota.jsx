import { Link } from 'react-router';
import { nombreMes, pesos } from '../../compartido/utilidades/formato.js';
import { useDatos } from '../../compartido/utilidades/useDatos.js';

const mayuscula = (t) => t.replace(/^./, (l) => l.toUpperCase());
const corto = (anio, mes) => mayuscula(nombreMes(anio, mes).slice(0, 3));

// Arriba del panel del admin: cómo va el mes de la flota (producido, utilidad,
// busetas trabajando), los últimos meses en barras y las que más producen.
export function ResumenFlota() {
  const rentabilidad = useDatos('/rentabilidad').datos;
  const ranking = useDatos('/ranking').datos;
  if (!rentabilidad || !ranking) return <div className="rf rf-cargando" aria-hidden="true" />;

  const { anio, flota } = rentabilidad;
  const actual = flota.meses.find((m) => m.enCurso) ?? flota.meses.at(-1) ?? null;
  const ultimos = flota.meses.slice(-6);
  const maximo = Math.max(1, ...ultimos.map((m) => Math.abs(m.neto)), ...ultimos.map((m) => m.bruto));
  const trabajando = ranking.busetas.filter((b) => b.bruto > 0);
  const primeras = trabajando.slice(0, 3);

  return (
    <div className="rf">
      <section className="rf-mes" aria-label="Cómo va el mes">
        <span className="rf-rotulo">{actual ? `${mayuscula(nombreMes(anio, actual.mes))} va así` : 'Este mes'}</span>
        <strong className="rf-cifra">{pesos(actual?.bruto ?? 0)}</strong>
        <span className="rf-sub">Producido de la flota</span>
        <dl className="rf-datos">
          <div>
            <dt>Utilidad</dt>
            <dd className={actual?.neto < 0 ? 'rf-negativo' : undefined}>{pesos(actual?.neto ?? 0)}</dd>
          </div>
          <div>
            <dt>Busetas trabajando</dt>
            <dd>
              {trabajando.length} de {ranking.busetas.length}
            </dd>
          </div>
          <div>
            <dt>Utilidad del año</dt>
            <dd className={flota.total.neto < 0 ? 'rf-negativo' : undefined}>{pesos(flota.total.neto)}</dd>
          </div>
        </dl>
        {actual?.enCurso && <small className="rf-nota">El mes va en curso: el sueldo y los fijos ya se descuentan completos.</small>}
      </section>

      <section className="rf-meses" aria-label="Últimos meses">
        <div className="rf-meses-cabeza">
          <h2>Últimos meses</h2>
          <Link to="rentabilidad">Rentabilidad →</Link>
        </div>
        {ultimos.length === 0 ? (
          <p className="vacio">Todavía no hay meses con producido.</p>
        ) : (
          <ol className="rf-barras">
            {ultimos.map((m) => (
              <li key={m.mes} title={`${nombreMes(anio, m.mes)}: producido ${pesos(m.bruto)}, utilidad ${pesos(m.neto)}`}>
                <span className="rf-barras-par">
                  <span className="rf-barra-bruto" style={{ height: `${(m.bruto / maximo) * 100}%` }} />
                  <span
                    className={m.neto < 0 ? 'rf-barra-neto rf-barra-perdida' : 'rf-barra-neto'}
                    style={{ height: `${(Math.abs(m.neto) / maximo) * 100}%` }}
                  />
                </span>
                <small>{corto(anio, m.mes)}</small>
              </li>
            ))}
          </ol>
        )}
        <p className="rf-leyenda">
          <span className="rf-leyenda-bruto" /> Producido <span className="rf-leyenda-neto" /> Utilidad
        </p>
      </section>

      <section className="rf-top" aria-label="Las que más producen">
        <div className="rf-meses-cabeza">
          <h2>Las que más producen</h2>
          <Link to="ranking">Ranking →</Link>
        </div>
        {primeras.length === 0 ? (
          <p className="vacio">Sin producido este mes.</p>
        ) : (
          <ol className="rf-top-lista">
            {primeras.map((b) => (
              <li key={b.id}>
                <span className="rf-top-puesto">{b.puesto}</span>
                <span className="rf-top-buseta">
                  <strong>{b.numeroInterno}</strong> {b.placa}
                </span>
                <span className="rf-top-valor">{pesos(b.bruto)}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
