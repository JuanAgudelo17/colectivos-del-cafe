import { useState } from 'react';
import { api } from '../../compartido/api.js';
import { CampoSeleccion, CampoTexto, Interruptor } from '../../compartido/ui/Campos.jsx';
import { useDatos } from '../../compartido/utilidades/useDatos.js';
import { avisar } from '../../compartido/ui/avisos.js';
import { useEnvio } from '../../compartido/utilidades/useEnvio.js';
import { TIPOS, tipoDe } from './tipos.js';

export function FormularioConductor({ inicial, alGuardar }) {
  const [conductor, setConductor] = useState({
    ...inicial,
    rol: inicial.rol ?? 'conductor',
    tambienPropietario: inicial.tambienPropietario ?? false,
    cedula: inicial.cedula ?? '',
    telefono: inicial.telefono ?? '',
  });
  const { enviando, error, campos, enviar } = useEnvio();
  const cambiar = (campo) => (valor) => setConductor((c) => ({ ...c, [campo]: valor }));
  const esNuevo = !inicial.id;

  // Busetas que se le pueden asignar: activas y libres (o la que ya tiene).
  const busetas = useDatos('/busetas').datos?.busetas;
  const opcionesBuseta = (busetas ?? [])
    .filter((b) => b.activo && (!b.conductor || b.conductor.id === inicial.id))
    .map((b) => ({ valor: b.id, texto: `${b.numeroInterno} · ${b.placa}` }));

  // Validación mientras se escribe (al salir de cada campo).
  const [tocados, setTocados] = useState({});
  const tocar = (c) => () => setTocados((t) => ({ ...t, [c]: true }));
  const cedulaLimpia = (conductor.cedula ?? '').replace(/[.\s]/g, '');
  const telefonoLimpio = (conductor.telefono ?? '').replace(/[\s()-]/g, '');
  const local = {
    nombre: !conductor.nombre?.trim() ? 'Escribe el nombre' : null,
    usuario: !/^[a-z0-9._-]{3,30}$/.test(conductor.usuario ?? '')
      ? 'De 3 a 30 letras, números, punto o guion, sin espacios'
      : null,
    cedula: cedulaLimpia && !/^\d{5,12}$/.test(cedulaLimpia) ? 'Solo números (de 5 a 12)' : null,
    telefono: telefonoLimpio && !/^\+?\d{7,15}$/.test(telefonoLimpio) ? 'Teléfono inválido' : null,
  };
  const errorDe = (c) => campos[c] ?? (tocados[c] ? local[c] : null);

  async function guardar(evento) {
    evento.preventDefault();
    setTocados({ nombre: true, usuario: true, cedula: true, telefono: true });
    if (Object.values(local).some(Boolean)) return;
    const { usuario, nombre, cedula, telefono, busetaId, activo, rol, tambienPropietario } = conductor;
    const cuerpo = { usuario, nombre, cedula, telefono, busetaId, rol, tambienPropietario };
    const resultado = await enviar(() =>
      esNuevo
        ? api('/conductores', { method: 'POST', cuerpo })
        : api(`/conductores/${inicial.id}`, { method: 'PUT', cuerpo: { ...cuerpo, activo } }),
    );
    if (!resultado) return;
    avisar(esNuevo ? `${conductor.nombre} creado` : 'Cambios guardados');
    alGuardar(resultado);
  }

  return (
    <form className="formulario" onSubmit={guardar} noValidate>
      {error && <p className="error">{error}</p>}

      <fieldset className="tipo-usuario">
        <legend>Tipo de usuario</legend>
        {TIPOS.map(({ valor, texto, ayuda, rol, tambienPropietario }) => {
          const activo = tipoDe(conductor) === valor;
          return (
            <label key={valor} className={activo ? 'tipo-usuario-opcion activo' : 'tipo-usuario-opcion'}>
              <input
                type="radio"
                name="tipo"
                value={valor}
                checked={activo}
                onChange={() => setConductor((c) => ({ ...c, rol, tambienPropietario }))}
              />
              <strong>{texto}</strong>
              <small>{ayuda}</small>
            </label>
          );
        })}
      </fieldset>

      <CampoTexto
        etiqueta="Nombre completo"
        valor={conductor.nombre}
        alCambiar={cambiar('nombre')}
        onBlur={tocar('nombre')}
        error={errorDe('nombre')}
        required
      />
      <CampoTexto
        etiqueta="Usuario para entrar"
        valor={conductor.usuario}
        alCambiar={(v) => cambiar('usuario')(v.toLowerCase())}
        onBlur={tocar('usuario')}
        error={errorDe('usuario')}
        ayuda="Sin espacios. Ej: carlos.ruiz"
        autoCapitalize="none"
        required
      />
      <div className="fila">
        <CampoTexto
          etiqueta="Cédula"
          valor={conductor.cedula}
          alCambiar={cambiar('cedula')}
          onBlur={tocar('cedula')}
          error={errorDe('cedula')}
          inputMode="numeric"
        />
        <CampoTexto
          etiqueta="Teléfono"
          valor={conductor.telefono}
          alCambiar={cambiar('telefono')}
          onBlur={tocar('telefono')}
          error={errorDe('telefono')}
          inputMode="tel"
        />
      </div>
      {conductor.rol === 'conductor' ? (
        <CampoSeleccion
          etiqueta="Buseta asignada"
          valor={conductor.busetaId}
          alCambiar={cambiar('busetaId')}
          opciones={opcionesBuseta}
          vacio="Sin asignar"
          error={campos.busetaId}
        />
      ) : null}
      {conductor.rol === 'propietario' || conductor.tambienPropietario ? (
        <p className="ayuda">
          Las busetas de las que es dueño se asignan en <strong>Busetas</strong> (campo “Propietario”). Ve lo mismo que
          el conductor de cada una y puede registrar facturas.
        </p>
      ) : null}

      {!esNuevo && (
        <Interruptor
          etiqueta="Activo (si lo desactivas, no puede entrar)"
          valor={conductor.activo}
          alCambiar={cambiar('activo')}
        />
      )}
      {esNuevo && <p className="ayuda">Al guardar se genera una contraseña que verás una sola vez.</p>}

      <button type="submit" className="boton-principal" disabled={enviando}>
        {enviando ? 'Guardando…' : 'Guardar'}
      </button>
    </form>
  );
}
