import { Link } from 'react-router';
import { Alerta } from '../../compartido/ui/Alerta.jsx';
import { Icono, IconoEstado } from '../../compartido/ui/Iconos.jsx';
import { DOCUMENTOS, cifraDocumento } from '../../compartido/utilidades/documentos.js';
import { fecha, hoyBogota, kilometros, nombreMes, numero, pesos, textoDocumento } from '../../compartido/utilidades/formato.js';
import { useDatos } from '../../compartido/utilidades/useDatos.js';
import { useMesVigente } from '../../compartido/utilidades/useMesVigente.js';
import { FotoBuseta } from '../busetas/index.js';
import { PanelMantenimiento, requiereAtencion as mantenimientoRequiereAtencion, textoEstado } from '../mantenimiento/index.js';
import { TarjetaMensualidad } from '../mensualidades/index.js';
import { rutaMio, tieneDatos } from '../mi-producido/index.js';

const DIAS_KILOMETRAJE = 7;
const diasDesde = (iso) => Math.round((new Date(`${hoyBogota()}T00:00:00Z`) - new Date(`${iso}T00:00:00Z`)) / 86_400_000);
const haceDias = (n) => (n <= 0 ? 'hoy' : n === 1 ? 'ayer' : `hace ${n} días`);
const mayuscula = (t) => t.replace(/^./, (l) => l.toUpperCase());

// El inicio con buseta: la buseta y su mes en grande, el estado en tres tarjetas
// (documentos, kilometraje, mantenimiento), lo que requiere atención y el
// mantenimiento.
export function ConBuseta({ buseta }) {
  const hoja = useDatos(`/mantenimiento/${buseta.id}`).datos;
  const documentos = DOCUMENTOS.map((d) => ({ ...d, documento: buseta.documentos[d.clave] }));
  const vencidos = documentos.filter((d) => d.documento.estado === 'vencido');
  const porVencer = documentos.filter((d) => d.documento.estado === 'por_vencer');
  const mantenimientos = (hoja?.estados ?? []).filter(mantenimientoRequiereAtencion);

  // Lo urgente primero: documentos vencidos, mantenimientos vencidos, y luego lo próximo.
  const deDocumento = (gravedad) => (d) => ({
    clave: `doc-${d.clave}`,
    gravedad,
    icono: 'documento',
    titulo: d.nombre,
    texto: d.documento.fecha
      ? `${d.documento.estado === 'vencido' ? 'Venció' : 'Vence'} el ${fecha(d.documento.fecha)}`
      : textoDocumento(d.documento),
    ...cifraDocumento(d.documento),
    a: '/conductor/documentos',
  });
  const deMantenimiento = (gravedad) => (m) => ({
    clave: `mant-${m.tipo}`,
    gravedad,
    icono: 'herramienta',
    titulo: m.nombre,
    texto: textoEstado(m),
    etiqueta: gravedad === 'critico' ? 'Ya toca' : 'Toca pronto',
    a: '#mantenimiento',
  });
  const atencion = [
    ...vencidos.map(deDocumento('critico')),
    ...mantenimientos.filter((m) => m.estado === 'vencido').map(deMantenimiento('critico')),
    ...porVencer.map(deDocumento('advertencia')),
    ...mantenimientos.filter((m) => m.estado !== 'vencido').map(deMantenimiento('advertencia')),
  ];

  return (
    <>
      <Portada buseta={buseta} />

      <section className="mb-estado" aria-label="Estado de la buseta">
        <TarjetaDocumentos documentos={documentos} />
        <TarjetaKilometraje kilometraje={hoja?.kilometraje} cargando={!hoja} />
        <TarjetaMantenimiento hoja={hoja} />
      </section>

      <TarjetaMensualidad />

      {atencion.length > 0 && (
        <section className="mi-buseta-atencion" aria-labelledby="titulo-atencion">
          <h2 id="titulo-atencion">Requiere atención</h2>
          <ul className="alertas">
            {atencion.map(({ clave, ...a }) => (
              <li key={clave}>
                <Alerta {...a} />
              </li>
            ))}
          </ul>
          {vencidos.length + porVencer.length > 0 && (
            <p className="ayuda">Los documentos los renueva el administrador: avísale a tiempo.</p>
          )}
        </section>
      )}

      <div id="mantenimiento">
        <PanelMantenimiento busetaId={buseta.id} resumido />
      </div>
    </>
  );
}

