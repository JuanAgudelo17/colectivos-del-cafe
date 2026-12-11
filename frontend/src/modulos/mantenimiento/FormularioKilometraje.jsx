import { useState } from 'react';
import { api } from '../../compartido/api.js';
import { CampoTexto } from '../../compartido/ui/Campos.jsx';
import { fecha as formatoFecha, hoyBogota, kilometros } from '../../compartido/utilidades/formato.js';
import { useEnvio } from '../../compartido/utilidades/useEnvio.js';
import { CampoKilometraje } from './CampoKilometraje.jsx';

// Lectura del odómetro. Reportar otra vez el mismo día la corrige.
export function FormularioKilometraje({ busetaId, actual, alGuardar }) {
  const hoy = hoyBogota();
  const [lectura, setLectura] = useState({ fecha: hoy, kilometraje: null });
  const { enviando, error, campos, enviar } = useEnvio();

  async function guardar(evento) {
    evento.preventDefault();
    const hoja = await enviar(() => api(`/mantenimiento/${busetaId}/kilometraje`, { method: 'POST', cuerpo: lectura }));
    if (hoja) alGuardar(hoja);
  }

  const diferencia = actual && lectura.kilometraje != null ? lectura.kilometraje - actual.actual : null;

  return (
    <form className="formulario mant-km-formulario" onSubmit={guardar} noValidate>
      {error && <p className="error">{error}</p>}
      {actual && (
        <p className="mant-km-anterior">
          <span>Último reporte</span>
          <strong>{kilometros(actual.actual)}</strong>
          <small>{formatoFecha(actual.fecha)}</small>
        </p>
      )}
      <CampoKilometraje
        etiqueta="Kilometraje del odómetro"
        valor={lectura.kilometraje}
        alCambiar={(kilometraje) => setLectura((l) => ({ ...l, kilometraje }))}
        error={campos.kilometraje}
        ayuda={
          diferencia === null
            ? 'Lo que marca el odómetro hoy'
            : diferencia >= 0
              ? `+${kilometros(diferencia)} desde el último reporte`
              : 'Es menor que el último: revisa que esté bien (igual se puede guardar)'
        }
        autoFocus
        required
      />
      <CampoTexto
        etiqueta="Fecha"
        type="date"
        max={hoy}
        valor={lectura.fecha}
        alCambiar={(fecha) => setLectura((l) => ({ ...l, fecha }))}
        error={campos.fecha}
      />
      <button type="submit" className="boton-principal" disabled={enviando || lectura.kilometraje == null}>
        {enviando ? 'Guardando…' : 'Guardar kilometraje'}
      </button>
    </form>
  );
}
