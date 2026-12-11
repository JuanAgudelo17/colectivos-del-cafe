import { useState } from 'react';
import { api } from '../../compartido/api.js';
import { CampoPesos, CampoTexto } from '../../compartido/ui/Campos.jsx';
import { numero } from '../../compartido/utilidades/formato.js';
import { useEnvio } from '../../compartido/utilidades/useEnvio.js';
import { textoConductor } from './textos.js';
import { ValoresDelMes } from './ValoresDelMes.jsx';
import { avisar, borrarConDeshacer } from '../../compartido/ui/avisos.js';

const porciento = (v) => `${Math.round(v * 10000) / 100} %`;

const AJUSTES = {
  prestamo: { titulo: 'Préstamo', boton: '+ Préstamo', ejemplo: 'Ej: llantas' },
  mantenimiento: { titulo: 'Mantenimiento', boton: '+ Mantenimiento', ejemplo: 'Ej: frenos, cambio de aceite' },
  bono: { titulo: 'Bono', boton: '+ Bono (opcional)', ejemplo: 'Ej: buen mes' },
};

// El bloque de abajo de la planilla: bruto, descuentos y neto del mes,
// más los ajustes que se ingresan a mano (préstamos, mantenimiento, bono).
// soloLectura: la versión del conductor (sin agregar ni quitar nada).
export function ResumenMes({ mes, alActualizar, soloLectura = false }) {
  const editable = !soloLectura && !mes.cerrado;
  const { resumen: r, ajustes } = mes;
  const deTipo = (tipo) => ajustes.filter((a) => a.tipo === tipo);
  const mantenimientoAjustes = deTipo('mantenimiento').reduce((t, a) => t + a.valor, 0);
  const mantenimientoDias = r.mantenimiento - mantenimientoAjustes;

  const lineas = [
    [`Empresa (${porciento(mes.porcentajeEmpresa)})`, r.empresa],
    [
      r.fondoFijo ? 'Fondo de reposición (fijo, paga arriendo)' : `Fondo de reposición (${porciento(mes.porcentajeReposicion)})`,
      r.reposicion,
    ],
    [textoConductor(mes), r.conductor],
    ['Peajes', r.peajes],
    ['Salidas', r.salidas],
    mantenimientoDias > 0 && ['Mantenimiento (días)', mantenimientoDias],
    r.arriendo > 0 && [mes.valoresMes?.valor_arriendo != null ? 'Arriendo (este mes)' : 'Arriendo', r.arriendo],
    r.diasRelevo > 0 && [`Relevo (${r.diasRelevo} × ${numero(mes.valorRelevo)})`, r.relevo],
    r.seguroContractual > 0 && ['Seguro contractual', r.seguroContractual],
  ].filter(Boolean);

  // Como en la planilla: total bruto (antes de combustible) − ACPM = total neto.
  const lineasAcpm = [
    ['ACPM conductor', r.acpmConductor],
    r.acpmCredito > 0 && ['ACPM La Guaca (crédito)', r.acpmCredito],
  ].filter(Boolean);

  return (
    <aside className="resumen-mes" aria-label="Resumen del mes">
      <div className="resumen-bruto">
        <span>Producido del mes</span>
        <strong>$ {numero(r.bruto)}</strong>
        <small>
          {r.diasTrabajados} {r.diasTrabajados === 1 ? 'día trabajado' : 'días trabajados'}
        </small>
      </div>

      <table className="resumen-tabla">
        <tbody>
          {lineas.map(([texto, valor]) => (
            <tr key={texto}>
              <th scope="row">{texto}</th>
              <td>− {numero(valor)}</td>
            </tr>
          ))}
          {['mantenimiento', 'prestamo', 'bono'].flatMap((tipo) =>
            deTipo(tipo).map((a) => (
              <FilaAjuste key={a.id} ajuste={a} mes={mes} alActualizar={alActualizar} editable={editable} />
            )),
          )}
        </tbody>
      </table>

      <Total texto="Total bruto" valor={r.netoAntesAcpm} />

      <table className="resumen-tabla">
        <tbody>
          {lineasAcpm.map(([texto, valor]) => (
            <tr key={texto}>
              <th scope="row">{texto}</th>
              <td>− {numero(valor)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <Total texto="Total neto" valor={r.neto} />

      {r.acpmCredito > 0 && (
        <dl className="resumen-info">
          <div className="resumen-info-destacado">
            <dt>Por pagar a La Guaca</dt>
            <dd>$ {numero(r.acpmCredito)}</dd>
          </div>
        </dl>
      )}

      {editable && <NuevoAjuste mes={mes} alActualizar={alActualizar} />}
    </aside>
  );
}

// Barra negra de total (bruto o neto); si es negativo se marca como pérdida.
function Total({ texto, valor }) {
  return (
    <div className={valor < 0 ? 'resumen-neto resumen-neto-negativo' : 'resumen-neto'}>
      <span>{texto}</span>
      <strong>$ {numero(valor)}</strong>
    </div>
  );
}

function FilaAjuste({ ajuste, mes, alActualizar, editable }) {
  const { enviando } = useEnvio();
  const { titulo } = AJUSTES[ajuste.tipo];
  const [oculto, setOculto] = useState(false);

  function quitar() {
    borrarConDeshacer({
      texto: `${titulo} de $ ${numero(ajuste.valor)} quitado`,
      alOcultar: () => setOculto(true),
      alMostrar: () => setOculto(false),
      accion: () => api(`/producido/${mes.buseta.id}/ajustes/${ajuste.id}`, { method: 'DELETE' }),
      alHecho: (r) => alActualizar(r),
    });
  }

  if (oculto) return null;
  return (
    <tr>
      <th scope="row">
        {titulo}
        {ajuste.descripcion && <small> · {ajuste.descripcion}</small>}
        {editable && (
          <button
            type="button"
            className="boton-quitar"
            onClick={quitar}
            disabled={enviando}
            aria-label={`Quitar ${titulo.toLowerCase()}`}
          >
            ✕
          </button>
        )}
      </th>
      <td>− {numero(ajuste.valor)}</td>
    </tr>
  );
}

function NuevoAjuste({ mes, alActualizar }) {
  const [abierto, setAbierto] = useState(null); // 'prestamo' | 'mantenimiento' | 'bono' | null
  const [datos, setDatos] = useState({ descripcion: '', valor: null });
  const { enviando, error, campos, enviar } = useEnvio();

  async function guardar(e) {
    e.preventDefault();
    const r = await enviar(() =>
      api(`/producido/${mes.buseta.id}/ajustes`, {
        method: 'POST',
        cuerpo: { anio: mes.anio, mes: mes.mes, tipo: abierto, ...datos },
      }),
    );
    if (r) {
      avisar(`${AJUSTES[abierto].titulo} agregado`);
      alActualizar(r);
      setAbierto(null);
      setDatos({ descripcion: '', valor: null });
    }
  }

  if (!abierto) {
    return (
      <div className="resumen-agregar">
        {Object.entries(AJUSTES).map(([tipo, { boton }]) => (
          <button key={tipo} type="button" className="boton-secundario-oscuro" onClick={() => setAbierto(tipo)}>
            {boton}
          </button>
        ))}
        <button type="button" className="boton-secundario-oscuro" onClick={() => setAbierto('valores')}>
          {Object.keys(mes.valoresMes ?? {}).length
            ? `Valores de este mes (${Object.keys(mes.valoresMes).length})`
            : 'Valores de este mes'}
        </button>
        <button type="button" className="boton-secundario-oscuro" onClick={() => setAbierto('nomina')}>
          {mes.diasNomina != null ? `Nómina: ${mes.diasNomina} de 30 días` : 'Nómina por días'}
        </button>
      </div>
    );
  }

  if (abierto === 'valores') return <ValoresDelMes mes={mes} alActualizar={alActualizar} alCerrar={() => setAbierto(null)} />;
  if (abierto === 'nomina') return <NominaPorDias mes={mes} alActualizar={alActualizar} alCerrar={() => setAbierto(null)} />;

  return (
    <form className="formulario resumen-formulario" onSubmit={guardar} noValidate>
      <strong>Agregar {AJUSTES[abierto].titulo.toLowerCase()}</strong>
      {error && <p className="error">{error}</p>}
      <CampoPesos
        etiqueta="Valor"
        valor={datos.valor}
        alCambiar={(valor) => setDatos((d) => ({ ...d, valor }))}
        error={campos.valor}
      />
      <CampoTexto
        etiqueta="Descripción (opcional)"
        valor={datos.descripcion}
        alCambiar={(descripcion) => setDatos((d) => ({ ...d, descripcion }))}
        error={campos.descripcion}
        placeholder={AJUSTES[abierto].ejemplo}
      />
      <div className="acciones">
        <button type="button" className="boton-enlace" onClick={() => setAbierto(null)}>
          Cancelar
        </button>
        <button type="submit" className="boton-principal" disabled={enviando || !datos.valor}>
          {enviando ? 'Guardando…' : 'Agregar'}
        </button>
      </div>
    </form>
  );
}

// Cuando la buseta trabajó solo parte del mes (ej. empezó el 16): la nómina del
// conductor se cobra por días, sobre un mes de 30 (15 días = la mitad).
function NominaPorDias({ mes, alActualizar, alCerrar }) {
  const [dias, setDias] = useState(String(mes.diasNomina ?? 30));
  const { enviando, error, campos, enviar } = useEnvio();

  async function guardar(e, valor = dias) {
    e?.preventDefault();
    const r = await enviar(() =>
      api(`/producido/${mes.buseta.id}/nomina`, { method: 'PUT', cuerpo: { anio: mes.anio, mes: mes.mes, dias: valor } }),
    );
    if (r) {
      avisar('Nómina por días guardada');
      alActualizar(r);
      alCerrar();
    }
  }

  return (
    <form className="formulario resumen-formulario" onSubmit={guardar} noValidate>
      <strong>Nómina por días</strong>
      <p className="ayuda">
        Si la buseta trabajó solo parte del mes, el salario, las prestaciones y la seguridad social se cobran por días
        (el mes cuenta como de 30). Lo demás se cobra completo.
      </p>
      {error && !campos.dias && <p className="error">{error}</p>}
      <CampoTexto
        etiqueta="Días que se cobran (de 30)"
        ayuda="Ej: si empezó el 16, son 15 días. 30 = mes completo."
        inputMode="numeric"
        valor={dias}
        alCambiar={(v) => setDias(v.replace(/\D/g, '').slice(0, 2))}
        error={campos.dias}
        autoFocus
      />
      <div className="acciones">
        <button type="button" className="boton-enlace" onClick={alCerrar}>
          Cancelar
        </button>
        {mes.diasNomina != null && (
          <button type="button" className="boton-enlace" disabled={enviando} onClick={() => guardar(null, 30)}>
            Mes completo
          </button>
        )}
        <button type="submit" className="boton-principal" disabled={enviando || dias === ''}>
          {enviando ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </form>
  );
}