// La buseta (foto o ilustración, placa) y lo que va del mes, en un solo bloque.
function Portada({ buseta }) {
  const { datos, periodo, deMesAnterior } = useMesVigente(rutaMio, tieneDatos);
  const resumen = datos?.buseta ? datos.resumen : null;
  const dias = resumen?.diasTrabajados ?? 0;
  const margen = resumen?.bruto > 0 ? Math.round((resumen.neto / resumen.bruto) * 100) : null;

  return (
    <section className="mb-portada" aria-label="Tu buseta">
      <div className="mb-portada-foto">
        <FotoBuseta src="/mi-buseta/foto" foto={buseta.foto} alt={`Buseta ${buseta.placa}`} />
      </div>
      <div className="mb-portada-cuerpo">
        <div className="mb-portada-buseta">
          <span className="mb-rotulo">Buseta</span>
          <p className="mb-placa">
            {buseta.numeroInterno} <span>· {buseta.placa}</span>
          </p>
          <p className="mb-detalle">
            {buseta.modelo ?? 'Modelo sin registrar'} · {buseta.tieneCupo ? 'Con cupo' : 'Sin cupo'}
            {!buseta.activo && ' · Inactiva'}
          </p>
        </div>

        <Link to={`/conductor/mi-producido?anio=${periodo.anio}&mes=${periodo.mes}`} className="mb-portada-mes">
          <span className="mb-rotulo">
            Producido de {nombreMes(periodo.anio, periodo.mes).replace(/ de \d+$/, '')}
            {deMesAnterior && ' (el mes nuevo aún sin días)'}
          </span>
          <strong className="mb-portada-cifra">{resumen ? pesos(resumen.bruto) : '—'}</strong>
          <span className="mb-portada-datos">
            <span>
              <small>Neto</small>
              <strong>{resumen ? pesos(resumen.neto) : '—'}</strong>
            </span>
            <span>
              <small>Días trabajados</small>
              <strong>{dias}</strong>
            </span>
            {margen !== null && (
              <span>
                <small>Queda de cada $ 100</small>
                <strong>{pesos(margen)}</strong>
              </span>
            )}
          </span>
          <span className="mb-portada-enlace">
            Ver mi producido <span aria-hidden="true">→</span>
          </span>
        </Link>
      </div>
    </section>
  );
}

// Tarjeta del estado: icono, título, la cifra en grande, el detalle y su enlace.
function Tarjeta({ icono, titulo, gravedad, estado, children, a, accion }) {
  const Enlace = a?.startsWith('#') ? 'a' : Link;
  const props = a?.startsWith('#') ? { href: a } : { to: a };
  return (
    <Enlace {...props} className={`mb-tarjeta mb-tarjeta-${gravedad}`}>
      <span className="mb-tarjeta-cabeza">
        <span className="mb-tarjeta-icono" aria-hidden="true">
          <Icono nombre={icono} tamano={18} />
        </span>
        <span className="mb-tarjeta-titulo">{titulo}</span>
        {estado && (
          <span className="mb-tarjeta-estado">
            <IconoEstado estado={gravedad} tamano={12} /> {estado}
          </span>
        )}
      </span>
      {children}
      <span className="mb-tarjeta-accion">
        {accion} <span aria-hidden="true">{a?.startsWith('#') ? '↓' : '→'}</span>
      </span>
    </Enlace>
  );
}

function TarjetaDocumentos({ documentos }) {
  const total = documentos.length;
  const alDia = documentos.filter((d) => d.documento.estado === 'vigente').length;
  const vencidos = documentos.filter((d) => d.documento.estado === 'vencido').length;
  const porVencer = documentos.filter((d) => d.documento.estado === 'por_vencer').length;
  const proximo = documentos
    .filter((d) => d.documento.fecha)
    .sort((a, b) => a.documento.dias - b.documento.dias)[0];
  const gravedad = vencidos ? 'critico' : porVencer ? 'advertencia' : 'bien';
  const estado = vencidos ? `${vencidos} vencido${vencidos > 1 ? 's' : ''}` : porVencer ? `${porVencer} por vencer` : 'Al día';

  // Anillo: la parte llena son los documentos al día.
  const radio = 22;
  const circunferencia = 2 * Math.PI * radio;
  return (
    <Tarjeta icono="documento" titulo="Documentos" gravedad={gravedad} estado={estado} a="/conductor/documentos" accion="Ver documentos">
      <span className="mb-documentos">
        <svg viewBox="0 0 56 56" className="mb-anillo" aria-hidden="true">
          <circle cx="28" cy="28" r={radio} className="mb-anillo-fondo" />
          <circle
            cx="28"
            cy="28"
            r={radio}
            className="mb-anillo-lleno"
            strokeDasharray={`${(alDia / total) * circunferencia} ${circunferencia}`}
          />
        </svg>
        <span className="mb-cifra">
          <strong>
            {alDia}
            <small> de {total}</small>
          </strong>
          <small>al día</small>
        </span>
      </span>
      <span className="mb-tarjeta-detalle">
        {proximo
          ? proximo.documento.dias < 0
            ? `${proximo.nombre} venció ${haceDias(-proximo.documento.dias)}`
            : `Próximo: ${proximo.nombre} en ${proximo.documento.dias === 1 ? '1 día' : `${proximo.documento.dias} días`}`
          : 'Sin fechas registradas'}
      </span>
    </Tarjeta>
  );
}

