import { useEffect, useRef, useState } from 'react';
import { suscribir } from './avisos.js';
import { Icono, IconoEstado } from './Iconos.jsx';

// Avisos de la app (abajo de la pantalla) y la ventana de confirmar, sin el
// window.alert / window.confirm del navegador. Se usan desde cualquier lado con
// las funciones de abajo; <CapaAvisos /> va una sola vez (en App).
//
//   avisar('Guardado')                          → "Guardado ✓" unos segundos
//   avisar('No se guardó', { tipo: 'error' })
//   await confirmar({ titulo, texto, aceptar: 'Quitar', peligro: true }) → true | false
//   borrarConDeshacer({ texto, accion, alOcultar, alMostrar, alHecho })
//     esconde de una vez, muestra "Deshacer" 6 s y solo entonces borra de verdad.

export function CapaAvisos() {
  const [avisos, setAvisos] = useState([]);
  const [pregunta, setPregunta] = useState(null);
  const dialogo = useRef(null);

  useEffect(() => {
    const oyente = (e) => {
      if (e.tipo === 'aviso') {
        setAvisos((l) => [...l.slice(-2), e.aviso]);
        setTimeout(() => setAvisos((l) => l.filter((a) => a.id !== e.aviso.id)), e.aviso.duracion);
      }
      if (e.tipo === 'quitar') setAvisos((l) => l.filter((a) => a.id !== e.id));
      if (e.tipo === 'confirmar') setPregunta(e.pregunta);
    };
    return suscribir(oyente);
  }, []);

  useEffect(() => {
    const d = dialogo.current;
    if (pregunta && d && !d.open) d.showModal();
  }, [pregunta]);

  function responder(si) {
    pregunta?.resolver(si);
    setPregunta(null);
    if (dialogo.current?.open) dialogo.current.close();
  }

  return (
    <>
      <div className="avisos-capa" aria-live="polite">
        {avisos.map((a) => (
          <div key={a.id} className={`aviso-flotante aviso-flotante-${a.clase}`} role={a.clase === 'error' ? 'alert' : 'status'}>
            <IconoEstado estado={a.clase === 'error' ? 'vencido' : 'bien'} tamano={16} />
            <span>{a.texto}</span>
            {a.accion && (
              <button
                type="button"
                onClick={() => {
                  a.accion.alTocar();
                  setAvisos((l) => l.filter((x) => x.id !== a.id));
                }}
              >
                {a.accion.texto}
              </button>
            )}
          </div>
        ))}
      </div>

      <dialog ref={dialogo} className="confirmar" onCancel={() => responder(false)}>
        {pregunta && (
          <div className="confirmar-cuerpo">
            <span className={pregunta.peligro ? 'confirmar-icono peligro' : 'confirmar-icono'} aria-hidden="true">
              <Icono nombre={pregunta.peligro ? 'alerta' : 'pregunta'} tamano={22} />
            </span>
            <h2>{pregunta.titulo}</h2>
            {pregunta.texto && <p>{pregunta.texto}</p>}
            <div className="confirmar-acciones">
              <button type="button" className="boton-secundario-oscuro" onClick={() => responder(false)}>
                {pregunta.cancelar}
              </button>
              <button
                type="button"
                className={pregunta.peligro ? 'boton-principal boton-peligro' : 'boton-principal'}
                onClick={() => responder(true)}
                autoFocus
              >
                {pregunta.aceptar}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}

// Cuadros grises con la forma de lo que va a aparecer (en vez de "Cargando…").
export function Esqueleto({ lineas = 3, alto = 18, tarjetas = 0 }) {
  return (
    <div className="esqueleto" aria-busy="true" aria-label="Cargando">
      {tarjetas > 0 ? (
        <div className="esqueleto-tarjetas">
          {Array.from({ length: tarjetas }, (_, i) => (
            <span key={i} className="esqueleto-tarjeta" />
          ))}
        </div>
      ) : (
        Array.from({ length: lineas }, (_, i) => (
          <span key={i} className="esqueleto-linea" style={{ height: alto, width: `${100 - ((i * 17) % 45)}%` }} />
        ))
      )}
    </div>
  );
}
