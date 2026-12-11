import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../../compartido/api.js';
import { avisar } from '../../compartido/ui/avisos.js';
import { CampoFecha, CampoPesos, CampoSeleccion, CampoTexto } from '../../compartido/ui/Campos.jsx';
import { Icono } from '../../compartido/ui/Iconos.jsx';
import { hoyBogota } from '../../compartido/utilidades/formato.js';
import { comprimirImagen } from '../../compartido/utilidades/imagenes.js';
import { useEnvio } from '../../compartido/utilidades/useEnvio.js';
import { CATEGORIAS } from './categorias.js';

const ICONO_CATEGORIA = { mantenimiento: 'herramienta', acpm: 'combustible', peaje: 'peaje', salida: 'flecha', otro: 'factura' };

// Lo que más se escribe en cada categoría, para tocar y no escribir.
const SUGERIDAS = {
  mantenimiento: ['Cambio de aceite', 'Filtro de aire', 'Pastillas de freno', 'Llanta', 'Alineación y balanceo'],
  acpm: ['Tanqueada', 'ACPM La Guaca'],
  peaje: ['Peaje Cerritos', 'Peaje Circasia'],
  salida: ['Salida terminal'],
  otro: ['Lavada', 'Parqueadero'],
};

// Registrar una factura: la foto primero (en el celular abre la cámara), la
// categoría en fichas, la descripción (con sugerencias), el precio y la fecha.
// "Guardar y registrar otra" deja el formulario abierto. `recientes`: las
// descripciones que más se han usado, por categoría (van primero en las sugerencias).
// `busetas`: solo para el admin (elige de qué buseta es).
export function FormularioFactura({ busetas = null, busetaInicial = null, recientes = {}, alGuardar }) {
  const vacio = (base = {}) => ({
    fecha: base.fecha ?? hoyBogota(),
    categoria: base.categoria ?? 'mantenimiento',
    descripcion: '',
    precio: null,
    busetaId: base.busetaId ?? busetaInicial,
  });
  const [datos, setDatos] = useState(() => vacio());
  const [foto, setFoto] = useState(null);
  const [tocados, setTocados] = useState({});
  const entrada = useRef(null);
  const { enviando, error, campos, enviar } = useEnvio();
  const cambiar = (campo) => (valor) => setDatos((d) => ({ ...d, [campo]: valor }));

  // Vista previa de la foto elegida (y se libera al cambiarla).
  const vista = useMemo(() => (foto ? URL.createObjectURL(foto) : null), [foto]);
  useEffect(() => () => vista && URL.revokeObjectURL(vista), [vista]);

  // Validación mientras se escribe (después de salir del campo).
  const local = {
    descripcion: !datos.descripcion.trim() ? 'Escribe qué se pagó' : null,
    precio: !datos.precio ? 'Escribe el precio' : null,
    busetaId: busetas && !datos.busetaId ? 'Elige la buseta' : null,
  };
  const errorDe = (c) => campos[c] ?? (tocados[c] ? local[c] : null);
  const tocar = (c) => () => setTocados((t) => ({ ...t, [c]: true }));

  const sugerencias = [...new Set([...(recientes[datos.categoria] ?? []), ...(SUGERIDAS[datos.categoria] ?? [])])]
    .filter((s) => s.toLowerCase() !== datos.descripcion.trim().toLowerCase())
    .slice(0, 6);

  async function guardar(otra) {
    setTocados({ descripcion: true, precio: true, busetaId: true });
    if (Object.values(local).some(Boolean)) return;
    const r = await enviar(async () => {
      const { factura } = await api('/facturas', { method: 'POST', cuerpo: datos });
      if (!foto) return factura;
      // Si la foto falla, la factura ya quedó (no se debe guardar dos veces): se
      // avisa y la foto se agrega desde la lista.
      try {
        return (await api(`/facturas/${factura.id}/foto`, { method: 'PUT', cuerpo: await comprimirImagen(foto) })).factura;
      } catch (err) {
        return { ...factura, errorFoto: `La factura quedó guardada, pero la foto no se pudo subir (${err.message}). Agrégala desde la lista.` };
      }
    });
    if (!r) return;
    if (r.errorFoto) avisar(r.errorFoto, { tipo: 'error' });
    else avisar(`Factura "${r.descripcion}" guardada`);
    if (otra) {
      // Queda lista la siguiente: misma fecha, categoría y buseta.
      setDatos(vacio(datos));
      setFoto(null);
      setTocados({});
    }
    alGuardar(r, { otra });
  }

  return (
    <form
      className="formulario ff"
      onSubmit={(e) => {
        e.preventDefault();
        guardar(false);
      }}
      noValidate
    >
      {error && !Object.keys(campos).length && <p className="error">{error}</p>}

      <div className={vista ? 'ff-foto con-foto' : 'ff-foto'}>
        <input
          ref={entrada}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={(e) => setFoto(e.target.files?.[0] ?? null)}
        />
        {vista ? (
          <>
            <img src={vista} alt="Foto de la factura" />
            <span className="ff-foto-acciones">
              <button type="button" className="boton-secundario-oscuro" onClick={() => entrada.current.click()}>
                Cambiar
              </button>
              <button
                type="button"
                className="boton-secundario-oscuro"
                onClick={() => setFoto(null)}
              >
                Quitar
              </button>
            </span>
          </>
        ) : (
          <button type="button" className="ff-foto-boton" onClick={() => entrada.current.click()}>
            <Icono nombre="camara" tamano={28} />
            <strong>Tomar o elegir la foto</strong>
            <small>Opcional, pero sirve de soporte</small>
          </button>
        )}
      </div>

      {busetas && (
        <CampoSeleccion
          etiqueta="Buseta"
          valor={datos.busetaId}
          alCambiar={(v) => {
            cambiar('busetaId')(v);
            tocar('busetaId')();
          }}
          error={errorDe('busetaId')}
          vacio="Elige la buseta"
          opciones={busetas.map((b) => ({ valor: b.id, texto: `${b.numeroInterno} · ${b.placa}` }))}
        />
      )}

      <fieldset className="ff-categorias">
        <legend>Categoría</legend>
        <div>
          {Object.entries(CATEGORIAS).map(([clave, nombre]) => (
            <label key={clave} className={datos.categoria === clave ? 'ff-categoria activo' : 'ff-categoria'}>
              <input
                type="radio"
                name="categoria"
                value={clave}
                checked={datos.categoria === clave}
                onChange={() => cambiar('categoria')(clave)}
              />
              <Icono nombre={ICONO_CATEGORIA[clave]} tamano={18} />
              {nombre}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <CampoTexto
          etiqueta="¿Qué se pagó?"
          valor={datos.descripcion}
          alCambiar={cambiar('descripcion')}
          onBlur={tocar('descripcion')}
          error={errorDe('descripcion')}
          placeholder="Ej: pastillas de freno"
          maxLength={200}
        />
        {sugerencias.length > 0 && (
          <div className="ff-sugerencias" aria-label="Sugerencias">
            {sugerencias.map((s) => (
              <button key={s} type="button" onClick={() => cambiar('descripcion')(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="fila">
        <CampoPesos
          etiqueta="Precio"
          valor={datos.precio}
          alCambiar={cambiar('precio')}
          onBlur={tocar('precio')}
          error={errorDe('precio')}
        />
        <CampoFecha etiqueta="Fecha" max={hoyBogota()} valor={datos.fecha} alCambiar={cambiar('fecha')} error={campos.fecha} />
      </div>

      <div className="ff-acciones">
        <button type="submit" className="boton-principal" disabled={enviando}>
          {enviando ? 'Guardando…' : 'Guardar factura'}
        </button>
        <button type="button" className="boton-secundario-oscuro" disabled={enviando} onClick={() => guardar(true)}>
          Guardar y registrar otra
        </button>
      </div>
    </form>
  );
}
