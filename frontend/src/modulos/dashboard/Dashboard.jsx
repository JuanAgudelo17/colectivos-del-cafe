import { Link } from 'react-router';
import { useSesion } from '../../compartido/sesion/contexto.js';
import { Alerta } from '../../compartido/ui/Alerta.jsx';
import { EstadoDocumento } from '../../compartido/ui/EstadoDocumento.jsx';
import { Icono, IconoEstado } from '../../compartido/ui/Iconos.jsx';
import { DOCUMENTOS, cifraDocumento, requiereAtencion } from '../../compartido/utilidades/documentos.js';
import { fecha, fechaLargaHoy, hoyBogota, pesos } from '../../compartido/utilidades/formato.js';
import { useDatos } from '../../compartido/utilidades/useDatos.js';
import { requiereAtencion as mantenimientoRequiereAtencion, textoEstado } from '../mantenimiento/index.js';
import { ResumenFlota } from './ResumenFlota.jsx';
import { SolicitudesRecuperacion } from './SolicitudesRecuperacion.jsx';
import './dashboard.css';

const GRAVEDAD = { vencido: 0, pronto: 1, sin_registro: 2, al_dia: 3 };
const MAX_ALERTAS = 6;
const DIAS_KILOMETRAJE = 7;

const ICONO_PENDIENTE = {
  cierre: 'cierre',
  seguro: 'dinero',
  documentos: 'documento',
  kilometraje: 'buseta',
  conductor: 'persona',
};

const diasDesde = (iso) => Math.round((new Date(`${hoyBogota()}T00:00:00Z`) - new Date(`${iso}T00:00:00Z`)) / 86_400_000);

