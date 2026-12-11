import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { api } from '../../compartido/api.js';
import { Dialogo } from '../../compartido/ui/Dialogo.jsx';
import { SelectorFichas } from '../../compartido/ui/SelectorFichas.jsx';
import { SelectorMes } from '../../compartido/ui/SelectorMes.jsx';
import { mesActual, nombreMes } from '../../compartido/utilidades/formato.js';
import { EncabezadoMes } from './EncabezadoMes.jsx';
import { useDatos } from '../../compartido/utilidades/useDatos.js';
import { SeccionColpass } from '../colpass/index.js';
import { AvisarConductor } from './AvisarConductor.jsx';
import { CalculoVueltas } from './CalculoVueltas.jsx';
import { CierreMes } from './CierreMes.jsx';
import { Conciliacion } from './Conciliacion.jsx';
import { CuadriculaMes } from './CuadriculaMes.jsx';
import { DescargarExcel } from './DescargarExcel.jsx';
import { DescargarInforme } from './DescargarInforme.jsx';
import { DescargarPdf } from './DescargarPdf.jsx';
import { DigitarPlanillas } from './DigitarPlanillas.jsx';
import { FormularioLiquidacion } from './FormularioLiquidacion.jsx';
import { GastosFijos } from './GastosFijos.jsx';
import { ImprimirConstancias } from './ImprimirConstancias.jsx';
import { LiquidacionCooperativa } from './LiquidacionCooperativa.jsx';
import { PegarExcel } from './PegarExcel.jsx';
import { ResumenMes } from './ResumenMes.jsx';
import { TarifasRutas } from './TarifasRutas.jsx';
import './producido.css';
import { avisar, confirmar } from '../../compartido/ui/avisos.js';
import { Esqueleto } from '../../compartido/ui/Avisos.jsx';

// Registro del producido: el admin elige buseta y mes, digita cada día en la
// cuadrícula (o pega la planilla de Excel) y ve el resumen del mes al lado.
// Con ?busetaId=&anio=&mes= (ej. el aviso de "Falta cerrar octubre") abre esa buseta y ese mes.
function delEnlace(parametros) {
  const busetaId = Number(parametros.get('busetaId')) || null;
  const anio = Number(parametros.get('anio'));
  const mes = Number(parametros.get('mes'));
  return { busetaId, periodo: anio >= 2020 && mes >= 1 && mes <= 12 ? { anio, mes } : null };
}

