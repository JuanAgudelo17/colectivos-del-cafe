import { useState } from 'react';
import { api } from '../../compartido/api.js';
import { CampoPesos, CampoSeleccion, CampoTexto, Interruptor } from '../../compartido/ui/Campos.jsx';
import { IconoEstado } from '../../compartido/ui/Iconos.jsx';
import { DOCUMENTOS } from '../../compartido/utilidades/documentos.js';
import { hoyBogota, textoDocumento } from '../../compartido/utilidades/formato.js';
import { useDatos } from '../../compartido/utilidades/useDatos.js';
import { useEnvio } from '../../compartido/utilidades/useEnvio.js';

export function FormularioBuseta({ inicial, alGuardar }) {
  const [buseta, setBuseta] = useState({
    ...inicial,
    modelo: inicial.modelo ?? '',
    propietarioId: inicial.propietario?.id ?? null,
    ...Object.fromEntries(DOCUMENTOS.map(({ campo }) => [campo, inicial[campo] ?? ''])),
  });
  const { enviando, error, campos, enviar } = useEnvio();
  const cambiar = (campo) => (valor) => setBuseta((b) => ({ ...b, [campo]: valor }));
  const esNueva = !inicial.id;

  // Propietarios activos (o el que ya tiene, aunque esté inactivo).
  const usuarios = useDatos('/conductores').datos?.conductores;
  const opcionesPropietario = (usuarios ?? [])
    .filter((u) => (u.rol === 'propietario' || u.tambienPropietario) && (u.activo || u.id === inicial.propietario?.id))
    .map((u) => ({ valor: u.id, texto: u.rol === 'propietario' ? u.nombre : `${u.nombre} (también conductor)` }));

  async function guardar(evento) {
    evento.preventDefault();
    const { numeroInterno, placa, modelo, tieneCupo, valorArriendo, activo, propietarioId } = buseta;
    const fechas = Object.fromEntries(DOCUMENTOS.map(({ campo }) => [campo, buseta[campo]]));
    const cuerpo = { numeroInterno, placa, modelo, tieneCupo, valorArriendo, propietarioId, ...fechas };
    const ok = await enviar(() =>
      esNueva
        ? api('/busetas', { method: 'POST', cuerpo })
        : api(`/busetas/${inicial.id}`, { method: 'PUT', cuerpo: { ...cuerpo, activo } }),
    );
    if (ok) alGuardar();
  }

  return (
    <form className="formulario fb" onSubmit={guardar} noValidate>
      {error && <p className="error">{error}</p>}

      <section className="fb-seccion">
        <h3>Datos de la buseta</h3>
        <div className="fila">
          <CampoTexto
            etiqueta="Número interno"
            valor={buseta.numeroInterno}
            alCambiar={cambiar('numeroInterno')}
            error={campos.numeroInterno}
            required
          />
          <CampoTexto
            etiqueta="Placa"
            valor={buseta.placa}
            alCambiar={(v) => cambiar('placa')(v.toUpperCase())}
            error={campos.placa}
            placeholder="ABC123"
            autoCapitalize="characters"
            required
          />
        </div>
        <CampoTexto etiqueta="Modelo" valor={buseta.modelo} alCambiar={cambiar('modelo')} error={campos.modelo} placeholder="Ej: Chevrolet NPR 2018" />
        <CampoSeleccion
          etiqueta="Propietario"
          valor={buseta.propietarioId}
          alCambiar={cambiar('propietarioId')}
          opciones={opcionesPropietario}
          vacio="Sin propietario"
          error={campos.propietarioId}
          ayuda="El dueño ve lo mismo que el conductor de esta buseta. El conductor se asigna en Usuarios."
        />
      </section>

      <section className="fb-seccion">
        <h3>Cupo</h3>
        <div className="fb-opciones">
          {[
            [true, 'Con cupo', 'No paga arriendo · fondo del 1 %'],
            [false, 'Sin cupo', 'Paga arriendo · fondo fijo'],
          ].map(([valor, texto, ayuda]) => (
            <label key={texto} className={buseta.tieneCupo === valor ? 'fb-opcion activo' : 'fb-opcion'}>
              <input type="radio" name="cupo" checked={buseta.tieneCupo === valor} onChange={() => cambiar('tieneCupo')(valor)} />
              <strong>{texto}</strong>
              <small>{ayuda}</small>
            </label>
          ))}
        </div>
        {!buseta.tieneCupo && (
          <CampoPesos
            etiqueta="Arriendo mensual"
            valor={buseta.valorArriendo}
            alCambiar={cambiar('valorArriendo')}
            error={campos.valorArriendo}
            ayuda="Se descuenta en el cierre de cada mes"
          />
        )}
      </section>

      <section className="fb-seccion">
        <h3>Documentos</h3>
        <p className="ayuda">Escribe la fecha en que vence cada uno. “+1 año” la corre un año (al renovar).</p>
        <ul className="fb-docs">
          {DOCUMENTOS.map(({ campo, nombre }) => {
            const documento = estadoDe(buseta[campo]);
            return (
              <li key={campo} className={`fb-doc fb-doc-${documento.estado}`}>
                <div className="fb-doc-cabeza">
                  <strong>{nombre}</strong>
                  <span className="fb-doc-estado">
                    <IconoEstado estado={documento.estado} tamano={12} /> {textoDocumento(documento)}
                  </span>
                </div>
                <div className="fb-doc-fecha">
                  <input
                    type="date"
                    aria-label={`Vencimiento de ${nombre}`}
                    value={buseta[campo]}
                    onChange={(e) => cambiar(campo)(e.target.value)}
                    aria-invalid={Boolean(campos[campo])}
                  />
                  <button type="button" className="boton-secundario-oscuro" onClick={() => cambiar(campo)(unAnioMas(buseta[campo]))}>
                    +1 año
                  </button>
                  {buseta[campo] && (
                    <button type="button" className="boton-enlace" onClick={() => cambiar(campo)('')} aria-label={`Quitar la fecha de ${nombre}`}>
                      Quitar
                    </button>
                  )}
                </div>
                {campos[campo] && <small className="error">{campos[campo]}</small>}
              </li>
            );
          })}
        </ul>
        <p className="ayuda">Para el extintor, la fecha en que vence la recarga.</p>
      </section>

      {!esNueva && <Interruptor etiqueta="Activa (si la desactivas, deja de salir en la flota)" valor={buseta.activo} alCambiar={cambiar('activo')} />}

      <button type="submit" className="boton-principal fb-guardar" disabled={enviando}>
        {enviando ? 'Guardando…' : esNueva ? 'Crear buseta' : 'Guardar cambios'}
      </button>
    </form>
  );
}

// Estado de un documento según su fecha (igual que el servidor: ≤ 30 días = por vencer).
function estadoDe(iso) {
  if (!iso) return { estado: 'sin_fecha', dias: null, fecha: null };
  const dias = Math.round((new Date(`${iso}T00:00:00Z`) - new Date(`${hoyBogota()}T00:00:00Z`)) / 86_400_000);
  return { estado: dias < 0 ? 'vencido' : dias <= 30 ? 'por_vencer' : 'vigente', dias, fecha: iso };
}

// Un año después de la fecha (o de hoy, si no tiene).
function unAnioMas(iso) {
  const base = iso || hoyBogota();
  const [a, m, d] = base.split('-').map(Number);
  const fecha = new Date(Date.UTC(a + 1, m - 1, Math.min(d, m === 2 && d === 29 ? 28 : d)));
  return fecha.toISOString().slice(0, 10);
}
