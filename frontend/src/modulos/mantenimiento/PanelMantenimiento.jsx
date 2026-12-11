import { useState } from 'react';
import { api } from '../../compartido/api.js';
import { useSesion } from '../../compartido/sesion/contexto.js';
import { Dialogo } from '../../compartido/ui/Dialogo.jsx';
import { Icono, IconoEstado } from '../../compartido/ui/Iconos.jsx';
import { fecha, kilometros, nombreMes } from '../../compartido/utilidades/formato.js';
import { useDatos } from '../../compartido/utilidades/useDatos.js';
import { useEnvio } from '../../compartido/utilidades/useEnvio.js';
import { EstadoMantenimiento } from './EstadoMantenimiento.jsx';
import { FormularioKilometraje } from './FormularioKilometraje.jsx';
import { FormularioMantenimiento } from './FormularioMantenimiento.jsx';
import { requiereAtencion, textoEstado } from './proximo.js';
import './mantenimiento.css';
import { avisar, borrarConDeshacer } from '../../compartido/ui/avisos.js';
import { Esqueleto } from '../../compartido/ui/Avisos.jsx';

// Kilometraje, estado de cada mantenimiento e historial de una buseta.
// Lo usan el conductor (Mi buseta) y el admin (hoja de vida). Los permisos los
// decide el backend: cada registro trae `editable`.
export function PanelMantenimiento({ busetaId, resumido = false }) {
  const ruta = `/mantenimiento/${busetaId}`;
  const consulta = useDatos(ruta);
  // Cada cambio devuelve la hoja completa: se muestra sin volver a pedirla.
  const [actualizada, setActualizada] = useState(null);
  const hoja = actualizada?.ruta === ruta ? actualizada.hoja : consulta.datos;
  const [dialogo, setDialogo] = useState(null); // { tipo: 'km' } | { tipo: 'registro', inicial }
  const borrado = useEnvio();
  const { usuario } = useSesion();

  const alGuardar = (nueva) => {
    setActualizada({ ruta, hoja: nueva });
    avisar(dialogo?.tipo === 'km' ? 'Kilometraje guardado' : 'Mantenimiento guardado');
    setDialogo(null);
  };

  // Se esconde de una vez y se borra a los segundos, salvo que toque "Deshacer".
  const [ocultos, setOcultos] = useState(() => new Set());
  function borrar(que, id, texto) {
    const con = (si) => setOcultos((s) => { const n = new Set(s); if (si) n.add(`${que}-${id}`); else n.delete(`${que}-${id}`); return n; });
    borrarConDeshacer({
      texto,
      alOcultar: () => con(true),
      alMostrar: () => con(false),
      accion: () => api(`${ruta}/${que}/${id}`, { method: 'DELETE' }),
      alHecho: (nueva) => setActualizada({ ruta, hoja: nueva }),
    });
  }

  if (consulta.error) return <p className="error">{consulta.error}</p>;
  if (!hoja) return <Esqueleto lineas={4} />;

  const alertas = hoja.estados.filter(requiereAtencion).sort((a, b) => (b.estado === 'vencido') - (a.estado === 'vencido'));
  const nuevoRegistro = (tipo) => setDialogo({ tipo: 'registro', inicial: { tipo } });
  // Resumido (inicio del conductor): los tipos nunca registrados van en una sola
  // lista corta en vez de una tarjeta cada uno, y las alertas ya se muestran arriba.
  const sinRegistro = resumido ? hoja.estados.filter((e) => e.estado === 'sin_registro') : [];
  const conTarjeta = resumido ? hoja.estados.filter((e) => e.estado !== 'sin_registro') : hoja.estados;

  return (
    <>
      <section className="seccion mant">
        <div className="mant-cabeza">
          <h2>Mantenimiento</h2>
          <div className="mant-acciones">
            <button type="button" className="boton-principal" onClick={() => setDialogo({ tipo: 'km' })}>
              Registrar kilometraje
            </button>
            <button type="button" className="boton-secundario-oscuro" onClick={() => nuevoRegistro(undefined)}>
              + Registrar mantenimiento
            </button>
          </div>
        </div>

        <div className="mant-odometro">
          <span className="mant-odometro-icono" aria-hidden="true">
            <Icono nombre="buseta" tamano={20} />
          </span>
          <div>
            <span className="mant-rotulo">Kilometraje actual</span>
            <strong className="mant-odometro-valor">
              {hoja.kilometraje ? kilometros(hoja.kilometraje.actual) : 'Sin reportar'}
            </strong>
          </div>
          <p className="mant-odometro-detalle">
            {hoja.kilometraje
              ? `Último reporte: ${fecha(hoja.kilometraje.fecha)}`
              : 'Repórtalo al menos una vez por semana para saber cuándo toca cada cambio.'}
          </p>
        </div>

        {!resumido && alertas.length > 0 && (
          <div className="aviso mantenimiento-alerta" role="alert">
            {alertas.map((e) => (
              <p key={e.tipo}>
                <IconoEstado estado={e.estado} /> <strong>{e.nombre}.</strong> {textoEstado(e)}.
              </p>
            ))}
          </div>
        )}

        {conTarjeta.length > 0 && (
          <div className="mant-tipos">
            {conTarjeta.map((e) => (
              <TarjetaTipo key={e.tipo} estado={e} kmActual={hoja.kilometraje?.actual ?? null} alRegistrar={() => nuevoRegistro(e.tipo)} />
            ))}
          </div>
        )}

        {sinRegistro.length > 0 && (
          <div className="mant-sin-registro">
            <p>
              <strong>Sin registro todavía.</strong> Cuando hagas alguno, regístralo para saber cuándo toca el siguiente:
            </p>
            <div className="mant-sin-registro-tipos">
              {sinRegistro.map((e) => (
                <button key={e.tipo} type="button" onClick={() => nuevoRegistro(e.tipo)}>
                  <span aria-hidden="true">+</span> {e.nombre}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="seccion">
        <h2>Historial de mantenimientos</h2>
        {borrado.error && <p className="error">{borrado.error}</p>}
        {hoja.registros.length === 0 ? (
          <p className="vacio">Aún no hay mantenimientos registrados.</p>
        ) : (
          <div className="mant-historial">
            {porMes(hoja.registros.filter((r) => !ocultos.has(`registros-${r.id}`))).map(([mes, registros]) => (
              <section key={mes} className="mant-historial-mes" aria-label={mes}>
                <h3>{mes}</h3>
                <ol>
                  {registros.map((r) => (
                    <li key={r.id} className="mant-evento">
                      <span className="mant-evento-dia">
                        <strong>{Number(r.fecha.slice(8))}</strong>
                        <small>{diaSemana(r.fecha)}</small>
                      </span>
                      <div className="mant-evento-cuerpo">
                        <div className="mant-evento-titulo">
                          <strong>{r.tipoNombre}</strong>
                          <span className="mant-evento-km">{kilometros(r.kilometraje)}</span>
                        </div>
                        {r.observacion && <p className="mant-evento-nota">{r.observacion}</p>}
                        <p className="mant-evento-detalle">
                          Próximo: {textoProximo(r)} · Registró {r.registradoPor.nombre}
                        </p>
                      </div>
                      {r.editable && (
                        <span className="mant-evento-acciones">
                          <button type="button" className="boton-enlace" onClick={() => setDialogo({ tipo: 'registro', inicial: r })}>
                            Editar
                          </button>
                          <button
                            type="button"
                            className="boton-enlace"
                            disabled={borrado.enviando}
                            onClick={() => borrar('registros', r.id, `${r.tipoNombre} del ${fecha(r.fecha)} borrado`)}
                          >
                            Borrar
                          </button>
                        </span>
                      )}
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>
        )}
        {usuario.rol !== 'admin' && (
          <p className="ayuda">
            Lo que registras lo puedes corregir o borrar durante {hoja.diasEdicion} días. Después, pídeselo al
            administrador.
          </p>
        )}

        {hoja.lecturas.length > 0 && (
          <details className="mantenimiento-lecturas">
            <summary>Últimos reportes de kilometraje</summary>
            <ul>
              {hoja.lecturas.filter((l) => !ocultos.has(`kilometraje-${l.id}`)).map((l) => (
                <li key={l.id}>
                  <span className="numero">{fecha(l.fecha)}</span>
                  <strong className="numero">{kilometros(l.kilometraje)}</strong>
                  <span className="detalle">{l.registradoPor.nombre}</span>
                  {l.editable && (
                    <button
                      type="button"
                      className="boton-enlace"
                      disabled={borrado.enviando}
                      onClick={() => borrar('kilometraje', l.id, `Kilometraje del ${fecha(l.fecha)} borrado`)}
                    >
                      Borrar
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <Dialogo abierto={dialogo?.tipo === 'km'} titulo="Registrar kilometraje" alCerrar={() => setDialogo(null)}>
        <FormularioKilometraje busetaId={busetaId} actual={hoja.kilometraje} alGuardar={alGuardar} />
      </Dialogo>

      <Dialogo
        abierto={dialogo?.tipo === 'registro'}
        titulo={dialogo?.inicial?.id ? 'Corregir mantenimiento' : 'Registrar mantenimiento'}
        alCerrar={() => setDialogo(null)}
      >
        {dialogo?.tipo === 'registro' && (
          <FormularioMantenimiento
            busetaId={busetaId}
            tipos={hoja.tipos}
            kmActual={hoja.kilometraje?.actual}
            inicial={dialogo.inicial}
            alGuardar={alGuardar}
          />
        )}
      </Dialogo>
    </>
  );
}

function textoProximo({ proximoKm, proximaFecha }) {
  const partes = [proximoKm != null && kilometros(proximoKm), proximaFecha && fecha(proximaFecha)].filter(Boolean);
  return partes.length ? partes.join(' o ') : 'Sin programar';
}

const semana = new Intl.DateTimeFormat('es-CO', { weekday: 'short', timeZone: 'UTC' });
const diaSemana = (iso) => semana.format(new Date(`${iso}T12:00:00Z`)).replace('.', '');

// Registros agrupados por mes ("Diciembre de 2026"), el más reciente primero.
function porMes(registros) {
  const grupos = new Map();
  for (const r of registros) {
    const mes = nombreMes(Number(r.fecha.slice(0, 4)), Number(r.fecha.slice(5, 7))).replace(/^./, (l) => l.toUpperCase());
    if (!grupos.has(mes)) grupos.set(mes, []);
    grupos.get(mes).push(r);
  }
  return [...grupos];
}

const GRAVEDAD = { vencido: 'critico', pronto: 'advertencia', al_dia: 'bien', sin_registro: 'info' };

// Un tipo de mantenimiento: cuánto falta en grande, la barra de avance desde el
// último cambio, cuándo fue el último y el botón para registrar.
function TarjetaTipo({ estado: e, kmActual, alRegistrar }) {
  const u = e.ultimo;
  const avance =
    u && u.kilometraje != null && u.proximoKm != null && kmActual != null && u.proximoKm > u.kilometraje
      ? Math.min(Math.max((kmActual - u.kilometraje) / (u.proximoKm - u.kilometraje), 0), 1)
      : null;
  let cifra = '—';
  let unidad = '';
  if (e.kmRestantes !== null) {
    cifra = kilometros(Math.abs(e.kmRestantes)).replace(' km', '');
    unidad = e.kmRestantes < 0 ? 'km pasado' : 'km para el cambio';
  } else if (e.dias !== null) {
    cifra = String(Math.abs(e.dias));
    unidad = e.dias < 0 ? 'días vencido' : 'días para el cambio';
  }
  return (
    <article className={`mant-tipo mant-tipo-${GRAVEDAD[e.estado]}`}>
      <div className="mant-tipo-cabeza">
        <h3>{e.nombre}</h3>
        <EstadoMantenimiento estado={e} compacto />
      </div>
      {u ? (
        <>
          <p className="mant-tipo-cifra">
            <strong>{cifra}</strong> <span>{unidad}</span>
          </p>
          {avance !== null && (
            <span className="mant-barra" role="meter" aria-label="Avance hasta el próximo cambio" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(avance * 100)}>
              <span style={{ width: `${avance * 100}%` }} />
            </span>
          )}
          <dl className="mant-tipo-datos">
            <div>
              <dt>Último</dt>
              <dd>
                {fecha(u.fecha)}
                {u.kilometraje != null && ` · ${kilometros(u.kilometraje)}`}
              </dd>
            </div>
            <div>
              <dt>Próximo</dt>
              <dd>{textoProximo(u)}</dd>
            </div>
          </dl>
        </>
      ) : (
        <p className="mant-tipo-datos">Todavía no se ha registrado.</p>
      )}
      <button type="button" className="boton-enlace mant-tipo-registrar" onClick={alRegistrar}>
        Registrar {e.nombre.toLowerCase()}
      </button>
    </article>
  );
}
