import { useState } from 'react';
import { api } from '../../compartido/api.js';
import { CampoPesos, CampoTexto } from '../../compartido/ui/Campos.jsx';
import { nombreMes, numero, pesos } from '../../compartido/utilidades/formato.js';
import { useDatos } from '../../compartido/utilidades/useDatos.js';
import { useEnvio } from '../../compartido/utilidades/useEnvio.js';
import { avisar, confirmar } from '../../compartido/ui/avisos.js';
import { Esqueleto } from '../../compartido/ui/Avisos.jsx';

// Los gastos fijos del cálculo del mes, como en la liquidación de la cooperativa.
const GASTOS = {
  salario_conductor: { nombre: 'Salario' },
  prestaciones_conductor: { nombre: 'Prestaciones sociales', ayuda: 'Cesantías, intereses, prima y vacaciones' },
  seguridad_social_conductor: { nombre: 'Seguridad social', ayuda: 'Salud, pensión, ARL y caja de compensación' },
  valor_relevo: { nombre: 'Día de relevo', ayuda: 'Cada día que trabaja un reemplazo, todo incluido' },
  fondo_fijo_arriendo: { nombre: 'Fondo de reposición sin cupo', ayuda: 'Cada mes, en las busetas que pagan arriendo' },
  seguro_contractual: { nombre: 'Seguro contractual', ayuda: 'Cada mes, de febrero a julio' },
  mensualidad: { nombre: 'Mensualidad', ayuda: 'La general; cada buseta puede tener la suya (en Mensualidades)' },
  porcentaje_empresa: { nombre: 'Administración (empresa)', ayuda: 'Sobre el producido', porcentaje: true },
  porcentaje_reposicion: { nombre: 'Fondo de reposición con cupo', ayuda: 'Sobre el producido', porcentaje: true },
};

const GRUPOS = [
  { titulo: 'Nómina del conductor (cada mes)', claves: ['salario_conductor', 'prestaciones_conductor', 'seguridad_social_conductor'], total: true },
  { titulo: 'Otros fijos', claves: ['valor_relevo', 'fondo_fijo_arriendo', 'seguro_contractual'] },
  { titulo: 'Porcentajes', claves: ['porcentaje_empresa', 'porcentaje_reposicion'] },
  { titulo: 'Mensualidad', claves: ['mensualidad'] },
];

const aPorcentaje = (fraccion) => Math.round(fraccion * 10_000) / 100;
const textoValor = (clave, valor) =>
  valor == null ? 'Sin valor' : GASTOS[clave].porcentaje ? `${numero(aPorcentaje(valor))} %` : pesos(valor);
const mesDe = (fecha) => ({ anio: Number(fecha.slice(0, 4)), mes: Number(fecha.slice(5, 7)) });
const textoMes = (fecha) => {
  const { anio, mes } = mesDe(fecha);
  return nombreMes(anio, mes);
};
const aMesInput = ({ anio, mes }) => `${anio}-${String(mes).padStart(2, '0')}`;

// Lo que rige en un mes: la vigencia más reciente que empezó hasta ese mes.
const vigenteEn = (vigencias, periodo) => {
  const hasta = `${aMesInput(periodo)}-01`;
  return vigencias.filter((v) => v.vigenteDesde <= hasta).at(-1) ?? null;
};

// Salario, prestaciones, seguridad social y los demás valores fijos del cálculo
// del mes. Cada cambio rige desde el mes que se elija; los meses anteriores y los
// cerrados no cambian. `periodo`: el mes que se está viendo en Producido.
export function GastosFijos({ periodo, alGuardar }) {
  const consulta = useDatos('/producido/gastos-fijos');
  const [propios, setPropios] = useState(null);
  const gastos = propios ?? consulta.datos?.gastos;
  if (!gastos) return consulta.error ? <p className="error">{consulta.error}</p> : <Esqueleto lineas={6} />;

  const vigenciasDe = (clave) => gastos.filter((g) => g.clave === clave);
  const actualizar = (nuevos) => {
    setPropios(nuevos);
    alGuardar();
  };
  const nomina = GRUPOS[0].claves.reduce((t, c) => t + (vigenteEn(vigenciasDe(c), periodo)?.valor ?? 0), 0);

  return (
    <div className="formulario gastos-fijos">
      <p className="ayuda">
        Valores de {nombreMes(periodo.anio, periodo.mes)}. Al cambiar uno eliges desde qué mes rige: los meses de antes y
        los cerrados no cambian.
      </p>
      {GRUPOS.map((g) => (
        <section key={g.titulo} className="gastos-fijos-grupo">
          <h3>{g.titulo}</h3>
          {g.claves.map((clave) => (
            <GastoFijo
              key={clave}
              clave={clave}
              vigencias={vigenciasDe(clave)}
              periodo={periodo}
              alActualizar={actualizar}
            />
          ))}
          {g.total && (
            <p className="gastos-fijos-total">
              <span>Total nómina</span>
              <strong>{pesos(nomina)}</strong>
            </p>
          )}
        </section>
      ))}
    </div>
  );
}

