import { useState } from 'react';
import { api } from '../../compartido/api.js';
import { CampoPesos, CampoTexto } from '../../compartido/ui/Campos.jsx';
import { numero, pesos } from '../../compartido/utilidades/formato.js';
import { useEnvio } from '../../compartido/utilidades/useEnvio.js';
import { avisar } from '../../compartido/ui/avisos.js';

// Lo que se puede cambiar en un mes de una buseta (reemplaza el valor general
// solo ahí). `cuando`: si aplica según la buseta.
const GRUPOS = [
  {
    titulo: 'Nómina del conductor',
    campos: [
      { clave: 'salario_conductor', nombre: 'Salario' },
      { clave: 'prestaciones_conductor', nombre: 'Prestaciones sociales' },
      { clave: 'seguridad_social_conductor', nombre: 'Seguridad social' },
    ],
  },
  {
    titulo: 'Otros',
    campos: [
      { clave: 'valor_relevo', nombre: 'Día de relevo' },
      { clave: 'valor_arriendo', nombre: 'Arriendo del cupo', cuando: (b) => !b.tieneCupo },
      { clave: 'fondo_fijo_arriendo', nombre: 'Fondo de reposición (fijo)', cuando: (b) => !b.tieneCupo },
      { clave: 'seguro_contractual', nombre: 'Seguro contractual' },
    ],
  },
  {
    titulo: 'Porcentajes',
    campos: [
      { clave: 'porcentaje_empresa', nombre: 'Administración (empresa)', porcentaje: true },
      { clave: 'porcentaje_reposicion', nombre: 'Fondo de reposición', porcentaje: true, cuando: (b) => b.tieneCupo },
    ],
  },
];

const aPorcentaje = (fraccion) => Math.round(fraccion * 10_000) / 100;
const textoPorcentaje = (fraccion) => `${numero(aPorcentaje(fraccion))} %`;

// Cambiar los valores fijos solo para este mes de esta buseta (ej. para que
// cuadre con la liquidación de la cooperativa). Vacío = vale el general.
export function ValoresDelMes({ mes, alActualizar, alCerrar }) {
  const { buseta, valoresMes = {}, valoresGenerales = {} } = mes;
  const grupos = GRUPOS.map((g) => ({ ...g, campos: g.campos.filter((c) => !c.cuando || c.cuando(buseta)) }));
  const [valores, setValores] = useState(() =>
    Object.fromEntries(
      grupos
        .flatMap((g) => g.campos)
        .map(({ clave, porcentaje }) => {
          const v = valoresMes[clave];
          return [clave, v == null ? null : porcentaje ? String(aPorcentaje(v)).replace('.', ',') : v];
        }),
    ),
  );
  const { enviando, error, campos, enviar } = useEnvio();
  const cambiar = (clave) => (v) => setValores((d) => ({ ...d, [clave]: v === '' ? null : v }));

  async function guardar(e, cuales = valores) {
    e?.preventDefault();
    const cuerpo = Object.fromEntries(
      Object.entries(cuales).map(([c, v]) => [c, typeof v === 'string' ? v.replace(',', '.') : v]),
    );
    const r = await enviar(() =>
      api(`/producido/${buseta.id}/valores`, { method: 'PUT', cuerpo: { anio: mes.anio, mes: mes.mes, valores: cuerpo } }),
    );
    if (r) {
      avisar('Valores del mes guardados');
      alActualizar(r);
      alCerrar();
    }
  }

  const hayCambios = Object.keys(valoresMes).length > 0;

  return (
    <form className="formulario resumen-formulario valores-mes" onSubmit={guardar} noValidate>
      <strong>Valores de este mes</strong>
      <p className="ayuda">
        Cambia lo que no sea igual al general solo para la {buseta.numeroInterno} en este mes (por ejemplo, la nómina de
        la liquidación de la cooperativa). Deja vacío lo que no cambia. Si escribes una nómina que ya viene por días,
        deja la nómina por días en 30.
      </p>
      {error && !Object.keys(campos).length && <p className="error">{error}</p>}
      {grupos.map((g) => (
        <fieldset key={g.titulo} className="valores-mes-grupo">
          <legend>{g.titulo}</legend>
          {g.campos.map(({ clave, nombre, porcentaje }) => {
            const general = valoresGenerales[clave] ?? 0;
            const ayuda = `General: ${porcentaje ? textoPorcentaje(general) : pesos(general)}`;
            return porcentaje ? (
              <CampoTexto
                key={clave}
                etiqueta={`${nombre} (%)`}
                inputMode="decimal"
                valor={valores[clave] ?? ''}
                alCambiar={cambiar(clave)}
                placeholder={String(aPorcentaje(general)).replace('.', ',')}
                ayuda={ayuda}
                error={campos[clave] ?? campos[`valores.${clave}`]}
              />
            ) : (
              <CampoPesos
                key={clave}
                etiqueta={nombre}
                valor={valores[clave]}
                alCambiar={cambiar(clave)}
                placeholder={numero(general)}
                ayuda={ayuda}
                error={campos[clave] ?? campos[`valores.${clave}`]}
              />
            );
          })}
        </fieldset>
      ))}
      <div className="acciones">
        <button type="button" className="boton-enlace" onClick={alCerrar}>
          Cancelar
        </button>
        {hayCambios && (
          <button type="button" className="boton-enlace" disabled={enviando} onClick={() => guardar(null, {})}>
            Usar los generales
          </button>
        )}
        <button type="submit" className="boton-principal" disabled={enviando}>
          {enviando ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </form>
  );
}
