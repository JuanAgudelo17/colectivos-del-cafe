import { Link } from 'react-router';
import { DOCUMENTOS } from '../../compartido/utilidades/documentos.js';

const CORTO = {
  soat: 'SOAT',
  tecnomecanica: 'Tecno',
  tarjetaOperacion: 'Tarjeta op.',
  polizaRcc: 'RCC',
  polizaRce: 'RCE',
  extintor: 'Extintor',
};
const ESTADOS = [
  { estado: 'vigente', texto: 'Al día' },
  { estado: 'por_vencer', texto: 'Vence en 30 días o menos' },
  { estado: 'vencido', texto: 'Vencido' },
  { estado: 'sin_fecha', texto: 'Sin fecha' },
];
const fechaCorta = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: '2-digit', timeZone: 'UTC' });
const corta = (iso) => fechaCorta.format(new Date(`${iso}T12:00:00Z`)).replace('.', '');

function cuanto({ estado, dias }) {
  if (estado === 'sin_fecha') return 'Sin fecha';
  if (estado === 'vencido') return `Hace ${-dias} d`;
  if (dias === 0) return 'Hoy';
  if (dias < 365) return `En ${dias} d`;
  return `En ${Math.floor(dias / 30)} meses`;
}

// Los documentos de toda la flota en una cuadrícula: una fila por buseta, una
// columna por documento. Cada casilla: el punto de estado, la fecha y cuánto falta.
// Arriba, cuántos hay en cada estado.
export function DocumentosFlota({ busetas }) {
  const todos = busetas.flatMap((b) => DOCUMENTOS.map((d) => b.documentos[d.clave]));
  const cuantos = (estado) => todos.filter((d) => d.estado === estado).length;

  return (
    <section className="dashboard-documentos" aria-labelledby="titulo-documentos-flota">
      <div className="seccion-encabezado">
        <h2 id="titulo-documentos-flota">Documentos de la flota</h2>
        <Link to="busetas">Editar en Busetas</Link>
      </div>
      <ul className="df-leyenda">
        {ESTADOS.map(({ estado, texto }) => (
          <li key={estado} className={`df-leyenda-${estado}`}>
            <span className="df-punto" aria-hidden="true" />
            {texto} <strong>{cuantos(estado)}</strong>
          </li>
        ))}
      </ul>
      <div className="df-contenedor">
        <table className="df">
          <thead>
            <tr>
              <th scope="col">Buseta</th>
              {DOCUMENTOS.map(({ clave, nombre }) => (
                <th key={clave} scope="col" title={nombre}>
                  {CORTO[clave]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {busetas.map((b) => {
              const docs = DOCUMENTOS.map((d) => ({ ...d, documento: b.documentos[d.clave] }));
              const malos = docs.filter((d) => d.documento.estado === 'vencido' || d.documento.estado === 'por_vencer').length;
              return (
                <tr key={b.id}>
                  <th scope="row">
                    <Link to={`busetas/${b.id}`}>
                      <strong>{b.numeroInterno}</strong>
                      <small>{b.placa}</small>
                    </Link>
                    {malos > 0 && <span className="df-malos">{malos}</span>}
                  </th>
                  {docs.map(({ clave, nombre, documento }) => (
                    <td key={clave} className={`df-celda df-${documento.estado}`} title={nombre}>
                      <span className="df-punto" aria-hidden="true" />
                      <span className="df-fecha">{documento.fecha ? corta(documento.fecha) : '—'}</span>
                      <small>{cuanto(documento)}</small>
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
