import { useState } from 'react';
import { CampoSeleccion } from '../../compartido/ui/Campos.jsx';
import { SelectorFichas } from '../../compartido/ui/SelectorFichas.jsx';
import { deCada100, pesos } from '../../compartido/utilidades/formato.js';
import { useDatos } from '../../compartido/utilidades/useDatos.js';
import { DescargarExcel } from '../producido/index.js';
import { DesgloseCostos } from './DesgloseCostos.jsx';
import { GraficaMeses } from './GraficaMeses.jsx';
import { diasConRegistro, mesLargo, pesosCorto, porDia, porcentaje, promedio } from './utilidades.js';
import './rentabilidad.css';
import { Esqueleto } from '../../compartido/ui/Avisos.jsx';

// Cuánto deja cada buseta: utilidad del año mes a mes, en qué se va la plata y
// cómo se comparan las busetas. Todo sale del producido con la fórmula oficial.
export function PaginaRentabilidad() {
  const [anio, setAnio] = useState(null); // null = el año actual (lo decide el servidor)
  const [busetaId, setBusetaId] = useState(null); // null = toda la flota
  const { datos, error, cargando } = useDatos(anio ? `/rentabilidad?anio=${anio}` : '/rentabilidad');
  const vigente = datos && (anio === null || datos.anio === anio) ? datos : null;

  const elegida = vigente?.busetas.find((b) => b.id === busetaId) ?? null;
  const vista = elegida ?? vigente?.flota;
  const enCurso = vista?.meses.find((m) => m.enCurso);

  return (
    <>
      <div className="titulo-pagina">
        <div>
          <h1>Rentabilidad</h1>
          <p className="subtitulo">Cuánto deja cada buseta después de todos los descuentos.</p>
        </div>
        {vigente?.busetas.length > 0 && <DescargarExcel anio={vigente} />}
      </div>

      <div className="rentabilidad-filtros">
        {datos && (
          <CampoSeleccion
            etiqueta="Año"
            valor={anio ?? datos.anio}
            alCambiar={setAnio}
            opciones={datos.anios.map((a) => ({ valor: a, texto: String(a) }))}
          />
        )}
        {datos && (
          <SelectorFichas
            etiqueta="Buseta"
            valor={busetaId}
            alCambiar={setBusetaId}
            vacio="Toda la flota"
            opciones={datos.busetas.map((b) => ({
              valor: b.id,
              texto: b.numeroInterno,
              detalle: b.activo ? b.placa : 'desactivada',
            }))}
          />
        )}
      </div>

      {error && <p className="error">{error}</p>}
      {cargando && !vigente && <Esqueleto />}

      {vista && vista.meses.length === 0 && (
        <p className="vacio">
          {elegida ? `La ${elegida.numeroInterno} no tiene` : 'No hay'} producido registrado en {vigente.anio}.
        </p>
      )}

      {vista && vista.meses.length > 0 && (
        <>
          <Indicadores
            total={vista.total}
            listaMeses={vista.meses}
            elegida={elegida}
            anio={vigente.anio}
            alVerFlota={() => setBusetaId(null)}
          />

          {enCurso && (
            <p className="aviso rentabilidad-aviso">
              <strong>{mesLargo(enCurso.mes)} va en curso.</strong> El
              sueldo del conductor y los demás fijos ya se descuentan completos, así que la utilidad de este mes
              sube a medida que se registran los días.
            </p>
          )}

          <div className="rentabilidad-columnas">
            <section aria-labelledby="titulo-meses">
              <h2 id="titulo-meses">Utilidad mes a mes</h2>
              <GraficaMeses meses={vista.meses} ultimoMes={vigente.ultimoMes} />
              <TablaMeses meses={vista.meses} total={vista.total} />
            </section>

            <section aria-labelledby="titulo-desglose">
              <h2 id="titulo-desglose">En qué se va la plata</h2>
              <p className="rentabilidad-ayuda">Parte de lo producido en {vigente.anio}.</p>
              <DesgloseCostos total={vista.total} />
            </section>
          </div>
        </>
      )}

      {vigente && !elegida && vigente.flota.meses.length > 0 && (
        <section aria-labelledby="titulo-comparar" className="rentabilidad-comparar">
          <h2 id="titulo-comparar">Comparar busetas</h2>
          <TablaBusetas
            busetas={vigente.busetas}
            alElegir={(id) => {
              setBusetaId(id);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        </section>
      )}
    </>
  );
}

function Indicadores({ total, listaMeses, elegida, anio, alVerFlota }) {
  const meses = listaMeses.length;
  const dias = diasConRegistro(listaMeses);
  const margen = total.bruto > 0 ? Math.max(0, Math.min(100, (total.neto / total.bruto) * 100)) : 0;
  return (
    <section className="rent-indicadores" aria-label="Totales del año">
      <div className={`rent-principal${total.neto < 0 ? ' rent-perdida' : ''}`}>
        <div className="rent-principal-cabeza">
          <span>
            {elegida ? (
              <>
                <strong>
                  {elegida.numeroInterno} · {elegida.placa}
                </strong>{' '}
                · {elegida.conductor ?? 'Sin conductor'} · {elegida.tieneCupo ? 'con cupo' : 'paga arriendo'}
              </>
            ) : (
              `Toda la flota · ${anio}`
            )}
          </span>
          {elegida && (
            <button type="button" className="rent-ver-flota" onClick={alVerFlota}>
              Ver toda la flota
            </button>
          )}
        </div>
        <div className="rent-principal-cuerpo">
          <div>
            <p className="rent-principal-titulo">{total.neto < 0 ? 'Pérdida del año' : 'Utilidad del año'}</p>
            <p className="rent-principal-valor">{pesos(total.neto)}</p>
            <p className="rent-principal-nota">
              {meses} {meses === 1 ? 'mes con registro' : 'meses con registro'} · {pesos(promedio(total.neto, meses))} por mes
            </p>
          </div>
          <div className="rent-margen">
            <p>
              <strong>{porcentaje(total.neto, total.bruto)}</strong> de margen
            </p>
            <span className="rent-margen-barra" aria-hidden="true">
              <span style={{ width: `${margen}%` }} />
            </span>
            {total.bruto > 0 && <small>Quedan {deCada100(total.neto, total.bruto)} de cada $ 100 producidos</small>}
          </div>
        </div>
      </div>
      <Dato texto="Producido" valor={pesos(total.bruto)} nota={`${pesosCorto(promedio(total.bruto, meses) ?? 0)} por mes`} />
      <Dato texto="Costos y descuentos" valor={pesos(total.costos)} nota={porcentaje(total.costos, total.bruto) + ' de lo producido'} />
      <Dato
        texto="Por día trabajado"
        valor={pesos(porDia(listaMeses, 'neto'))}
        nota={`${dias} ${dias === 1 ? 'día' : 'días'} trabajados`}
      />
    </section>
  );
}

function Dato({ texto, valor, nota }) {
  return (
    <div className="rent-dato">
      <span>{texto}</span>
      <strong>{valor}</strong>
      {nota && <small>{nota}</small>}
    </div>
  );
}

function TablaMeses({ meses, total }) {
  const fila = (m, titulo) => (
    <>
      <td className="numero" data-etiqueta="Producido">
        {pesos(m.bruto)}
      </td>
      <td className="numero" data-etiqueta="Costos">
        {pesos(m.costos)}
      </td>
      <td className="numero" data-etiqueta={titulo}>
        <strong>{pesos(m.neto)}</strong>
      </td>
      <td className="numero" data-etiqueta="Margen">
        {porcentaje(m.neto, m.bruto)}
      </td>
      <td className="numero" data-etiqueta="Días">
        {m.deLiquidacion ? 'Liquidación' : m.diasTrabajados}
      </td>
    </>
  );

  return (
    <div className="tabla-contenedor">
      <table className="tabla rentabilidad-tabla">
        <thead>
          <tr>
            <th>Mes</th>
            <th className="numero">Producido</th>
            <th className="numero">Costos</th>
            <th className="numero">Utilidad</th>
            <th className="numero">Margen</th>
            <th className="numero">Días</th>
          </tr>
        </thead>
        <tbody>
          {meses.map((m) => (
            <tr key={m.mes}>
              <td className="rentabilidad-mes">
                {mesLargo(m.mes)}
                {m.enCurso && <span className="etiqueta">En curso</span>}
              </td>
              {fila(m, 'Utilidad')}
            </tr>
          ))}
          {meses.length > 1 && (
            <tr className="rentabilidad-total">
              <td>Total</td>
              {fila(total, 'Utilidad')}
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

// Ranking de las busetas por utilidad del año: la barra es la utilidad frente a
// la mejor. Tocar una la abre en detalle.
function TablaBusetas({ busetas, alElegir }) {
  const ordenadas = [...busetas].sort(
    (a, b) => (b.meses.length > 0) - (a.meses.length > 0) || b.total.neto - a.total.neto,
  );
  const mejor = Math.max(1, ...ordenadas.map((b) => b.total.neto));

  return (
    <ol className="rent-ranking">
      {ordenadas.map((b, i) => {
        const sinDatos = b.meses.length === 0;
        return (
          <li key={b.id} className={sinDatos ? 'rent-ranking-vacia' : undefined}>
            <button type="button" className="rent-ranking-fila" onClick={() => alElegir(b.id)}>
              <span className="rent-ranking-puesto">{sinDatos ? '—' : i + 1}</span>
              <span className="rent-ranking-buseta">
                <strong>{b.numeroInterno}</strong> {b.placa}
                <small>
                  {b.conductor ?? 'Sin conductor'}
                  {b.tieneCupo ? '' : ' · paga arriendo'}
                </small>
              </span>
              {sinDatos ? (
                <span className="rent-ranking-sin">Sin producido este año</span>
              ) : (
                <>
                  <span className="rent-ranking-utilidad">
                    <span className="rent-ranking-cifra">
                      <strong className={b.total.neto < 0 ? 'rent-negativo' : undefined}>{pesos(b.total.neto)}</strong>
                      <em>{porcentaje(b.total.neto, b.total.bruto)}</em>
                    </span>
                    <span className="rent-ranking-barra" aria-hidden="true">
                      <span style={{ width: `${Math.max(0, (b.total.neto / mejor) * 100)}%` }} />
                    </span>
                  </span>
                  <dl className="rent-ranking-datos">
                    <div>
                      <dt>Producido</dt>
                      <dd>{pesos(b.total.bruto)}</dd>
                    </div>
                    <div>
                      <dt>Promedio mes</dt>
                      <dd>{pesos(promedio(b.total.neto, b.meses.length))}</dd>
                    </div>
                    <div>
                      <dt>Por día</dt>
                      <dd>{pesos(porDia(b.meses, 'neto'))}</dd>
                    </div>
                    <div>
                      <dt>Meses</dt>
                      <dd>{b.meses.length}</dd>
                    </div>
                  </dl>
                </>
              )}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
