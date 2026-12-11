import { pesos } from '../../compartido/utilidades/formato.js';
import { CONCEPTOS, porcentaje } from './utilidades.js';
import './rentabilidad.css';

// Tonos de gris de mayor a menor (el concepto más grande, el más oscuro).
const TONOS = ['#1a1a1a', '#3d3d3d', '#5e5e5e', '#7a7a7a', '#959595', '#afafaf', '#c4c4c4', '#d6d6d6'];
const tono = (i) => TONOS[Math.min(i, TONOS.length - 1)];

// De cada peso producido, cuánto se fue en cada concepto y cuánto quedó: arriba
// una barra con todo lo producido repartido y abajo cada concepto con su barra
// (el 100 % es todo lo producido).
export function DesgloseCostos({ total }) {
  const filas = CONCEPTOS.map(([clave, nombre]) => ({ clave, nombre, valor: total[clave] }))
    .filter((f) => f.valor > 0)
    .sort((a, b) => b.valor - a.valor);
  const parte = (valor) => (total.bruto > 0 ? Math.min(100, (Math.max(0, valor) / total.bruto) * 100) : 0);
  const ancho = (valor) => `${parte(valor)}%`;

  return (
    <div className="desglose-todo">
      {total.bruto > 0 && (
        <div className="desglose-reparto" role="img" aria-label="Reparto de lo producido">
          {filas.map((f, i) => (
            <span key={f.clave} style={{ width: ancho(f.valor), background: tono(i) }} title={`${f.nombre}: ${porcentaje(f.valor, total.bruto)}`} />
          ))}
          {total.neto > 0 && (
            <span className="desglose-reparto-utilidad" style={{ width: ancho(total.neto) }} title={`Utilidad: ${porcentaje(total.neto, total.bruto)}`} />
          )}
        </div>
      )}
      <ul className="desglose">
        {filas.map((f, i) => (
          <li key={f.clave}>
            <span className="desglose-nombre">
              <i className="desglose-punto" style={{ background: tono(i) }} aria-hidden="true" />
              {f.nombre}
            </span>
            <span className="desglose-valor">
              {pesos(f.valor)} <small>{porcentaje(f.valor, total.bruto)}</small>
            </span>
            <span className="desglose-pista" aria-hidden="true">
              <span style={{ width: ancho(f.valor), background: tono(i) }} />
            </span>
          </li>
        ))}
        <li className={total.neto < 0 ? 'desglose-utilidad desglose-perdida' : 'desglose-utilidad'}>
          <span className="desglose-nombre">
            <i className="desglose-punto" aria-hidden="true" />
            {total.neto < 0 ? 'Pérdida' : 'Lo que queda (utilidad)'}
          </span>
          <span className="desglose-valor">
            {pesos(total.neto)} <small>{porcentaje(total.neto, total.bruto)}</small>
          </span>
          <span className="desglose-pista" aria-hidden="true">
            <span style={{ width: ancho(total.neto) }} />
          </span>
        </li>
      </ul>
    </div>
  );
}
