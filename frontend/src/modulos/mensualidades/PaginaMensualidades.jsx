import { useState } from 'react';
import { api } from '../../compartido/api.js';
import { CampoPesos, CampoTexto, Interruptor } from '../../compartido/ui/Campos.jsx';
import { Dialogo } from '../../compartido/ui/Dialogo.jsx';
import { IconoEstado } from '../../compartido/ui/Iconos.jsx';
import { hoyBogota, nombreMes, pesos } from '../../compartido/utilidades/formato.js';
import { useDatos } from '../../compartido/utilidades/useDatos.js';
import { useEnvio } from '../../compartido/utilidades/useEnvio.js';
import { MesesMensualidad } from './MesesMensualidad.jsx';
import './mensualidades.css';

const ESTADO = {
  pagada: { texto: 'Al día', icono: 'bien' },
  pendiente: { texto: 'Por pagar', icono: 'pronto' },
  vencida: { texto: 'Debe', icono: 'vencido' },
};
const mesLargo = (anio, mes) => nombreMes(anio, mes).replace(/^./, (l) => l.toUpperCase());
const aMes = (iso) => (iso ? iso.slice(0, 7) : '');
const nombreDe = (iso) => nombreMes(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)));

// Admin: la mensualidad de cada buseta. Quién la paga (y la ve en Mi buseta),
// cuánto, desde cuándo, los meses pagados y lo que se debe. Tocar un mes registra
// su pago (o lo quita si ya estaba pagado).
export function PaginaMensualidades() {
  const { datos, error, cargando, recargar } = useDatos('/mensualidades');
  const [configurando, setConfigurando] = useState(null);
  const pagos = useEnvio();

  async function tocarMes(buseta, m) {
    if (m.pago) {
      if (!window.confirm(`¿Quitar el pago de ${mesLargo(m.anio, m.mes)} de la ${buseta.numeroInterno}?`)) return;
      const r = await pagos.enviar(() => api(`/mensualidades/${buseta.id}/pagos/${m.pago.id}`, { method: 'DELETE' }));
      if (r) recargar();
      return;
    }
    if (!window.confirm(`¿Registrar el pago de ${mesLargo(m.anio, m.mes)} (${pesos(m.valor)}) de la ${buseta.numeroInterno}?`)) return;
    const r = await pagos.enviar(() =>
      api(`/mensualidades/${buseta.id}/pagos`, { method: 'POST', cuerpo: { anio: m.anio, mes: m.mes } }),
    );
    if (r) recargar();
  }

  const conMensualidad = datos?.busetas.filter((b) => b.estado) ?? [];
  const sinConfigurar = datos?.busetas.filter((b) => !b.estado) ?? [];
  const deuda = conMensualidad.reduce((t, b) => t + b.estado.deuda, 0);
  const alDia = conMensualidad.filter((b) => b.estado.mesesVencidos === 0).length;

  return (
    <>
      <div className="titulo-pagina">
        <div>
          <h1>Mensualidades</h1>
          <p className="subtitulo">
            Quién paga cada buseta, cuánto y qué meses debe. Toca un mes para registrar o quitar su pago.
          </p>
        </div>
      </div>

      {(error || pagos.error) && <p className="error">{error ?? pagos.error}</p>}
      {cargando && !datos && <p className="vacio">Cargando…</p>}

      {datos && (
        <dl className="mens-resumen">
          <div>
            <dt>Valor general</dt>
            <dd>{pesos(datos.general)}</dd>
            <small>Se cambia en Producido → Gastos fijos</small>
          </div>
          <div>
            <dt>Al día</dt>
            <dd>
              {alDia} de {conMensualidad.length}
            </dd>
          </div>
          <div>
            <dt>Por cobrar (vencido)</dt>
            <dd>{pesos(deuda)}</dd>
          </div>
        </dl>
      )}

      {conMensualidad.length > 0 && (
        <ul className="mens-lista">
          {conMensualidad.map((b) => {
            const { estado, config } = b;
            const quien = config.paga === 'propietario' ? b.propietario : b.conductor;
            const visto = estado.mesesVencidos > 0 ? 'vencida' : estado.actual.estado;
            return (
              <li key={b.id} className={`mens-fila mens-fila-${visto}`}>
                <div className="mens-buseta">
                  <strong>{b.numeroInterno}</strong> <span>{b.placa}</span>
                  <small>
                    Paga {config.paga === 'propietario' ? 'el propietario' : 'el conductor'}
                    {quien ? ` · ${quien.nombre}` : ' (sin asignar)'}
                  </small>
                </div>
                <div className="mens-valor">
                  <strong>{pesos(estado.actual.valor)}</strong>
                  <small>
                    {config.valor ? `Propio${config.valorHasta ? ` hasta ${nombreDe(config.valorHasta)}` : ''}` : 'General'} · paga el día {config.diaPago}
                  </small>
                </div>
                <MesesMensualidad meses={estado.meses} alTocar={(m) => tocarMes(b, m)} />
                <div className="mens-estado">
                  <span className="mens-chip">
                    <IconoEstado estado={ESTADO[visto].icono} tamano={12} /> {ESTADO[visto].texto}
                  </span>
                  {estado.deuda > 0 && <small>{pesos(estado.deuda)}</small>}
                </div>
                <button type="button" className="boton-enlace mens-configurar" onClick={() => setConfigurando(b)}>
                  Configurar
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {sinConfigurar.length > 0 && (
        <section className="mens-sin" aria-labelledby="titulo-sin">
          <h2 id="titulo-sin">Sin mensualidad</h2>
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

  async function guardar(e) {
    e.preventDefault();
    const r = await enviar(() => api(`/mensualidades/${buseta.id}`, { method: 'PUT', cuerpo: datos }));
    if (r) alGuardar();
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

      <button type="submit" className="boton-principal" disabled={enviando}>
        {enviando ? 'Guardando…' : 'Guardar'}
      </button>
    </form>
  );
}
