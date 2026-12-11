import { useState } from 'react';
import { api } from '../../compartido/api.js';
import { avisar } from '../../compartido/ui/avisos.js';

// "Informe del mes" para el dueño (PDF). Pide el mes anterior para compararlo
// (`rutaAnterior`) y carga la librería solo al tocar el botón.
export function DescargarInforme({ mes, rutaAnterior, className = 'boton-secundario-oscuro' }) {
  const [generando, setGenerando] = useState(false);

  async function descargar() {
    setGenerando(true);
    try {
      const [{ exportarInforme }, anterior] = await Promise.all([
        import('./informe.js'),
        rutaAnterior ? api(rutaAnterior).catch(() => null) : null,
      ]);
      exportarInforme(mes, anterior?.buseta ? anterior : null);
    } catch {
      avisar('No se pudo generar el informe. Revisa la conexión e inténtalo de nuevo.', { tipo: 'error' });
    } finally {
      setGenerando(false);
    }
  }

  return (
    <button type="button" className={className} disabled={!mes || generando} onClick={descargar}>
      {generando ? 'Generando…' : 'Informe del mes'}
    </button>
  );
}
