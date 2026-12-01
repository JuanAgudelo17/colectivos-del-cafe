import { Link } from 'react-router';
import { Icono, IconoEstado } from './Iconos.jsx';

const ETIQUETA = { critico: 'Vencido', advertencia: 'Pronto' };

// Tarjeta de aviso (documento por vencer, mantenimiento que toca…): blanca, con
// el color solo en el icono y en una etiqueta pequeña, y la cifra que importa en
// grande ("9 días"). Lo más urgente se ordena primero desde afuera.
// gravedad: 'critico' | 'advertencia' | 'info'
export function Alerta({ gravedad = 'info', icono, titulo, texto, cifra, unidad, etiqueta, a, accion = 'Ver' }) {
  return (
    <div className={`alerta alerta-${gravedad}`}>
      <span className="alerta-icono" aria-hidden="true">
        <Icono nombre={icono} tamano={20} />
      </span>
      <div className="alerta-texto">
        <span className="alerta-titulo">
          <strong>{titulo}</strong>
          {gravedad !== 'info' && (
            <span className="alerta-etiqueta">
              <IconoEstado estado={gravedad} tamano={12} />
              {etiqueta ?? ETIQUETA[gravedad]}
            </span>
          )}
        </span>
        {texto && <span className="alerta-detalle">{texto}</span>}
      </div>
      {cifra != null && (
        <span className="alerta-cifra">
          <strong>{cifra}</strong>
          {unidad && <small>{unidad}</small>}
        </span>
      )}
      {a && (
        <Link to={a} className="alerta-accion">
          {accion} <span aria-hidden="true">→</span>
        </Link>
      )}
    </div>
  );
}
