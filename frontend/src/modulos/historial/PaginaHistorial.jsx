import { useState } from 'react';
import { Esqueleto } from '../../compartido/ui/Avisos.jsx';
import { CampoSeleccion } from '../../compartido/ui/Campos.jsx';
import { Icono } from '../../compartido/ui/Iconos.jsx';
import { useDatos } from '../../compartido/utilidades/useDatos.js';
import './historial.css';

const TIPOS = {
  producido: { texto: 'Producido', icono: 'dinero' },
  gastos_fijos: { texto: 'Gastos fijos', icono: 'dinero' },
  tarifas: { texto: 'Tarifas', icono: 'peaje' },
  busetas: { texto: 'Busetas', icono: 'buseta' },
  usuarios: { texto: 'Usuarios', icono: 'persona' },
  mensualidades: { texto: 'Mensualidades', icono: 'calendario' },
  facturas: { texto: 'Facturas', icono: 'factura' },
  mantenimiento: { texto: 'Mantenimiento', icono: 'herramienta' },
  colpass: { texto: 'Colpass', icono: 'peaje' },
  errores: { texto: 'Errores', icono: 'alerta' },
};
const PERIODOS = [
  { valor: 7, texto: 'Últimos 7 días' },
  { valor: 30, texto: 'Últimos 30 días' },
  { valor: 90, texto: 'Últimos 90 días' },
];
const dia = new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Bogota' });
const hora = new Intl.DateTimeFormat('es-CO', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Bogota' });
const claveDia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' });
const mayuscula = (t) => t.replace(/^./, (l) => l.toUpperCase());

// Historial de cambios (admin): quién cambió qué y cuándo, agrupado por día, con
// filtros por buseta, persona, tipo y período. Lo anota solo el servidor.
export function PaginaHistorial() {
  const [filtro, setFiltro] = useState({ dias: 30, busetaId: null, usuarioId: null, entidad: null });
  const busetas = useDatos('/busetas').datos?.busetas ?? [];
  const usuarios = useDatos('/conductores').datos?.conductores ?? [];
  const parametros = new URLSearchParams(Object.entries(filtro).filter(([, v]) => v != null).map(([k, v]) => [k, String(v)]));
  const { datos, error, cargando } = useDatos(`/historial?${parametros}`);
  const [abierto, setAbierto] = useState(null);
  const cambiar = (campo) => (v) => setFiltro((f) => ({ ...f, [campo]: v }));

  const grupos = [];
  for (const c of datos?.cambios ?? []) {
    const clave = claveDia.format(new Date(c.creadoEn));
    const grupo = grupos.find((g) => g.clave === clave) ?? grupos[grupos.push({ clave, fecha: new Date(c.creadoEn), cambios: [] }) - 1];
    grupo.cambios.push(c);
  }

  return (
    <>
      <div className="titulo-pagina">
        <div>
          <h1>Historial</h1>
          <p className="subtitulo">Quién cambió qué y cuándo: producido, documentos, pagos, usuarios y más.</p>
        </div>
      </div>

      <div className="hist-filtros">
        <CampoSeleccion
          etiqueta="Período"
          valor={filtro.dias}
          alCambiar={cambiar('dias')}
          opciones={PERIODOS}
        />
        <CampoSeleccion
          etiqueta="Buseta"
          valor={filtro.busetaId}
          alCambiar={cambiar('busetaId')}
          vacio="Todas"
          opciones={busetas.map((b) => ({ valor: b.id, texto: `${b.numeroInterno} · ${b.placa}` }))}
        />
        <CampoSeleccion
          etiqueta="Quién"
          valor={filtro.usuarioId}
          alCambiar={cambiar('usuarioId')}
          vacio="Todos"
          opciones={usuarios.map((u) => ({ valor: u.id, texto: u.nombre }))}
        />
        <label className="campo">
          <span>Tipo</span>
          <select value={filtro.entidad ?? ''} onChange={(e) => cambiar('entidad')(e.target.value || null)}>
            <option value="">Todos</option>
            {Object.entries(TIPOS).map(([clave, { texto }]) => (
              <option key={clave} value={clave}>
                {texto}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error && <p className="error">{error}</p>}
      {cargando && !datos && <Esqueleto lineas={6} />}
      {datos && grupos.length === 0 && <p className="vacio">No hay cambios con estos filtros.</p>}

      {grupos.map((g) => (
        <section key={g.clave} className="hist-dia" aria-label={dia.format(g.fecha)}>
          <h2>{mayuscula(dia.format(g.fecha))}</h2>
          <ol>
            {g.cambios.map((c) => {
              const tipo = TIPOS[c.entidad] ?? { texto: c.entidad, icono: 'campana' };
              const conDetalle = c.detalle && Object.keys(c.detalle).length > 0;
              return (
                <li key={c.id} className="hist-cambio">
                  <span className="hist-hora">{hora.format(new Date(c.creadoEn))}</span>
                  <span className="hist-icono" aria-hidden="true">
                    <Icono nombre={tipo.icono} tamano={16} />
                  </span>
                  <div className="hist-cuerpo">
                    <p className="hist-resumen">{c.resumen}</p>
                    <p className="hist-quien">
                      {c.usuario ?? 'Alguien'}
                      {c.rol && c.rol !== 'admin' && <span> · {c.rol === 'propietario' ? 'propietario' : 'conductor'}</span>}
                      {c.numeroInterno && <span className="hist-buseta">{c.numeroInterno}</span>}
                      <span className="hist-tipo">{tipo.texto}</span>
                    </p>
                    {conDetalle && (
                      <>
                        <button type="button" className="boton-enlace hist-ver" onClick={() => setAbierto(abierto === c.id ? null : c.id)}>
                          {abierto === c.id ? 'Ocultar detalle' : 'Ver detalle'}
                        </button>
                        {abierto === c.id && (
                          <dl className="hist-detalle">
                            {Object.entries(c.detalle).map(([k, v]) => (
                              <div key={k}>
                                <dt>{k}</dt>
                                <dd>{typeof v === 'object' ? JSON.stringify(v) : String(v)}</dd>
                              </div>
                            ))}
                          </dl>
                        )}
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
      {datos?.cambios.length === 400 && <p className="ayuda">Se muestran los 400 cambios más recientes: usa los filtros para ver más.</p>}
    </>
  );
}