function GastoFijo({ clave, vigencias, periodo, alActualizar }) {
  const { nombre, ayuda, porcentaje } = GASTOS[clave];
  const vigente = vigenteEn(vigencias, periodo);
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState(null);
  const [desde, setDesde] = useState(aMesInput(periodo));
  const { enviando, error, campos, enviar } = useEnvio();
  const primero = vigencias[0]?.id;

  function abrir() {
    setValor(vigente ? (porcentaje ? String(aPorcentaje(vigente.valor)).replace('.', ',') : vigente.valor) : null);
    setDesde(aMesInput(periodo));
    setEditando(true);
  }

  async function guardar(e) {
    e.preventDefault();
    const { anio, mes } = mesDe(desde || '');
    const r = await enviar(() =>
      api(`/producido/gastos-fijos/${clave}`, {
        method: 'PUT',
        cuerpo: { valor: porcentaje ? String(valor ?? '').replace(',', '.') : valor, anio, mes },
      }),
    );
    if (!r) return;
    setEditando(false);
    alActualizar(r.gastos);
    avisar(`${nombre} guardado`);
  }

  async function quitar(v) {
    if (
      !(await confirmar({
        titulo: `¿Quitar el cambio desde ${textoMes(v.vigenteDesde)}?`,
        texto: 'Vuelve a regir el valor anterior.',
        aceptar: 'Quitar',
      }))
    )
      return;
    const r = await enviar(() => api(`/producido/gastos-fijos/${v.id}`, { method: 'DELETE' }));
    if (r) alActualizar(r.gastos);
  }

  return (
    <div className="gasto-fijo">
      <div className="gasto-fijo-cabeza">
        <div>
          <strong>{nombre}</strong>
          {ayuda && <small>{ayuda}</small>}
        </div>
        <span className="numero">{textoValor(clave, vigente?.valor)}</span>
        {!editando && (
          <button type="button" className="boton-enlace" onClick={abrir}>
            Cambiar
          </button>
        )}
      </div>

      {error && !Object.keys(campos).length && <p className="error">{error}</p>}

      {editando && (
        <form className="gasto-fijo-formulario" onSubmit={guardar} noValidate>
          <div className="fila">
            {porcentaje ? (
              <CampoTexto
                etiqueta="Nuevo porcentaje (%)"
                inputMode="decimal"
                valor={valor}
                alCambiar={setValor}
                error={campos.valor}
                autoFocus
              />
            ) : (
              <CampoPesos etiqueta="Nuevo valor" valor={valor} alCambiar={setValor} error={campos.valor} autoFocus />
            )}
            <CampoTexto
              etiqueta="Desde el mes"
              type="month"
              valor={desde}
              alCambiar={setDesde}
              error={campos.anio || campos.mes}
            />
          </div>
          <div className="acciones">
            <button type="submit" className="boton-principal" disabled={enviando || valor == null || valor === ''}>
              {enviando ? 'Guardando…' : 'Guardar'}
            </button>
            <button type="button" className="boton-enlace" onClick={() => setEditando(false)}>
              Cancelar
            </button>
          </div>
        </form>
      )}

      {vigencias.length > 1 && (
        <ul className="gasto-fijo-historial" aria-label={`Cambios de ${nombre}`}>
          {vigencias.map((v) => (
            <li key={v.id}>
              <span>Desde {textoMes(v.vigenteDesde)}</span>
              <span className="numero">{textoValor(clave, v.valor)}</span>
              {v.id !== primero ? (
                <button type="button" className="boton-enlace" disabled={enviando} onClick={() => quitar(v)}>
                  Quitar
                </button>
              ) : (
                <span />
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
