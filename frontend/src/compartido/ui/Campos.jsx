import { useState } from 'react';
import { Icono } from './Iconos.jsx';

// Campos de formulario con etiqueta y mensaje de error debajo.

export function Campo({ etiqueta, error, ayuda, children }) {
  return (
    <label className={error ? 'campo campo-con-error' : 'campo'}>
      <span>{etiqueta}</span>
      {children}
      {error ? <small className="error">{error}</small> : ayuda && <small className="ayuda">{ayuda}</small>}
    </label>
  );
}

export function CampoTexto({ etiqueta, error, ayuda, valor, alCambiar, ...props }) {
  return (
    <Campo etiqueta={etiqueta} error={error} ayuda={ayuda}>
      <input value={valor ?? ''} onChange={(e) => alCambiar(e.target.value)} aria-invalid={Boolean(error)} {...props} />
    </Campo>
  );
}

// Contraseña con un ojo para verla mientras se escribe y aviso de mayúsculas activadas.
export function CampoPassword({ etiqueta, error, ayuda, valor, alCambiar, ...props }) {
  const [visible, setVisible] = useState(false);
  const [mayusculas, setMayusculas] = useState(false);
  const revisarMayusculas = (e) => setMayusculas(e.getModifierState?.('CapsLock') ?? false);

  return (
    <Campo etiqueta={etiqueta} error={error} ayuda={ayuda}>
      <div className="entrada-password">
        <input
          type={visible ? 'text' : 'password'}
          value={valor ?? ''}
          onChange={(e) => alCambiar(e.target.value)}
          onKeyDown={revisarMayusculas}
          onKeyUp={revisarMayusculas}
          onBlur={() => setMayusculas(false)}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={Boolean(error)}
          {...props}
        />
        <button
          type="button"
          className="boton-ojo"
          onClick={() => setVisible((v) => !v)}
          onMouseDown={(e) => e.preventDefault()} // no quita el foco del campo (el teclado sigue abierto)
          aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          aria-pressed={visible}
        >
          <Icono nombre={visible ? 'ojoTachado' : 'ojo'} />
        </button>
      </div>
      {mayusculas && (
        <small className="aviso-mayusculas">
          <Icono nombre="mayusculas" tamano={14} /> Mayúsculas activadas
        </small>
      )}
    </Campo>
  );
}

// Valor en pesos: muestra separadores de miles y guarda un número (o null si está vacío).
export function CampoPesos({ etiqueta, error, ayuda, valor, alCambiar, ...props }) {
  const texto = valor == null ? '' : valor.toLocaleString('es-CO');
  return (
    <Campo etiqueta={etiqueta} error={error} ayuda={ayuda}>
      <div className="entrada-pesos">
        <span>$</span>
        <input
          inputMode="numeric"
          value={texto}
          onChange={(e) => {
            const digitos = e.target.value.replace(/\D/g, '');
            alCambiar(digitos ? Number(digitos) : null);
          }}
          aria-invalid={Boolean(error)}
          {...props}
        />
      </div>
    </Campo>
  );
}

export function CampoSeleccion({ etiqueta, error, ayuda, valor, alCambiar, opciones, vacio, ...props }) {
  return (
    <Campo etiqueta={etiqueta} error={error} ayuda={ayuda}>
      <select
        value={valor ?? ''}
        onChange={(e) => alCambiar(e.target.value === '' ? null : Number(e.target.value))}
        aria-invalid={Boolean(error)}
        {...props}
      >
        {vacio !== undefined && <option value="">{vacio}</option>}
        {opciones.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.texto}
          </option>
        ))}
      </select>
    </Campo>
  );
}

export function Interruptor({ etiqueta, valor, alCambiar }) {
  return (
    <label className="interruptor">
      <input type="checkbox" checked={valor} onChange={(e) => alCambiar(e.target.checked)} />
      <span>{etiqueta}</span>
    </label>
  );
}

// Fecha con botones rápidos ("Hoy", "Ayer", "+1 año") para no abrir el calendario.
// `rapidos`: cuáles mostrar. +1 año corre un año la fecha que haya (o desde hoy).
export function CampoFecha({ etiqueta, error, ayuda, valor, alCambiar, rapidos = ['hoy', 'ayer'], min, max, ...props }) {
  const hoy = hoyLocal();
  const opciones = {
    hoy: { texto: 'Hoy', fecha: () => hoy },
    ayer: { texto: 'Ayer', fecha: () => sumarDias(hoy, -1) },
    anio: { texto: '+1 año', fecha: () => sumarAnio(valor || hoy) },
  };
  return (
    <Campo etiqueta={etiqueta} error={error} ayuda={ayuda}>
      <div className="campo-fecha">
        <input type="date" value={valor ?? ''} min={min} max={max} onChange={(e) => alCambiar(e.target.value)} aria-invalid={Boolean(error)} {...props} />
        <span className="campo-fecha-rapidos">
          {rapidos.map((r) => {
            const f = opciones[r].fecha();
            const fuera = (max && f > max) || (min && f < min);
            return (
              <button key={r} type="button" disabled={fuera} className={valor === f ? 'activo' : undefined} onClick={() => alCambiar(f)}>
                {opciones[r].texto}
              </button>
            );
          })}
        </span>
      </div>
    </Campo>
  );
}

// Hoy en Bogotá 'YYYY-MM-DD' (como hoyBogota de formato.js, sin importarlo aquí).
function hoyLocal() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());
}
function sumarDias(iso, n) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function sumarAnio(iso) {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(a + 1, m - 1, m === 2 && d === 29 ? 28 : d)).toISOString().slice(0, 10);
}
