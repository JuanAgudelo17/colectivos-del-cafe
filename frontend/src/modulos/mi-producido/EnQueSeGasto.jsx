import { pesos } from '../../compartido/utilidades/formato.js';
import { lineasResumen } from '../producido/index.js';

// Tonos de gris para cada gasto (el color solo va en "te queda").
const TONOS = ['#111111', '#333333', '#505050', '#6b6b6b', '#868686', '#a0a0a0', '#b9b9b9', '#cfcfcf', '#dedede'];

const deCada100 = (valor, bruto) => (bruto > 0 ? Math.round((valor / bruto) * 100) : 0);

// "En qué se gastó" para el conductor y el propietario: cómo se reparte cada
// $ 100 producidos (una barra), cada gasto con su barrita y su parte, y lo que
// queda. Las mismas líneas del resumen del admin y del PDF (lineasResumen).
export function EnQueSeGasto({ mes }) {
  const r = mes.resumen;
  const { descuentos, acpm } = lineasResumen(mes);
  const gastos = [...descuentos, ...acpm]
    .filter(([, valor]) => valor > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([texto, valor], i) => ({ texto, valor, tono: TONOS[Math.min(i, TONOS.length - 1)] }));
  const totalGastos = gastos.reduce((t, g) => t + g.valor, 0);
  const queda = r.neto;
  // La barra se reparte sobre lo producido (o sobre los gastos, si hubo pérdida).
  const base = Math.max(r.bruto, totalGastos, 1);

  return (
    <div className="eqsg">
      <div className="eqsg-barra" role="img" aria-label="Cómo se reparte lo producido">
        {gastos.map((g) => (
          <span key={g.texto} style={{ width: `${(g.valor / base) * 100}%`, background: g.tono }} title={`${g.texto}: ${pesos(g.valor)}`} />
        ))}
        {queda > 0 && <span className="eqsg-barra-queda" style={{ width: `${(queda / base) * 100}%` }} title={`Te queda: ${pesos(queda)}`} />}
      </div>
      <p className="eqsg-leyenda-barra">
        {queda > 0 ? (
          <>
            De cada $ 100 producidos te quedan <strong>$ {deCada100(queda, r.bruto)}</strong>
          </>
        ) : (
          <>Los gastos pasaron lo producido este mes</>
        )}
      </p>

      <ol className="eqsg-lista">
        {gastos.map((g) => (
          <li key={g.texto}>
            <span className="eqsg-punto" style={{ background: g.tono }} aria-hidden="true" />
            <span className="eqsg-nombre">{g.texto}</span>
            <span className="eqsg-valor">{pesos(g.valor)}</span>
            <span className="eqsg-parte" title="De cada $ 100 producidos">
              {deCada100(g.valor, r.bruto)}
            </span>
            <span className="eqsg-pista" aria-hidden="true">
              <span style={{ width: `${(g.valor / base) * 100}%`, background: g.tono }} />
            </span>
          </li>
        ))}
      </ol>

      <dl className="eqsg-totales">
        <div>
          <dt>Producido</dt>
          <dd>{pesos(r.bruto)}</dd>
        </div>
        <div>
          <dt>Gastos</dt>
          <dd>{pesos(-totalGastos)}</dd>
        </div>
        <div className={queda < 0 ? 'eqsg-queda eqsg-perdida' : 'eqsg-queda'}>
          <dt>{queda < 0 ? 'Pérdida' : 'Te queda'}</dt>
          <dd>{pesos(queda)}</dd>
        </div>
      </dl>

      {r.acpmCredito > 0 && (
        <p className="eqsg-guaca">
          Por pagar a La Guaca (ACPM a crédito): <strong>{pesos(r.acpmCredito)}</strong>
        </p>
      )}
    </div>
  );
}
