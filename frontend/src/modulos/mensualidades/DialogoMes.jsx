import { useState } from 'react';
import { api } from '../../compartido/api.js';
import { CampoFecha } from '../../compartido/ui/Campos.jsx';
import { fecha, hoyBogota, nombreMes, pesos } from '../../compartido/utilidades/formato.js';
import { useEnvio } from '../../compartido/utilidades/useEnvio.js';
import { avisar, confirmar } from '../../compartido/ui/avisos.js';

const mesLargo = (anio, mes) => nombreMes(anio, mes).replace(/^./, (l) => l.toUpperCase());
const corto = (anio, mes) => nombreMes(anio, mes).slice(0, 3).replace(/^./, (l) => l.toUpperCase());
const clave = (m) => `${m.anio}-${m.mes}`;

// Lo que se hace con un mes de la mensualidad: registrar el pago (de ese mes y de
// los otros que se deban, de una vez), quitar un pago, o marcar que ese mes no se
// cobra (o que sí).
// `todoLoVencido`: desde "Registrar pago" llegan marcados todos los meses vencidos.
export function DialogoMes({ buseta, mes, alListo, todoLoVencido = false }) {
  const porPagar = buseta.estado.meses.filter((m) => m.estado === 'vencida' || m.estado === 'pendiente');
  const [elegidos, setElegidos] = useState(() => {
    const vencidos = todoLoVencido ? porPagar.filter((m) => m.estado === 'vencida').map(clave) : [];
    return new Set([clave(mes), ...vencidos]);
  });
  const [dia, setDia] = useState(hoyBogota());
  const { enviando, error, enviar } = useEnvio();
  const total = porPagar.filter((m) => elegidos.has(clave(m))).reduce((t, m) => t + m.valor, 0);
  const ruta = `/mensualidades/${buseta.id}`;

  const alternar = (m) =>
    setElegidos((s) => {
      const nuevo = new Set(s);
      if (nuevo.has(clave(m))) nuevo.delete(clave(m));
      else nuevo.add(clave(m));
      return nuevo;
    });

  async function pagar() {
    const ok = await enviar(async () => {
      for (const m of porPagar.filter((x) => elegidos.has(clave(x)))) {
        await api(`${ruta}/pagos`, { method: 'POST', cuerpo: { anio: m.anio, mes: m.mes, fecha: dia } });
      }
      return true;
    });
    if (!ok) return;
    avisar(elegidos.size === 1 ? 'Pago registrado' : `${elegidos.size} pagos registrados`);
    alListo();
  }

  async function quitarPago() {
    if (!(await confirmar({ titulo: `¿Quitar el pago de ${mesLargo(mes.anio, mes.mes)}?`, aceptar: 'Quitar pago', peligro: true }))) return;
    if (await enviar(() => api(`${ruta}/pagos/${mes.pago.id}`, { method: 'DELETE' }))) alListo();
  }

  async function cobrar(si) {
    if (await enviar(() => api(`${ruta}/meses/${mes.anio}/${mes.mes}`, { method: 'PUT', cuerpo: { cobrar: si } }))) alListo();
  }

  return (
    <div className="formulario dmes">
      <div className={`dmes-cabeza dmes-${mes.estado}`}>
        <span>{mesLargo(mes.anio, mes.mes)}</span>
        <strong>{pesos(mes.valor)}</strong>
        <small>
          {mes.estado === 'pagada'
            ? `Pagada el ${fecha(mes.pago.fecha)}`
            : mes.estado === 'libre'
              ? 'Este mes no se cobra'
              : `${mes.estado === 'vencida' ? 'Venció' : 'Vence'} el ${fecha(mes.vence)}`}
        </small>
      </div>
      {error && <p className="error">{error}</p>}

      {mes.estado === 'pagada' && (
        <button type="button" className="boton-secundario-oscuro" disabled={enviando} onClick={quitarPago}>
          Quitar el pago
        </button>
      )}

      {mes.estado === 'libre' && (
        <button type="button" className="boton-principal" disabled={enviando} onClick={() => cobrar(true)}>
          Sí se cobra este mes
        </button>
      )}

      {(mes.estado === 'vencida' || mes.estado === 'pendiente') && (
        <>
          <fieldset className="dmes-meses">
            <legend>Meses que paga {porPagar.length > 1 && '(toca para agregar o quitar)'}</legend>
            <div>
              {porPagar.map((m) => (
                <label key={clave(m)} className={elegidos.has(clave(m)) ? 'dmes-mes activo' : 'dmes-mes'}>
                  <input type="checkbox" checked={elegidos.has(clave(m))} onChange={() => alternar(m)} />
                  <strong>{corto(m.anio, m.mes)}</strong>
                  <small>{pesos(m.valor)}</small>
                </label>
              ))}
            </div>
          </fieldset>
          <CampoFecha etiqueta="Fecha del pago" max={hoyBogota()} valor={dia} alCambiar={setDia} />
          <button type="button" className="boton-principal" disabled={enviando || elegidos.size === 0} onClick={pagar}>
            {enviando
              ? 'Guardando…'
              : `Registrar ${elegidos.size === 1 ? 'el pago' : `${elegidos.size} pagos`} · ${pesos(total)}`}
          </button>
          <button type="button" className="boton-enlace dmes-libre" disabled={enviando} onClick={() => cobrar(false)}>
            Este mes no se cobra
          </button>
        </>
      )}
    </div>
  );
}

// Calendario de un año para escoger qué meses se cobran (los demás quedan libres).
export function MesesQueSeCobran({ anio, alCambiarAnio, libres, alCambiar, desde }) {
  const desdeAnio = Number(desde.slice(0, 4));
  const desdeMes = Number(desde.slice(5, 7));
  return (
    <fieldset className="mcob">
      <legend>Meses que se cobran</legend>
      <div className="mcob-anio">
        <button type="button" className="boton-icono" onClick={() => alCambiarAnio(anio - 1)} aria-label="Año anterior">
          ‹
        </button>
        <strong>{anio}</strong>
        <button type="button" className="boton-icono" onClick={() => alCambiarAnio(anio + 1)} aria-label="Año siguiente">
          ›
        </button>
      </div>
      <div className="mcob-meses">
        {Array.from({ length: 12 }, (_, i) => i + 1).map((mes) => {
          const antes = anio < desdeAnio || (anio === desdeAnio && mes < desdeMes);
          const cobra = !antes && !libres.includes(mes);
          return (
            <label key={mes} className={antes ? 'mcob-mes antes' : cobra ? 'mcob-mes activo' : 'mcob-mes'}>
              <input
                type="checkbox"
                disabled={antes}
                checked={cobra}
                onChange={() => alCambiar(cobra ? [...libres, mes] : libres.filter((m) => m !== mes))}
              />
              {corto(anio, mes)}
            </label>
          );
        })}
      </div>
      <p className="ayuda">Negro = se cobra. Toca un mes para que no se cobre (no tienen que ser seguidos).</p>
    </fieldset>
  );
}