function TarjetaKilometraje({ kilometraje, cargando }) {
  const dias = kilometraje ? diasDesde(kilometraje.fecha) : null;
  const viejo = !kilometraje || dias > DIAS_KILOMETRAJE;
  return (
    <Tarjeta
      icono="buseta"
      titulo="Kilometraje"
      gravedad={cargando ? 'info' : viejo ? 'advertencia' : 'bien'}
      estado={cargando ? null : viejo ? (kilometraje ? 'Desactualizado' : 'Sin reportar') : 'Al día'}
      a="#mantenimiento"
      accion="Registrar kilometraje"
    >
      <span className="mb-cifra mb-cifra-grande">
        <strong>{kilometraje ? numero(kilometraje.actual) : '—'}</strong>
        <small>km</small>
      </span>
      <span className="mb-tarjeta-detalle">
        {cargando
          ? 'Cargando…'
          : kilometraje
            ? `${mayuscula(haceDias(dias))}, el ${fecha(kilometraje.fecha)}`
            : 'Repórtalo para saber cuándo toca cada mantenimiento'}
      </span>
    </Tarjeta>
  );
}

function TarjetaMantenimiento({ hoja }) {
  const estados = hoja?.estados ?? [];
  const porAtender = estados.filter(mantenimientoRequiereAtencion);
  const vencido = porAtender.some((m) => m.estado === 'vencido');
  const nada = estados.length > 0 && estados.every((e) => e.estado === 'sin_registro');
  const kmActual = hoja?.kilometraje?.actual ?? null;

  // El más cercano por km (con su avance desde el último cambio) o, si no, por fecha.
  const conKm = estados
    .filter((e) => e.kmRestantes !== null && e.ultimo?.kilometraje != null && e.ultimo?.proximoKm != null)
    .sort((a, b) => a.kmRestantes - b.kmRestantes)[0];
  const proximo = conKm ?? estados.filter((e) => e.dias !== null).sort((a, b) => a.dias - b.dias)[0];
  const avance =
    conKm && kmActual !== null
      ? Math.min(Math.max((kmActual - conKm.ultimo.kilometraje) / (conKm.ultimo.proximoKm - conKm.ultimo.kilometraje), 0), 1)
      : null;

  const gravedad = !hoja ? 'info' : vencido ? 'critico' : porAtender.length || nada ? 'advertencia' : 'bien';
  const estado = !hoja ? null : vencido ? 'Ya toca' : porAtender.length ? 'Pronto' : nada ? 'Sin registros' : 'Al día';

  return (
    <Tarjeta icono="herramienta" titulo="Mantenimiento" gravedad={gravedad} estado={estado} a="#mantenimiento" accion="Ver mantenimiento">
      <span className="mb-cifra mb-cifra-grande">
        <strong>{!hoja ? '—' : porAtender.length ? porAtender.length : nada ? '—' : '✓'}</strong>
        <small>{!hoja ? '' : porAtender.length ? 'por atender' : nada ? 'sin registros' : 'nada pendiente'}</small>
      </span>
      {proximo ? (
        <span className="mb-tarjeta-detalle">
          {proximo.nombre}:{' '}
          {proximo.kmRestantes !== null
            ? proximo.kmRestantes < 0
              ? `se pasó por ${kilometros(-proximo.kmRestantes)}`
              : `faltan ${kilometros(proximo.kmRestantes)}`
            : proximo.dias < 0
              ? `venció ${haceDias(-proximo.dias)}`
              : `faltan ${proximo.dias} días`}
          {avance !== null && (
            <span className="mb-barra" role="meter" aria-label="Avance hasta el próximo cambio" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(avance * 100)}>
              <span style={{ width: `${avance * 100}%` }} />
            </span>
          )}
        </span>
      ) : (
        <span className="mb-tarjeta-detalle">{hoja ? 'Registra el primer mantenimiento' : 'Cargando…'}</span>
      )}
    </Tarjeta>
  );
}
