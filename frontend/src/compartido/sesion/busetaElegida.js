import { elegirBusetaApi } from '../api.js';

// La buseta que está viendo un propietario (puede tener varias). Se recuerda en
// el celular y se puede elegir desde la dirección (?buseta=, la usan los avisos).
const CLAVE = 'busetaElegida';

export function busetaInicial(usuario, buscar) {
  const ids = (usuario.busetas ?? []).map((b) => b.id);
  const deDireccion = Number(new URLSearchParams(buscar).get('buseta'));
  let guardada = null;
  try {
    guardada = Number(localStorage.getItem(CLAVE));
  } catch {
    // sin almacenamiento: se usa la primera
  }
  return [deDireccion, guardada].find((id) => ids.includes(id)) ?? ids[0] ?? null;
}

export function recordarBuseta(id) {
  elegirBusetaApi(id);
  try {
    if (id) localStorage.setItem(CLAVE, String(id));
  } catch {
    // no pasa nada si no se puede guardar
  }
}
