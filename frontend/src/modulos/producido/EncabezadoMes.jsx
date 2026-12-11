import { diasDelMes, hoyBogota, nombreMes, pesos } from '../../compartido/utilidades/formato.js';

const mayuscula = (t) => t.replace(/^./, (l) => l.toUpperCase());

// Días del mes que ya pasaron (o todos, si el mes terminó) y cuáles no tienen registro.
function avanceDelMes(mes) {
  const hoy = hoyBogota();
  const dias = diasDelMes(mes.anio, mes.mes).filter((d) => d.fecha <= hoy);
  const conRegistro = new Set(mes.dias.map((d) => d.fecha));
  return { hastaHoy: dias.length, total: diasDelMes(mes.anio, mes.mes).length, faltan: dias.filter((d) => !conRegistro.has(d.fecha)) };
}

// Encabezado del mes en Producido: buseta, conductor, estado y las cifras que más
// se miran (producido, promedio, días con registro y lo que queda), más los días
// sin registro para no dejar huecos. Abajo, cerrar el mes y avisarle al conductor.
export function EncabezadoMes({ mes, children }) {
  const r = mes.resumen;
  const laGuaca = mes.liquidacion?.combustibleLaGuaca ?? 0;
  const neto = mes.liquidacion ? mes.liquidacion.netoAPagar - laGuaca : r.neto;
  const { hastaHoy, total, faltan } = avanceDelMes(mes);
  const conRegistro = hastaHoy - faltan.length;
  const promedio = r.diasTrabajados > 0 ? Math.round(r.bruto / r.diasTrabajados) : 0;
  const estado = mes.liquidacion
    ? ['liquidacion', 'Cerrado con la cooperativa']
    : mes.cerrado
      ? ['cerrado', 'Mes cerrado']
      : ['abierto', 'Mes abierto'];

  return (
    <section className="prod-encabezado" aria-label="Resumen de la buseta en el mes">
      <div className="prod-encabezado-cabeza">
        <div>
          <p className="prod-encabezado-periodo">{mayuscula(nombreMes(mes.anio, mes.mes))}</p>
          <h2>
            {mes.buseta.numeroInterno} <span>{mes.buseta.placa}</span>
          </h2>
          <p className="prod-encabezado-conductor">
            {mes.buseta.conductor ? (
              <>
                Conductor: <strong>{mes.buseta.conductor.nombre}</strong>
              </>
            ) : (
              'Sin conductor asignado'
            )}
            {mes.buseta.tieneCupo === false && ' · paga arriendo'}
          </p>
        </div>
        <span className={`prod-estado prod-estado-${estado[0]}`}>{estado[1]}</span>
      </div>

      <dl className="prod-cifras">
        <div>
          <dt>Producido</dt>
          <dd>{pesos(r.bruto)}</dd>
        </div>
        <div>
          <dt>Promedio por día</dt>
          <dd>{promedio ? pesos(promedio) : '—'}</dd>
          <small>
            {r.diasTrabajados} {r.diasTrabajados === 1 ? 'día trabajado' : 'días trabajados'}
          </small>
        </div>
        {!mes.liquidacion && hastaHoy > 0 && (
          <div>
            <dt>Días con registro</dt>
            <dd>
              {conRegistro}
              <small> de {hastaHoy}</small>
            </dd>
            <span className="prod-avance" aria-hidden="true">
              <span style={{ width: `${(conRegistro / total) * 100}%` }} />
              <span className="prod-avance-hoy" style={{ left: `${(hastaHoy / total) * 100}%` }} />
            </span>
          </div>
        )}
        <div className={neto < 0 ? 'prod-cifra-neto prod-cifra-perdida' : 'prod-cifra-neto'}>
          <dt>{neto < 0 ? 'Pérdida' : mes.liquidacion ? 'Neto a pagar' : 'Le queda'}</dt>
          <dd>{pesos(neto)}</dd>
          {r.bruto > 0 && <small>Quedan {pesos(Math.round((neto / r.bruto) * 100))} de cada $ 100</small>}
        </div>
      </dl>

      {!mes.liquidacion && !mes.cerrado && faltan.length > 0 && (
        <p className="prod-faltan">
          <strong>{faltan.length === 1 ? 'Un día sin registro:' : `${faltan.length} días sin registro:`}</strong>{' '}
          {faltan
            .slice(0, 10)
            .map((d) => `${d.semana} ${d.dia}`)
            .join(', ')}
          {faltan.length > 10 && ` y ${faltan.length - 10} más`}
        </p>
      )}

      <div className="prod-encabezado-acciones">{children}</div>
    </section>
  );
}
