import { useState } from 'react';
import { api } from '../../compartido/api.js';
import { CampoPesos, CampoTexto, Interruptor } from '../../compartido/ui/Campos.jsx';
import { Dialogo } from '../../compartido/ui/Dialogo.jsx';
import { IconoEstado } from '../../compartido/ui/Iconos.jsx';
import { hoyBogota, nombreMes, pesos } from '../../compartido/utilidades/formato.js';
import { useDatos } from '../../compartido/utilidades/useDatos.js';
import { useEnvio } from '../../compartido/utilidades/useEnvio.js';
import { DialogoMes, MesesQueSeCobran } from './DialogoMes.jsx';
import { MesesMensualidad } from './MesesMensualidad.jsx';
import './mensualidades.css';
import { Esqueleto } from '../../compartido/ui/Avisos.jsx';
import { avisar } from '../../compartido/ui/avisos.js';

const ESTADO = {
  pagada: { texto: 'Al día', icono: 'bien' },
  pendiente: { texto: 'Por pagar', icono: 'pronto' },
  vencida: { texto: 'Debe', icono: 'vencido' },
};
const aMes = (iso) => (iso ? iso.slice(0, 7) : '');
const nombreDe = (iso) => nombreMes(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)));

// Admin: la mensualidad de cada buseta. Quién la paga (y la ve en Mi buseta),
// cuánto, desde cuándo, los meses pagados y lo que se debe. Tocar un mes registra
// su pago (o lo quita si ya estaba pagado).
export function PaginaMensualidades() {
  const { datos, error, cargando, recargar } = useDatos('/mensualidades');
  const [configurando, setConfigurando] = useState(null);
  const pagos = useEnvio();

  const [mesAbierto, setMesAbierto] = useState(null); // { buseta, mes }

  const [vista, setVista] = useState('todas');
  const visto = (b) => (b.estado.mesesVencidos > 0 ? 'vencida' : b.estado.actual.estado);
  // Lo que se debe primero (la deuda más grande arriba), luego por pagar y al día.
  const ORDEN = { vencida: 0, pendiente: 1, libre: 2, pagada: 3 };
  const conMensualidad = (datos?.busetas.filter((b) => b.estado) ?? []).sort(
    (a, b) => ORDEN[visto(a)] - ORDEN[visto(b)] || b.estado.deuda - a.estado.deuda,
  );
  const sinConfigurar = datos?.busetas.filter((b) => !b.estado) ?? [];
  const deuda = conMensualidad.reduce((t, b) => t + b.estado.deuda, 0);
  const deben = conMensualidad.filter((b) => b.estado.mesesVencidos > 0);
  const alDia = conMensualidad.length - deben.length;
  const lista =
    vista === 'deben'
      ? deben
      : vista === 'aldia'
        ? conMensualidad.filter((b) => !b.estado.mesesVencidos)
        : conMensualidad;

  return (
    <>
      <div className="titulo-pagina">
        <div>
          <h1>Mensualidades</h1>
          <p className="subtitulo">
            Quién debe, cuánto y desde cuándo. Toca un mes o “Registrar pago” para pagar uno o varios meses, o marcar
            que no se cobra. El valor general se cambia en Producido → Gastos fijos.
          </p>
        </div>
      </div>

      {(error || pagos.error) && <p className="error">{error ?? pagos.error}</p>}
      {cargando && !datos && <Esqueleto />}

      {datos && (
        <dl className="mz-resumen">
          <div className={deuda > 0 ? 'mz-resumen-deuda' : undefined}>
            <dt>Por cobrar</dt>
            <dd>{pesos(deuda)}</dd>
          </div>
          <div>
            <dt>Al día</dt>
            <dd>
              {alDia}
              <small> de {conMensualidad.length}</small>
            </dd>
          </div>
          <div>
            <dt>Valor general</dt>
            <dd>{pesos(datos.general)}</dd>
          </div>
        </dl>
      )}

      {conMensualidad.length > 0 && (
        <div className="mz-pestanas" role="tablist" aria-label="Filtrar mensualidades">
          {[
            ['todas', 'Todas', conMensualidad.length],
            ['deben', 'Deben', deben.length],
            ['aldia', 'Al día', alDia],
          ].map(([clave, texto, n]) => (
            <button
              key={clave}
              type="button"
              role="tab"
              aria-selected={vista === clave}
              className={vista === clave ? 'activo' : undefined}
              onClick={() => setVista(clave)}
            >
              {texto} <span>{n}</span>
            </button>
          ))}
        </div>
      )}

      {conMensualidad.length > 0 && lista.length === 0 && (
        <p className="vacio">{vista === 'deben' ? 'Nadie debe mensualidades. 🎉' : 'Ninguna buseta en este filtro.'}</p>
      )}

      <ul className="mz-lista">
        {lista.map((b) => {
          const { estado, config } = b;
          const quien = config.paga === 'propietario' ? b.propietario : b.conductor;
          const estadoVisto = visto(b);
          const porPagar = estado.porPagar;
          return (
            <li key={b.id} className={`mz-tarjeta mz-${estadoVisto}`}>
              <div className="mz-cabeza">
                <div className="mz-buseta">
                  <strong>{b.numeroInterno}</strong>
                  <span>{b.placa}</span>
                </div>
                <span className="mz-chip">
                  <IconoEstado estado={ESTADO[estadoVisto]?.icono ?? 'sin_fecha'} tamano={12} />
                  {estadoVisto === 'vencida'
                    ? `Debe ${pesos(estado.deuda)}`
                    : (ESTADO[estadoVisto]?.texto ?? 'No se cobra')}
                </span>
              </div>
              <p className="mz-quien">
                Paga {config.paga === 'propietario' ? 'el propietario' : 'el conductor'}
                {quien ? <strong> {quien.nombre}</strong> : ' (sin asignar)'}
              </p>
              <p className="mz-valor">
                <strong>{pesos(estado.actual.valor)}</strong> al mes · paga el día {config.diaPago}
                {config.valor
                  ? config.valorHasta
                    ? ` · propio hasta ${nombreDe(config.valorHasta)}`
                    : ' · valor propio'
                  : ' · general'}
              </p>
              <div className="mz-meses">
                <MesesMensualidad meses={estado.meses} alTocar={(m) => setMesAbierto({ buseta: b, mes: m })} />
              </div>
              <div className="mz-acciones">
                {porPagar ? (
                  <button
                    type="button"
                    className="boton-principal"
                    onClick={() => setMesAbierto({ buseta: b, mes: porPagar, todo: true })}
                  >
                    Registrar pago
                    {estado.mesesVencidos > 1 && <span className="mz-cuantos">{estado.mesesVencidos} meses</span>}
                  </button>
                ) : (
                  <span className="mz-listo">
                    <IconoEstado estado="bien" tamano={14} /> Nada por pagar
                  </span>
                )}
                <button type="button" className="boton-secundario-oscuro" onClick={() => setConfigurando(b)}>
                  Configurar
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {sinConfigurar.length > 0 && (
        <section className="mens-sin mz-sin" aria-labelledby="titulo-sin">
          <h2 id="titulo-sin">Sin mensualidad ({sinConfigurar.length})</h2>
          <ul>
            {sinConfigurar.map((b) => (
              <li key={b.id}>
                <span>
                  <strong>{b.numeroInterno}</strong> {b.placa}
                  {b.config && !b.config.activo && <small> · desactivada</small>}
                  {b.config?.activo && <small> · empieza en {aMes(b.config.desde)}</small>}
                </span>
                <button type="button" className="boton-secundario-oscuro" onClick={() => setConfigurando(b)}>
                  {b.config ? 'Configurar' : 'Activar'}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Dialogo
        abierto={mesAbierto !== null}
        titulo={mesAbierto ? `Mensualidad de la ${mesAbierto.buseta.numeroInterno}` : ''}
        alCerrar={() => setMesAbierto(null)}
      >
        {mesAbierto && (
          <DialogoMes
            buseta={mesAbierto.buseta}
            mes={mesAbierto.mes}
            todoLoVencido={Boolean(mesAbierto.todo)}
            alListo={() => {
              setMesAbierto(null);
              recargar();
            }}
          />
        )}
      </Dialogo>

      <Dialogo
        abierto={configurando !== null}
        titulo={configurando ? `Mensualidad de la ${configurando.numeroInterno}` : ''}
        alCerrar={() => setConfigurando(null)}
      >
        {configurando && (
          <FormularioMensualidad
            buseta={configurando}
            general={datos?.general ?? 0}
            alGuardar={() => {
              setConfigurando(null);
              recargar();
            }}
          />
        )}
      </Dialogo>
    </>
  );
}

function FormularioMensualidad({ buseta, general, alGuardar }) {
  const c = buseta.config;
  const [datos, setDatos] = useState({
    activo: c?.activo ?? true,
    paga: c?.paga ?? 'conductor',
    valor: c?.valor ?? null,
    valorHasta: aMes(c?.valorHasta),
    desde: aMes(c?.desde) || hoyBogota().slice(0, 7),
    diaPago: String(c?.diaPago ?? 5),
  });
  const { enviando, error, campos, enviar } = useEnvio();
  const cambiar = (campo) => (v) => setDatos((d) => ({ ...d, [campo]: v }));
  // Meses que no se cobran, por año (solo se guardan los años que se tocaron).
  const [anio, setAnio] = useState(() => Number(hoyBogota().slice(0, 4)));
  const [libres, setLibres] = useState(() => {
    const porAnio = {};
    for (const l of buseta.libres ?? []) (porAnio[l.anio] ??= []).push(l.mes);
    return porAnio;
  });
  const [tocados, setTocados] = useState(() => new Set());

  async function guardar(e) {
    e.preventDefault();
    const r = await enviar(async () => {
      await api(`/mensualidades/${buseta.id}`, { method: 'PUT', cuerpo: datos });
      for (const a of tocados) {
        await api(`/mensualidades/${buseta.id}/libres`, { method: 'PUT', cuerpo: { anio: a, meses: libres[a] ?? [] } });
      }
      return true;
    });
    if (!r) return;
    avisar(`Mensualidad de la ${buseta.numeroInterno} guardada`);
    alGuardar();
  }

  return (
    <form className="formulario" onSubmit={guardar} noValidate>
      {error && !Object.keys(campos).length && <p className="error">{error}</p>}
      <Interruptor etiqueta="Cobrar mensualidad a esta buseta" valor={datos.activo} alCambiar={cambiar('activo')} />

      <fieldset className="tipo-usuario">
        <legend>¿Quién la paga? (solo esa persona la ve en Mi buseta)</legend>
        {[
          ['conductor', 'El conductor', buseta.conductor?.nombre ?? 'Sin conductor asignado'],
          ['propietario', 'El propietario', buseta.propietario?.nombre ?? 'Sin propietario asignado'],
        ].map(([valor, texto, nombre]) => (
          <label key={valor} className={datos.paga === valor ? 'tipo-usuario-opcion activo' : 'tipo-usuario-opcion'}>
            <input type="radio" name="paga" value={valor} checked={datos.paga === valor} onChange={() => cambiar('paga')(valor)} />
            <strong>{texto}</strong>
            <small>{nombre}</small>
          </label>
        ))}
      </fieldset>

      <div className="fila">
        <CampoPesos
          etiqueta="Valor propio"
          valor={datos.valor}
          alCambiar={cambiar('valor')}
          placeholder={new Intl.NumberFormat('es-CO').format(general)}
          ayuda={`Vacío = el general (${pesos(general)})`}
          error={campos.valor}
        />
        <CampoTexto
          etiqueta="Ese valor hasta (opcional)"
          type="month"
          valor={datos.valorHasta}
          alCambiar={cambiar('valorHasta')}
          ayuda="Después vale el general"
          error={campos.valorHasta}
        />
      </div>
      <div className="fila">
        <CampoTexto
          etiqueta="Se cobra desde"
          type="month"
          valor={datos.desde}
          alCambiar={cambiar('desde')}
          error={campos.desde}
        />
        <CampoTexto
          etiqueta="Día de pago"
          inputMode="numeric"
          valor={datos.diaPago}
          alCambiar={(v) => cambiar('diaPago')(v.replace(/\D/g, '').slice(0, 2))}
          ayuda="Del 1 al 28 de cada mes"
          error={campos.diaPago}
        />
      </div>

      {datos.desde && (
        <MesesQueSeCobran
          anio={anio}
          alCambiarAnio={setAnio}
          desde={`${datos.desde}-01`}
          libres={libres[anio] ?? []}
          alCambiar={(meses) => {
            setLibres((l) => ({ ...l, [anio]: meses }));
            setTocados((t) => new Set(t).add(anio));
          }}
        />
      )}

      <button type="submit" className="boton-principal" disabled={enviando}>
        {enviando ? 'Guardando…' : 'Guardar'}
      </button>
    </form>
  );
}