// Panel general del admin: cómo va el mes, lo pendiente, lo que requiere atención
// (documentos y mantenimiento), la flota en números y cada buseta de un vistazo.
// Lo de la flota llega en una sola petición (GET /dashboard): es más rápido en Netlify.
export function Dashboard() {
  const { usuario } = useSesion();
  const { datos, error, recargar } = useDatos('/dashboard');
  const ranking = useDatos('/ranking').datos;
  const busetas = datos?.busetas.filter((b) => b.activo) ?? [];
  const conductores = datos?.conductores.filter((c) => c.activo && c.rol !== 'propietario') ?? [];
  const mantenimientoDe = new Map(datos?.mantenimiento.map((m) => [m.id, m]));
  const producidoDe = new Map(ranking?.busetas.map((b) => [b.id, b]));

  const documentosAlerta = busetas
    .flatMap((b) =>
      DOCUMENTOS.map(({ clave, nombre }) => ({ buseta: b, nombre, documento: b.documentos[clave] })).filter(({ documento }) =>
        requiereAtencion(documento),
      ),
    )
    .sort((a, b) => a.documento.dias - b.documento.dias);
  const mantenimientoAlerta = (datos?.mantenimiento ?? [])
    .flatMap((m) => m.estados.filter(mantenimientoRequiereAtencion).map((estado) => ({ buseta: m, estado })))
    .sort((a, b) => GRAVEDAD[a.estado.estado] - GRAVEDAD[b.estado.estado]);

  // Una sola lista, lo vencido primero.
  const alertas = [
    ...documentosAlerta.map(({ buseta, nombre, documento }) => ({
      clave: `doc-${buseta.id}-${nombre}`,
      gravedad: documento.estado === 'vencido' ? 'critico' : 'advertencia',
      icono: 'documento',
      titulo: `${nombre} · ${buseta.numeroInterno}`,
      texto: `${documento.estado === 'vencido' ? 'Venció' : 'Vence'} el ${fecha(documento.fecha)}`,
      ...cifraDocumento(documento),
      a: `busetas/${buseta.id}`,
    })),
    ...mantenimientoAlerta.map(({ buseta, estado }) => ({
      clave: `mant-${buseta.id}-${estado.tipo}`,
      gravedad: estado.estado === 'vencido' ? 'critico' : 'advertencia',
      icono: 'herramienta',
      titulo: `${estado.nombre} · ${buseta.numeroInterno}`,
      texto: textoEstado(estado),
      etiqueta: estado.estado === 'vencido' ? 'Ya toca' : 'Toca pronto',
      a: `busetas/${buseta.id}`,
    })),
  ].sort((a, b) => (b.gravedad === 'critico') - (a.gravedad === 'critico'));

  const docsVencidos = documentosAlerta.filter((a) => a.documento.estado === 'vencido').length;
  const docsPorVencer = documentosAlerta.length - docsVencidos;
  const mantVencidos = mantenimientoAlerta.filter((a) => a.estado.estado === 'vencido').length;
  const sinConductor = busetas.filter((b) => !b.conductor).length;

  return (
    <>
      <div className="titulo-pagina panel-titulo">
        <div>
          <p className="fecha-hoy">{fechaLargaHoy()}</p>
          <h1>Hola, {usuario.nombre.split(' ')[0]}</h1>
          <p className="subtitulo">Así va la flota hoy.</p>
        </div>
        <div className="panel-atajos">
          <Link to="producido" className="boton-principal">
            Producido
          </Link>
          <Link to="mensualidades" className="boton-secundario-oscuro">
            Mensualidades
          </Link>
          <Link to="facturas" className="boton-secundario-oscuro">
            Facturas
          </Link>
        </div>
      </div>

      {error && <p className="error">{error}</p>}

      <SolicitudesRecuperacion solicitudes={datos?.solicitudes ?? []} alAtender={recargar} />

      <ResumenFlota />

      {datos && (
        <div className="panel-columnas">
          <div className="panel-principal">
            <section id="pendientes" className="dashboard-pendientes" aria-labelledby="titulo-pendientes">
              <h2 id="titulo-pendientes">Para dejar todo al día</h2>
              {datos.pendientes?.length ? (
                <ul className="alertas">
                  {datos.pendientes.map(({ clave, ...p }) => (
                    <li key={clave}>
                      <Alerta {...p} icono={ICONO_PENDIENTE[clave] ?? 'alerta'} etiqueta="Pendiente" accion="Ir" />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="panel-todo-bien">
                  <IconoEstado estado="bien" tamano={18} /> No hay nada pendiente.
                </p>
              )}
            </section>

            <section className="panel-alertas" aria-labelledby="titulo-alertas">
              <h2 id="titulo-alertas">Requiere atención</h2>
              {alertas.length === 0 ? (
                <p className="panel-todo-bien">
                  <IconoEstado estado="bien" tamano={18} /> Documentos y mantenimientos de toda la flota al día.
                </p>
              ) : (
                <>
                  <ul className="alertas">
                    {alertas.slice(0, MAX_ALERTAS).map(({ clave, ...a }) => (
                      <li key={clave}>
                        <Alerta {...a} />
                      </li>
                    ))}
                  </ul>
                  {alertas.length > MAX_ALERTAS && (
                    <p className="panel-mas">
                      Y {alertas.length - MAX_ALERTAS} más: míralas en la hoja de vida de cada buseta.
                    </p>
                  )}
                </>
              )}
            </section>
          </div>

          <aside className="panel-lateral" aria-label="La flota en números">
            <h2>La flota</h2>
            <ul className="panel-numeros">
              <Numero icono="buseta" texto="Busetas activas" valor={busetas.length} nota={sinConductor ? `${sinConductor} sin conductor` : 'Todas con conductor'} a="busetas" />
              <Numero icono="persona" texto="Conductores" valor={conductores.length} a="conductores" />
              <Numero
                icono="documento"
                texto="Documentos vencidos"
                valor={docsVencidos}
                gravedad={docsVencidos ? 'critico' : 'bien'}
              />
              <Numero
                icono="calendario"
                texto="Vencen en 30 días"
                valor={docsPorVencer}
                gravedad={docsPorVencer ? 'advertencia' : 'bien'}
              />
              <Numero
                icono="herramienta"
                texto="Mantenimientos vencidos"
                valor={mantVencidos}
                gravedad={mantVencidos ? 'critico' : 'bien'}
              />
            </ul>
          </aside>
        </div>
      )}

      {busetas.length > 0 && (
        <section className="panel-busetas" aria-labelledby="titulo-busetas">
          <div className="seccion-encabezado">
            <h2 id="titulo-busetas">Cada buseta</h2>
            <Link to="busetas">Ver busetas</Link>
          </div>
          <ul className="panel-busetas-lista">
            {busetas.map((b) => {
              const docs = DOCUMENTOS.map((d) => b.documentos[d.clave]);
              const docsEstado = docs.some((d) => d.estado === 'vencido')
                ? 'critico'
                : docs.some((d) => d.estado === 'por_vencer')
                  ? 'advertencia'
                  : docs.some((d) => d.estado === 'sin_fecha')
                    ? 'info'
                    : 'bien';
              const mant = mantenimientoDe.get(b.id);
              const peor = [...(mant?.estados ?? [])].sort((x, y) => GRAVEDAD[x.estado] - GRAVEDAD[y.estado])[0];
              const mantEstado = !peor || peor.estado === 'sin_registro' ? 'info' : peor.estado === 'vencido' ? 'critico' : peor.estado === 'pronto' ? 'advertencia' : 'bien';
              const km = mant?.kilometraje;
              const kmEstado = !b.conductor ? 'info' : !km || diasDesde(km.fecha) > DIAS_KILOMETRAJE ? 'advertencia' : 'bien';
              const prod = producidoDe.get(b.id);
              return (
                <li key={b.id}>
                  <Link to={`busetas/${b.id}`} className="pb">
                    <span className="pb-cabeza">
                      <strong className="pb-numero">{b.numeroInterno}</strong>
                      <span className="pb-placa">{b.placa}</span>
                      {prod?.puesto && <span className="pb-puesto">{prod.puesto}.º</span>}
                    </span>
                    <span className="pb-conductor">{b.conductor?.nombre ?? 'Sin conductor'}</span>
                    <span className="pb-producido">
                      <small>Producido del mes</small>
                      <strong>{pesos(prod?.bruto ?? 0)}</strong>
                    </span>
                    <span className="pb-estados">
                      <Punto estado={docsEstado} texto="Documentos" />
                      <Punto estado={mantEstado} texto="Mantenimiento" />
                      <Punto estado={kmEstado} texto="Kilometraje" />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {busetas.length > 0 && (
        <section className="dashboard-documentos" aria-labelledby="titulo-documentos-flota">
          <div className="seccion-encabezado">
            <h2 id="titulo-documentos-flota">Documentos de la flota</h2>
          </div>
          <div className="tabla-contenedor">
            <table className="tabla tabla-documentos">
              <thead>
                <tr>
                  <th>Buseta</th>
                  {DOCUMENTOS.map(({ clave, nombre }) => (
                    <th key={clave}>{nombre}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {busetas.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <Link to={`busetas/${b.id}`}>
                        <strong>{b.numeroInterno}</strong> · {b.placa}
                      </Link>
                    </td>
                    {DOCUMENTOS.map(({ clave, nombre }) => (
                      <td key={clave} data-etiqueta={nombre}>
                        <EstadoDocumento documento={b.documentos[clave]} compacto />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}

// Un número de la flota con su icono y, si aplica, su estado.
function Numero({ icono, texto, valor, nota, gravedad, a }) {
  const contenido = (
    <>
      <span className={`pn-icono pn-icono-${gravedad ?? 'info'}`} aria-hidden="true">
        <Icono nombre={icono} tamano={18} />
      </span>
      <span className="pn-texto">
        {texto}
        {nota && <small>{nota}</small>}
      </span>
      <strong className="pn-valor">{valor}</strong>
    </>
  );
  return <li className="pn">{a ? <Link to={a}>{contenido}</Link> : <span>{contenido}</span>}</li>;
}

const TEXTO_PUNTO = { critico: 'requiere atención', advertencia: 'revisar pronto', bien: 'al día', info: 'sin datos' };

// Punto de estado con su nombre (nunca solo color).
function Punto({ estado, texto }) {
  return (
    <span className={`pb-punto pb-punto-${estado}`} title={`${texto}: ${TEXTO_PUNTO[estado]}`}>
      <span aria-hidden="true" />
      {texto}
    </span>
  );
}
