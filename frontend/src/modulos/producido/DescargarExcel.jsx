import { useState } from 'react';

// Botón para descargar en Excel (.xlsx). La librería se carga solo al tocarlo.
// `mes`: el mes de una buseta (Producido / Mi producido). `anio`: los datos de
// Rentabilidad (toda la flota).
export function DescargarExcel({ mes, anio, className = 'boton-secundario-oscuro', texto = 'Descargar Excel' }) {
  const [generando, setGenerando] = useState(false);
  const [error, setError] = useState(null);

  async function descargar() {
    setGenerando(true);
    setError(null);
    try {
      const excel = await import('./excel.js');
      await (mes ? excel.exportarMesExcel(mes) : excel.exportarAnioExcel(anio));
    } catch {
      setError('No se pudo generar el Excel. Revisa la conexión e inténtalo de nuevo.');
    } finally {
      setGenerando(false);
    }
  }

  return (
    <>
      <button type="button" className={className} disabled={(!mes && !anio) || generando} onClick={descargar}>
        {generando ? 'Generando…' : texto}
      </button>
      {error && (
        <span className="error" role="alert">
          {error}
        </span>
      )}
    </>
  );
}
