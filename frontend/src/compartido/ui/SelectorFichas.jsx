import './fichas.css';

// Opciones en fichas que se corren de lado (en vez de un desplegable): se ve todo
// de una y se cambia con un toque. `opciones`: [{ valor, texto, detalle? }].
// Con `vacio`, la primera ficha es la opción sin valor (null), ej. "Toda la flota".
export function SelectorFichas({ etiqueta, valor, alCambiar, opciones, vacio }) {
  const todas = vacio !== undefined ? [{ valor: null, texto: vacio }, ...opciones] : opciones;
  return (
    <div className="fichas" role="radiogroup" aria-label={etiqueta}>
      {todas.map((o) => (
        <button
          key={o.valor ?? 'vacio'}
          type="button"
          role="radio"
          aria-checked={valor === o.valor}
          className={valor === o.valor ? 'ficha ficha-activa' : 'ficha'}
          onClick={() => alCambiar(o.valor)}
        >
          <strong>{o.texto}</strong>
          {o.detalle && <small>{o.detalle}</small>}
        </button>
      ))}
    </div>
  );
}
