import { useSesion } from '../../compartido/sesion/contexto.js';
import { EstadoDocumento } from '../../compartido/ui/EstadoDocumento.jsx';
import { Icono, IconoEstado } from '../../compartido/ui/Iconos.jsx';
import { DOCUMENTOS } from '../../compartido/utilidades/documentos.js';
import { fecha } from '../../compartido/utilidades/formato.js';
import { useDatos } from '../../compartido/utilidades/useDatos.js';
import './documentos.css';
import { Esqueleto } from '../../compartido/ui/Avisos.jsx';

// Para qué sirve cada documento, en palabras sencillas.
const EXPLICACION = {
  soat: 'Seguro obligatorio: cubre a las personas heridas en un accidente.',
  tecnomecanica: 'Revisión técnico-mecánica y de gases. Sin ella no se puede circular.',
  tarjetaOperacion: 'Permiso para prestar el servicio de transporte con la empresa.',
  polizaRcc: 'Responde por los pasajeros si les pasa algo en el viaje.',
  polizaRce: 'Responde por daños a terceros (otros carros, peatones, bienes).',
  extintor: 'Fecha en que vence la recarga del extintor.',
};

// Primero lo vencido, luego lo que vence pronto, lo vigente y lo sin fecha.
const ORDEN = { vencido: 0, por_vencer: 1, vigente: 2, sin_fecha: 3 };

// Cada documento se renueva cada año: la barra muestra cuánto le queda de ese año.
const DIAS_VIGENCIA = 365;

const ESTADOS = [
  { estado: 'vigente', texto: 'Al día' },
  { estado: 'por_vencer', texto: 'Por vencer' },
  { estado: 'vencido', texto: 'Vencidos' },
  { estado: 'sin_fecha', texto: 'Sin fecha' },
];

const enDias = (dias) => (dias === 1 ? '1 día' : `${dias} días`);

// Documentos de la buseta: el próximo vencimiento en grande, un resumen en anillo
// y cada documento con su barra de vigencia. Solo consulta; las fechas las
// actualiza el administrador.
export function PaginaDocumentos() {
  const { usuario } = useSesion();
  const { datos, error, cargando } = useDatos('/mi-buseta');
  const buseta = datos?.buseta;
  const documentos = buseta
    ? DOCUMENTOS.map((d) => ({ ...d, documento: buseta.documentos[d.clave] })).sort(
        (a, b) =>
          ORDEN[a.documento.estado] - ORDEN[b.documento.estado] || (a.documento.dias ?? 0) - (b.documento.dias ?? 0),
      )
    : [];
  const cuantos = (estado) => documentos.filter((d) => d.documento.estado === estado).length;
  const proximo = documentos.find((d) => d.documento.fecha);

  return (
    <>
      <div className="titulo-pagina">
        <div>
          <h1>Documentos</h1>
          <p className="subtitulo">
            Cuándo vence cada documento {usuario.rol === 'propietario' ? 'de la buseta' : 'de tu buseta'}.
          </p>
        </div>
        {buseta && (
          <span className="doc-buseta">
            {buseta.numeroInterno} · {buseta.placa}
          </span>
        )}
      </div>

      {error && <p className="error">{error}</p>}
      {cargando && !datos && <Esqueleto />}
      {datos && !buseta && <p className="vacio">Aún no tienes buseta asignada.</p>}

      {buseta && (
        <>
          <div className="doc-cabecera">
            <Proximo item={proximo} />
            <Anillo cuantos={cuantos} total={documentos.length} />
          </div>

          <ol className="doc-tarjetas">
            {documentos.map(({ clave, nombre, documento }) => (
              <li key={clave} className={`doc-tarjeta doc-tarjeta-${documento.estado}`}>
                <div className="doc-tarjeta-cabeza">
                  <span className="doc-tarjeta-icono" aria-hidden="true">
                    <Icono nombre="documento" tamano={20} />
                  </span>
                  <h2>{nombre}</h2>
                  <EstadoDocumento documento={documento} compacto />
                </div>
                <p className="doc-tarjeta-explicacion">{EXPLICACION[clave]}</p>
                <Vigencia documento={documento} />
              </li>
            ))}
          </ol>

          <p className="ayuda">
            Las fechas las actualiza el administrador. Si ves algo mal o algo está por vencer, avísale a tiempo.
          </p>
        </>
      )}
    </>
  );
}

