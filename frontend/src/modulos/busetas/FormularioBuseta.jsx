import { useState } from 'react';
import { api } from '../../compartido/api.js';
import { CampoPesos, CampoSeleccion, CampoTexto, Interruptor } from '../../compartido/ui/Campos.jsx';
import { IconoEstado } from '../../compartido/ui/Iconos.jsx';
import { DOCUMENTOS } from '../../compartido/utilidades/documentos.js';
import { hoyBogota, textoDocumento } from '../../compartido/utilidades/formato.js';
import { avisar } from '../../compartido/ui/avisos.js';
import { FotoBuseta } from './FotoBuseta.jsx';
import { SubirFoto } from './SubirFoto.jsx';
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
    .map((u) => ({
      valor: u.id,
      texto: u.rol === 'propietario' ? u.nombre : `${u.nombre} (también conductor)`,
    }));

  // Buseta nueva por pasos: datos → dueño y cupo → documentos → foto (ya creada).
  const [paso, setPaso] = useState(0);
  const [creada, setCreada] = useState(null);
  const [tocados, setTocados] = useState({});
  const tocar = (c) => () => setTocados((t) => ({ ...t, [c]: true }));

  // Validación mientras se escribe (al salir del campo o al seguir).
  const placaLimpia = (buseta.placa ?? '').toUpperCase().replace(/[\s-]/g, '');
  const local = {
    numeroInterno: !String(buseta.numeroInterno ?? '').trim() ? 'Escribe el número interno' : null,
    placa: !placaLimpia
      ? 'Escribe la placa'
      : !/^[A-Z0-9]{5,7}$/.test(placaLimpia)
        ? 'Placa inválida (ej: ABC123)'
        : null,
    valorArriendo: !buseta.tieneCupo && !buseta.valorArriendo ? 'Escribe el valor del arriendo' : null,
  };
  const errorDe = (c) => campos[c] ?? (tocados[c] ? local[c] : null);
  const CAMPOS_DEL_PASO = [['numeroInterno', 'placa'], ['valorArriendo'], []];
  function seguir() {
    const del = CAMPOS_DEL_PASO[paso];
    setTocados((t) => ({
      ...t,
      ...Object.fromEntries(del.map((c) => [c, true])),
    }));
    if (del.some((c) => local[c])) return;
    setPaso((n) => n + 1);
  }
  const ver = (n) => !esNueva || paso === n;

  async function guardar(evento) {
    evento.preventDefault();
    if (esNueva && paso < 2) return seguir();
    setTocados({ numeroInterno: true, placa: true, valorArriendo: true });
    if (Object.values(local).some(Boolean)) {
      if (esNueva) setPaso(local.numeroInterno || local.placa ? 0 : 1);
      return;
    }
    const { numeroInterno, placa, modelo, tieneCupo, valorArriendo, activo, propietarioId } = buseta;
    const fechas = Object.fromEntries(DOCUMENTOS.map(({ campo }) => [campo, buseta[campo]]));
    const cuerpo = {
      numeroInterno,
      placa,
      modelo,
      tieneCupo,
      valorArriendo,
      propietarioId,
      ...fechas,
    };
    const r = await enviar(() =>
      esNueva
        ? api('/busetas', { method: 'POST', cuerpo })
        : api(`/busetas/${inicial.id}`, {
            method: 'PUT',
            cuerpo: { ...cuerpo, activo },
          }),
    );
    if (!r) {
      if (esNueva && (campos.numeroInterno || campos.placa)) setPaso(0);
      return;
    }
    if (esNueva) {
      avisar(`Buseta ${r.buseta.numeroInterno} creada`);
      setCreada(r.buseta);
      setPaso(3);
    } else {
      avisar('Cambios guardados');
      alGuardar();
    }
  }

  // Último paso de la nueva: la foto (opcional).
  if (creada) {
    return (
      <div className="formulario fb">
        <Pasos paso={3} />
        <section className="fb-seccion fb-foto">
          <h3>Foto (opcional)</h3>
          <div className="fb-foto-vista">
            <FotoBuseta src={`/busetas/${creada.id}/foto`} foto={creada.foto} alt={`Buseta ${creada.placa}`} />
          </div>
          <SubirFoto buseta={creada} alCambiar={(b) => setCreada(b)} />
        </section>
        <button type="button" className="boton-principal fb-guardar" onClick={alGuardar}>
          Listo
        </button>
      </div>
    );
  }

  return (
    <form className="formulario fb" onSubmit={guardar} noValidate>
      {esNueva && <Pasos paso={paso} alElegir={(n) => n < paso && setPaso(n)} />}
      {error && !Object.keys(campos).length && <p className="error">{error}</p>}

      {ver(0) && (
        <section className="fb-seccion">
          <h3>Datos de la buseta</h3>
          <div className="fila">
            <CampoTexto
              etiqueta="Número interno"
              valor={buseta.numeroInterno}
              alCambiar={cambiar('numeroInterno')}
              onBlur={tocar('numeroInterno')}
              error={errorDe('numeroInterno')}
              required
            />
            <CampoTexto
              etiqueta="Placa"
              valor={buseta.placa}
              alCambiar={(v) => cambiar('placa')(v.toUpperCase())}
              onBlur={tocar('placa')}
              error={errorDe('placa')}
              placeholder="ABC123"
              autoCapitalize="characters"
              required
            />
          </div>
          <CampoTexto
            etiqueta="Modelo"
            valor={buseta.modelo}
            alCambiar={cambiar('modelo')}
            error={campos.modelo}
            placeholder="Ej: Chevrolet NPR 2018"
          />
        </section>
      )}

      {ver(1) && (
        <section className="fb-seccion">
          <h3>Dueño y cupo</h3>
          <CampoSeleccion
            etiqueta="Propietario"
            valor={buseta.propietarioId}
            alCambiar={cambiar('propietarioId')}
            opciones={opcionesPropietario}
            vacio="Sin propietario"
            error={campos.propietarioId}
            ayuda="El dueño ve lo mismo que el conductor de esta buseta. El conductor se asigna en Usuarios."
          />

          <div className="fb-opciones">
            {[
              [true, 'Con cupo', 'No paga arriendo · fondo del 1 %'],
              [false, 'Sin cupo', 'Paga arriendo · fondo fijo'],
            ].map(([valor, texto, ayuda]) => (
              <label key={texto} className={buseta.tieneCupo === valor ? 'fb-opcion activo' : 'fb-opcion'}>
                <input
                  type="radio"
                  name="cupo"
                  checked={buseta.tieneCupo === valor}
                  onChange={() => cambiar('tieneCupo')(valor)}
                />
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
              onBlur={tocar('valorArriendo')}
              error={errorDe('valorArriendo')}
              ayuda="Se descuenta en el cierre de cada mes"
            />
          )}
        </section>
      )}

      {ver(2) && (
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
                    <button
                      type="button"
                      className="boton-secundario-oscuro"
                      onClick={() => cambiar(campo)(unAnioMas(buseta[campo]))}
                    >
                      +1 año
                    </button>
                    {buseta[campo] && (
                      <button
                        type="button"
                        className="boton-enlace"
                        onClick={() => cambiar(campo)('')}
                        aria-label={`Quitar la fecha de ${nombre}`}
                      >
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
      )}

      {!esNueva && (
        <Interruptor
          etiqueta="Activa (si la desactivas, deja de salir en la flota)"
          valor={buseta.activo}
          alCambiar={cambiar('activo')}
        />
      )}

      {esNueva ? (
        <div className="fb-navegar">
          {paso > 0 && (
            <button type="button" className="boton-secundario-oscuro" onClick={() => setPaso((n) => n - 1)}>
              Atrás
            </button>
          )}
          {paso < 2 ? (
            <button key="siguiente" type="button" className="boton-principal" onClick={seguir}>
              Siguiente
            </button>
          ) : (
            <button key="crear" type="submit" className="boton-principal" disabled={enviando}>
              {enviando ? 'Creando…' : 'Crear buseta'}
            </button>
          )}
        </div>
      ) : (
        <button type="submit" className="boton-principal fb-guardar" disabled={enviando}>
          {enviando ? 'Guardando…' : 'Guardar cambios'}
        </button>
      )}
    </form>
  );
}

// Estado de un documento según su fecha (igual que el servidor: ≤ 30 días = por vencer).
function estadoDe(iso) {
  if (!iso) return { estado: 'sin_fecha', dias: null, fecha: null };
  const dias = Math.round((new Date(`${iso}T00:00:00Z`) - new Date(`${hoyBogota()}T00:00:00Z`)) / 86_400_000);
  return {
    estado: dias < 0 ? 'vencido' : dias <= 30 ? 'por_vencer' : 'vigente',
    dias,
    fecha: iso,
  };
}

// Un año después de la fecha (o de hoy, si no tiene).
function unAnioMas(iso) {
  const base = iso || hoyBogota();
  const [a, m, d] = base.split('-').map(Number);
  const fecha = new Date(Date.UTC(a + 1, m - 1, Math.min(d, m === 2 && d === 29 ? 28 : d)));
  return fecha.toISOString().slice(0, 10);
}

const PASOS = ['Datos', 'Dueño y cupo', 'Documentos', 'Foto'];

// Barra de avance de la buseta nueva.
function Pasos({ paso, alElegir }) {
  return (
    <ol className="fb-pasos" aria-label="Pasos">
      {PASOS.map((texto, i) => (
        <li
          key={texto}
          className={i < paso ? 'hecho' : i === paso ? 'actual' : undefined}
          aria-current={i === paso ? 'step' : undefined}
        >
          <button type="button" onClick={() => alElegir?.(i)} disabled={!alElegir || i >= paso}>
            <span>{i < paso ? '✓' : i + 1}</span>
            {texto}
          </button>
        </li>
      ))}
    </ol>
  );
}