export function PaginaProducido() {
  const [parametros] = useSearchParams();
  const busetas = useDatos('/busetas').datos?.busetas.filter((b) => b.activo);
  const rutas = useDatos('/producido/rutas');
  const [busetaElegida, setBusetaElegida] = useState(() => delEnlace(parametros).busetaId);
  const [periodo, setPeriodo] = useState(() => delEnlace(parametros).periodo ?? mesActual());
  // ?gastos=1 (ej. el pendiente del seguro contractual) abre Gastos fijos.
  const [dialogo, setDialogo] = useState(() => (parametros.get('gastos') ? { tipo: 'gastos' } : null)); // { tipo: 'vueltas' | 'excel' | 'tarifas' | 'gastos', ... }

  const busetaId = busetaElegida ?? busetas?.[0]?.id ?? null;
  const ruta = busetaId ? `/producido?busetaId=${busetaId}&anio=${periodo.anio}&mes=${periodo.mes}` : null;
  const consulta = useDatos(ruta);

  // Cada guardado devuelve el mes completo recalculado: se usa en vez de la consulta.
  // Mientras carga otra buseta o mes, useDatos devuelve los datos anteriores:
  // solo se muestran si corresponden a lo elegido, para no editar el mes equivocado.
  const [actualizado, setActualizado] = useState({ ruta: null, mes: null });
  const coincide = (m) => m && m.buseta.id === busetaId && m.anio === periodo.anio && m.mes === periodo.mes;
  const mes = actualizado.ruta === ruta ? actualizado.mes : coincide(consulta.datos) ? consulta.datos : null;
  const alActualizar = (nuevo) => setActualizado({ ruta, mes: nuevo });
  const cerrarDialogo = () => setDialogo(null);
  // Al cambiar un gasto fijo, el mes abierto se vuelve a calcular.
  const recalcular = () => {
    setActualizado({ ruta: null, mes: null });
    consulta.recargar();
  };

  // Quita la liquidación de la cooperativa: el mes vuelve a quedar abierto.
  async function reabrir() {
    if (
      !(await confirmar({
        titulo: '¿Quitar la liquidación?',
        texto: 'El mes vuelve a quedar abierto y se calcula con los días.',
        aceptar: 'Quitar',
        peligro: true,
      }))
    )
      return;
    try {
      alActualizar(
        await api(`/producido/${mes.buseta.id}/liquidacion?anio=${mes.anio}&mes=${mes.mes}`, { method: 'DELETE' }),
      );
    } catch (err) {
      avisar(err.message, { tipo: 'error' });
    }
  }

  return (
    <>
      <div className="titulo-pagina">
        <div>
          <h1>Producido</h1>
          <p className="subtitulo">Registro diario de cada buseta y resumen del mes.</p>
        </div>
      </div>

      {/* Herramientas en tres grupos: registrar, descargar y ajustes. */}
      <div className="prod-herramientas">
        <div className="prod-grupo">
          <span className="prod-grupo-titulo">Registrar</span>
          <div className="prod-grupo-botones">
            <button
              type="button"
              className="boton-secundario-oscuro"
              disabled={!mes || mes.cerrado || !rutas.datos}
              onClick={() => setDialogo({ tipo: 'planillas' })}
            >
              Digitar planillas
            </button>
            <button
              type="button"
              className="boton-secundario-oscuro"
              disabled={!mes || mes.cerrado}
              onClick={() => setDialogo({ tipo: 'excel' })}
            >
              Pegar desde Excel
            </button>
            <button
              type="button"
              className="boton-secundario-oscuro"
              disabled={!mes}
              onClick={() => setDialogo({ tipo: 'liquidacion' })}
            >
              Liquidación de la cooperativa
            </button>
          </div>
        </div>
        <div className="prod-grupo">
          <span className="prod-grupo-titulo">Descargar</span>
          <div className="prod-grupo-botones">
            <DescargarPdf mes={mes} texto="PDF" />
            <DescargarExcel mes={mes} texto="Excel" />
            <DescargarInforme
              mes={mes}
              rutaAnterior={
                mes &&
                `/producido?busetaId=${mes.buseta.id}&anio=${mes.mes === 1 ? mes.anio - 1 : mes.anio}&mes=${mes.mes === 1 ? 12 : mes.mes - 1}`
              }
            />
            <ImprimirConstancias busetas={busetas ?? []} periodo={periodo} texto="Constancias" />
          </div>
        </div>
        <div className="prod-grupo">
          <span className="prod-grupo-titulo">Ajustes</span>
          <div className="prod-grupo-botones">
            <button
              type="button"
              className="boton-secundario-oscuro"
              disabled={!rutas.datos}
              onClick={() => setDialogo({ tipo: 'tarifas' })}
            >
              Tarifas de rutas
            </button>
            <button type="button" className="boton-secundario-oscuro" onClick={() => setDialogo({ tipo: 'gastos' })}>
              Gastos fijos
            </button>
          </div>
        </div>
      </div>

      <div className="prod-filtros">
        {busetas && busetas.length > 0 && (
          <SelectorFichas
            etiqueta="Buseta"
            valor={busetaId}
            alCambiar={setBusetaElegida}
            opciones={busetas.map((b) => ({ valor: b.id, texto: b.numeroInterno, detalle: b.placa }))}
          />
        )}
        <SelectorMes valor={periodo} alCambiar={setPeriodo} />
      </div>

      {busetas?.length === 0 && <p className="vacio">Primero registra una buseta en el módulo Busetas.</p>}
      {consulta.error && <p className="error">{consulta.error}</p>}
      {ruta && !mes && <Esqueleto />}

      {mes && (
        <>
          <EncabezadoMes mes={mes}>
            <CierreMes key={`cierre-${mes.buseta.id}-${mes.anio}-${mes.mes}`} mes={mes} alActualizar={alActualizar} />
            <AvisarConductor key={`${mes.buseta.id}-${mes.anio}-${mes.mes}`} mes={mes} />
          </EncabezadoMes>
          {!mes.buseta.conductor && !mes.cerrado && (
            <p className="aviso prod-sin-conductor">
              Asigna un conductor a esta buseta (módulo Conductores) para poder registrar su producido.
            </p>
          )}

          <div className="producido-cuerpo">
            <CuadriculaMes
              mes={mes}
              alActualizar={alActualizar}
              abrirVueltas={(info, aplicar) => setDialogo({ tipo: 'vueltas', info, aplicar })}
              rutas={(rutas.datos?.rutas ?? []).filter((r) => r.activo)}
            />
            {mes.liquidacion ? (
              <LiquidacionCooperativa
                liquidacion={mes.liquidacion}
                anio={mes.anio}
                mes={mes.mes}
                acciones={
                  <div className="liquidacion-acciones">
                    <button type="button" className="boton-enlace" onClick={() => setDialogo({ tipo: 'liquidacion' })}>
                      Corregir
                    </button>
                    <button type="button" className="boton-enlace" onClick={reabrir}>
                      Quitar la liquidación (reabrir el mes)
                    </button>
                  </div>
                }
              />
            ) : (
              <ResumenMes mes={mes} alActualizar={alActualizar} />
            )}
          </div>

          {mes.conciliacion && <Conciliacion conciliacion={mes.conciliacion} />}

          <SeccionColpass key={mes.buseta.id} busetaId={mes.buseta.id} cambio={mes.resumen.peajes} />
        </>
      )}

      <Dialogo
        abierto={dialogo?.tipo === 'vueltas'}
        titulo={dialogo?.info ? `Vueltas del día ${dialogo.info.dia}` : 'Vueltas'}
        alCerrar={cerrarDialogo}
      >
        {rutas.datos && (
          <CalculoVueltas
            rutas={rutas.datos.rutas}
            alAplicar={(peajes, salidas) => {
              dialogo.aplicar(peajes, salidas);
              cerrarDialogo();
            }}
          />
        )}
      </Dialogo>

      <Dialogo
        abierto={dialogo?.tipo === 'planillas'}
        titulo={mes ? `Planillas · ${mes.buseta.numeroInterno} · ${nombreMes(mes.anio, mes.mes)}` : 'Planillas'}
        alCerrar={cerrarDialogo}
      >
        {mes && rutas.datos && dialogo?.tipo === 'planillas' && (
          <DigitarPlanillas
            key={`${mes.buseta.id}-${mes.anio}-${mes.mes}`}
            mes={mes}
            rutas={rutas.datos.rutas}
            alActualizar={alActualizar}
          />
        )}
      </Dialogo>

      <Dialogo abierto={dialogo?.tipo === 'excel'} titulo="Pegar desde Excel" alCerrar={cerrarDialogo}>
        {mes && <PegarExcel mes={mes} alActualizar={alActualizar} alTerminar={cerrarDialogo} />}
      </Dialogo>

      <Dialogo abierto={dialogo?.tipo === 'liquidacion'} titulo="Liquidación de la cooperativa" alCerrar={cerrarDialogo}>
        {mes && (
          <FormularioLiquidacion
            mes={mes}
            alGuardar={(nuevo) => {
              alActualizar(nuevo);
              cerrarDialogo();
            }}
          />
        )}
      </Dialogo>

      <Dialogo abierto={dialogo?.tipo === 'tarifas'} titulo="Tarifas de rutas" alCerrar={cerrarDialogo}>
        {rutas.datos && <TarifasRutas rutas={rutas.datos.rutas} alGuardar={rutas.recargar} />}
      </Dialogo>

      <Dialogo abierto={dialogo?.tipo === 'gastos'} titulo="Gastos fijos" alCerrar={cerrarDialogo}>
        {dialogo?.tipo === 'gastos' && <GastosFijos periodo={periodo} alGuardar={recalcular} />}
      </Dialogo>
    </>
  );
}
