import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { api } from '../api.js';
import { Icono } from '../ui/Iconos.jsx';
import { fecha, pesos } from '../utilidades/formato.js';

const normal = (t) =>
  String(t ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

// Buscador del admin (lupa o Ctrl+K): busetas (número, placa, conductor, dueño),
// usuarios, facturas (por descripción) y las páginas del menú. Enter abre el
// primero; ↑ ↓ para moverse.
export function Buscador({ menu, base, ancho = false }) {
  const navegar = useNavigate();
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState('');
  const [datos, setDatos] = useState(null);
  const [facturas, setFacturas] = useState([]);
  const [elegido, setElegido] = useState(0);
  const dialogo = useRef(null);

  useEffect(() => {
    const atajo = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setAbierto(true);
      }
    };
    window.addEventListener('keydown', atajo);
    return () => window.removeEventListener('keydown', atajo);
  }, []);

  useEffect(() => {
    const d = dialogo.current;
    if (abierto && d && !d.open) d.showModal();
    if (!abierto && d?.open) d.close();
    if (abierto && !datos) {
      Promise.all([api('/busetas'), api('/conductores')])
        .then(([b, c]) => setDatos({ busetas: b.busetas, usuarios: c.conductores }))
        .catch(() => setDatos({ busetas: [], usuarios: [] }));
    }
  }, [abierto, datos]);

  // Facturas: en el servidor, cuando se deja de escribir.
  useEffect(() => {
    const q = texto.trim();
    if (q.length < 2) return undefined;
    const espera = setTimeout(() => {
      api(`/facturas/buscar?q=${encodeURIComponent(q)}`)
        .then((r) => setFacturas(r.facturas))
        .catch(() => setFacturas([]));
    }, 250);
    return () => clearTimeout(espera);
  }, [texto]);

  const q = normal(texto.trim());
  const resultados = [];
  if (q) {
    for (const g of menu)
      for (const m of g.modulos)
        if (m.Pagina && normal(m.titulo).includes(q))
          resultados.push({ clave: `p-${m.id}`, tipo: 'Página', icono: m.icono, titulo: m.titulo, a: m.ruta ? `${base}/${m.ruta}` : base });
    for (const b of datos?.busetas ?? [])
      if ([b.numeroInterno, b.placa, b.conductor?.nombre, b.propietario?.nombre].some((v) => normal(v).includes(q)))
        resultados.push({
          clave: `b-${b.id}`,
          tipo: 'Buseta',
          icono: 'buseta',
          titulo: `${b.numeroInterno} · ${b.placa}`,
          detalle: [b.conductor?.nombre, b.propietario && `dueño: ${b.propietario.nombre}`].filter(Boolean).join(' · '),
          a: `${base}/busetas/${b.id}`,
        });
    for (const u of datos?.usuarios ?? [])
      if ([u.nombre, u.usuario, u.cedula, u.telefono].some((v) => normal(v).includes(q)))
        resultados.push({
          clave: `u-${u.id}`,
          tipo: 'Usuario',
          icono: 'persona',
          titulo: u.nombre,
          detalle: `${u.usuario}${u.busetaNumeroInterno ? ` · maneja la ${u.busetaNumeroInterno}` : ''}`,
          a: `${base}/conductores`,
        });
    if (q.length >= 2)
      for (const f of facturas)
        resultados.push({
          clave: `f-${f.id}`,
          tipo: 'Factura',
          icono: 'factura',
          titulo: f.descripcion,
          detalle: `${f.numeroInterno} · ${fecha(f.fecha)} · ${pesos(f.precio)}`,
          a: `${base}/facturas`,
        });
  }
  const lista = resultados.slice(0, 12);

  function cerrar() {
    setAbierto(false);
    setTexto('');
    setFacturas([]);
    setElegido(0);
  }
  function ir(r) {
    cerrar();
    navegar(r.a);
  }

  return (
    <>
      {ancho ? (
        <button type="button" className="buscador-barra" onClick={() => setAbierto(true)}>
          <Icono nombre="buscar" tamano={18} />
          <span>Buscar…</span>
          <kbd>Ctrl K</kbd>
        </button>
      ) : (
        <button type="button" className="campana" onClick={() => setAbierto(true)} aria-label="Buscar (Ctrl+K)" title="Buscar (Ctrl+K)">
          <Icono nombre="buscar" tamano={20} />
        </button>
      )}
      <dialog ref={dialogo} className="buscador" onClose={cerrar} onCancel={cerrar}>
        {abierto && (
          <>
            <div className="buscador-entrada">
              <Icono nombre="buscar" tamano={20} />
              <input
                autoFocus
                value={texto}
                placeholder="Buscar buseta, placa, conductor, factura o página…"
                aria-label="Buscar"
                onChange={(e) => {
                  setTexto(e.target.value);
                  setElegido(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setElegido((i) => Math.min(i + 1, lista.length - 1));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setElegido((i) => Math.max(i - 1, 0));
                  } else if (e.key === 'Enter' && lista[elegido]) {
                    e.preventDefault();
                    ir(lista[elegido]);
                  }
                }}
              />
              <kbd>Esc</kbd>
            </div>
            {q && lista.length === 0 && <p className="buscador-vacio">Nada con “{texto.trim()}”.</p>}
            {!q && <p className="buscador-vacio">Escribe un número interno, una placa, un nombre o lo que dice una factura.</p>}
            <ul className="buscador-lista">
              {lista.map((r, i) => (
                <li key={r.clave}>
                  <button type="button" className={i === elegido ? 'activo' : undefined} onMouseEnter={() => setElegido(i)} onClick={() => ir(r)}>
                    <span className="buscador-icono" aria-hidden="true">
                      <Icono nombre={r.icono} tamano={16} />
                    </span>
                    <span className="buscador-texto">
                      <strong>{r.titulo}</strong>
                      {r.detalle && <small>{r.detalle}</small>}
                    </span>
                    <span className="buscador-tipo">{r.tipo}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </dialog>
    </>
  );
}