// El documento que vence primero (o el que ya venció), en grande.
function Proximo({ item }) {
  if (!item) {
    return (
      <section className="doc-proximo" aria-label="Próximo vencimiento">
        <span className="doc-proximo-rotulo">Próximo vencimiento</span>
        <p className="doc-proximo-titulo">Todavía no hay fechas registradas</p>
        <p className="doc-proximo-detalle">Pídele al administrador que las cargue.</p>
      </section>
    );
  }
  const { nombre, documento } = item;
  const vencido = documento.estado === 'vencido';
  return (
    <section className={vencido ? 'doc-proximo doc-proximo-vencido' : 'doc-proximo'} aria-label="Próximo vencimiento">
      <span className="doc-proximo-rotulo">{vencido ? 'Requiere atención' : 'Próximo vencimiento'}</span>
      <p className="doc-proximo-titulo">{nombre}</p>
      <p className="doc-proximo-cifra">
        {vencido ? (
          <>
            Vencido hace <strong>{enDias(-documento.dias)}</strong>
          </>
        ) : documento.dias === 0 ? (
          <strong>Vence hoy</strong>
        ) : (
          <>
            Vence en <strong>{enDias(documento.dias)}</strong>
          </>
        )}
      </p>
      <p className="doc-proximo-detalle">
        <Icono nombre="calendario" tamano={16} /> {vencido ? 'Venció' : 'Vence'} el {fecha(documento.fecha)}
      </p>
    </section>
  );
}

// Cuántos documentos hay en cada estado, como un anillo con el total al día en el centro.
function Anillo({ cuantos, total }) {
  const radio = 42;
  const circunferencia = 2 * Math.PI * radio;
  // Cada tramo empieza donde terminan los anteriores.
  const largos = ESTADOS.map(({ estado }) => (total ? (cuantos(estado) / total) * circunferencia : 0));
  const tramos = ESTADOS.map(({ estado }, i) => ({
    estado,
    largo: largos[i],
    desde: largos.slice(0, i).reduce((a, b) => a + b, 0),
  })).filter((t) => t.largo > 0);

  return (
    <section className="doc-anillo" aria-label="Resumen de documentos">
      <div className="doc-anillo-grafica">
        <svg viewBox="0 0 100 100" role="img" aria-label={`${cuantos('vigente')} de ${total} documentos al día`}>
          <circle cx="50" cy="50" r={radio} className="doc-anillo-fondo" />
          {tramos.map((t) => (
            <circle
              key={t.estado}
              cx="50"
              cy="50"
              r={radio}
              className={`doc-anillo-tramo doc-anillo-${t.estado}`}
              strokeDasharray={`${Math.max(t.largo - 2, 0.5)} ${circunferencia}`}
              strokeDashoffset={-t.desde}
            />
          ))}
        </svg>
        <span className="doc-anillo-centro">
          <strong>
            {cuantos('vigente')}
            <small> de {total}</small>
          </strong>
          al día
        </span>
      </div>
      <ul className="doc-anillo-leyenda">
        {ESTADOS.map(({ estado, texto }) => (
          <li key={estado} className={`doc-leyenda-${estado}`}>
            <IconoEstado estado={estado} tamano={14} />
            <span>{texto}</span>
            <strong>{cuantos(estado)}</strong>
          </li>
        ))}
      </ul>
    </section>
  );
}

// Barra de vigencia: cuánto le queda del año (se vacía a medida que se acerca la fecha).
function Vigencia({ documento }) {
  if (!documento.fecha) {
    return <p className="doc-vigencia-sin">Sin fecha registrada</p>;
  }
  const restante = Math.min(Math.max(documento.dias / DIAS_VIGENCIA, 0), 1);
  const texto =
    documento.estado === 'vencido'
      ? `Venció el ${fecha(documento.fecha)}`
      : `Vence el ${fecha(documento.fecha)} · faltan ${enDias(documento.dias)}`;
  return (
    <div className="doc-vigencia">
      <div
        className="doc-vigencia-barra"
        role="meter"
        aria-label="Vigencia que le queda"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(restante * 100)}
      >
        <span style={{ width: `${restante * 100}%` }} />
      </div>
      <p>{texto}</p>
    </div>
  );
}
