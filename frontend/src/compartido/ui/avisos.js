// Avisos de la app y la ventana de confirmar (ver Avisos.jsx, que los muestra).
//
//   avisar('Guardado')                          → "Guardado ✓" unos segundos
//   avisar('No se guardó', { tipo: 'error' })
//   await confirmar({ titulo, texto, aceptar: 'Quitar', peligro: true }) → true | false
//   borrarConDeshacer({ texto, accion, alOcultar, alMostrar, alHecho })
//     esconde de una vez, muestra "Deshacer" 6 s y solo entonces borra de verdad.

const oyentes = new Set();
let siguiente = 1;
const emitir = (evento) => oyentes.forEach((o) => o(evento));

export function avisar(texto, { tipo = 'ok', accion = null, duracion = 3500 } = {}) {
  const id = siguiente++;
  emitir({ tipo: 'aviso', aviso: { id, texto, clase: tipo, accion, duracion } });
  return id;
}

export const quitarAviso = (id) => emitir({ tipo: 'quitar', id });

export function confirmar({ titulo = '¿Seguro?', texto = '', aceptar = 'Aceptar', cancelar = 'Cancelar', peligro = false } = {}) {
  return new Promise((resolver) => emitir({ tipo: 'confirmar', pregunta: { titulo, texto, aceptar, cancelar, peligro, resolver } }));
}

const DESHACER_MS = 6000;

export function borrarConDeshacer({ texto, accion, alOcultar = () => {}, alMostrar = () => {}, alHecho = () => {} }) {
  let deshecho = false;
  alOcultar();
  const id = avisar(texto, {
    duracion: DESHACER_MS,
    accion: {
      texto: 'Deshacer',
      alTocar: () => {
        deshecho = true;
        alMostrar();
      },
    },
  });
  setTimeout(async () => {
    if (deshecho) return;
    try {
      alHecho(await accion());
    } catch (err) {
      alMostrar();
      avisar(err.message || 'No se pudo borrar', { tipo: 'error' });
    }
    quitarAviso(id);
  }, DESHACER_MS);
}

export function suscribir(oyente) {
  oyentes.add(oyente);
  return () => oyentes.delete(oyente);
}
