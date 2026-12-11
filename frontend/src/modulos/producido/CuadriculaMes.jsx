import { useState } from 'react';
import { api } from '../../compartido/api.js';
import { diasDelMes, hoyBogota, numero } from '../../compartido/utilidades/formato.js';
import { COLUMNAS } from './planilla.js';
import { expandirAtajo, salidasDePeajes } from './atajos.js';
import { revisarDia } from './revisarDia.js';
import { confirmar } from '../../compartido/ui/avisos.js';

// Mueve el foco a otra celda (Enter y flechas, como en Excel). Devuelve si existía.
function moverFoco(fila, col) {
  const celda = document.querySelector(`[data-celda="${fila}-${col}"]`);
  if (!celda || celda.disabled) return false;
  celda.focus();
  return true;
}

// Celda de pesos: muestra "630.000" y al editar solo los dígitos. Con `expandir`,
// un número corto se completa (84 → 84.800) al salir, y mientras se escribe se ve
// en qué va a quedar. Al tomar el foco se desplaza hasta verse completa.
function CeldaPesos({ valor, alCambiar, fila, col, deshabilitada, etiqueta, expandir, alCompletar, pista }) {
  const [foco, setFoco] = useState(false);
  const completo = expandir ? expandir(valor) : valor;
  const extra = foco && valor !== '' && pista ? pista(completo) : null;
  const esAtajo = foco && valor !== '' && (completo !== valor || extra);
  return (
    <>
      <input
        className="celda"
        inputMode="numeric"
        autoComplete="off"
        aria-label={etiqueta}
        data-celda={`${fila}-${col}`}
        disabled={deshabilitada}
        value={foco ? valor : numero(valor)}
        onFocus={(e) => {
          setFoco(true);
          const celda = e.target;
          celda.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          requestAnimationFrame(() => celda.select());
        }}
        onBlur={() => {
          setFoco(false);
          if (alCompletar) alCompletar(completo);
          else if (completo !== valor) alCambiar(completo);
        }}
        onChange={(e) => alCambiar(e.target.value.replace(/\D/g, ''))}
        onKeyDown={(e) => {
          const { selectionStart: inicio, selectionEnd: fin, value } = e.target;
          const todoElegido = inicio === 0 && fin === value.length;
          if (e.key === 'Enter' || e.key === 'ArrowDown') {
            e.preventDefault();
            moverFoco(fila + 1, col);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            moverFoco(fila - 1, col);
          } else if (e.key === 'ArrowRight' && (fin === value.length || todoElegido)) {
            if (moverFoco(fila, col + 1)) e.preventDefault();
          } else if (e.key === 'ArrowLeft' && (inicio === 0 || todoElegido)) {
            if (moverFoco(fila, col - 1)) e.preventDefault();
          }
        }}
      />
      {esAtajo && (
        <span className="celda-atajo" aria-live="polite">
          {completo !== valor && `= $ ${numero(completo)}`}
          {completo !== valor && extra && ' · '}
          {extra}
        </span>
      )}
    </>
  );
}

// Un día: los valores guardados vienen del servidor; lo que se está editando
// vive en `cambios` hasta que la fila se guarda (al salir de ella).
function FilaDia({ info, indice, registro, busetaId, bloqueada, alActualizar, abrirVueltas, otrosIngresos, rutas }) {
  const [cambios, setCambios] = useState({});
  const [estado, setEstado] = useState({ tipo: 'listo' });

  const guardados = Object.fromEntries(
    COLUMNAS.map(([campo]) => [campo, registro && registro[campo] !== 0 ? String(registro[campo]) : '']),
  );
  const valores = { ...guardados, ...cambios };
  const relevo = cambios.relevo ?? registro?.relevo ?? false;
  const futuro = info.fecha > hoyBogota();
  const deshabilitada = bloqueada || futuro;

  const tarifasPeaje = rutas.map((r) => r.peajeTrayecto);
  const expandir = (campo) => (texto) => expandirAtajo(campo, texto, rutas);
  // Al llenar los peajes se llenan también las salidas de la fila (si están vacías).
  const salidasVacias = () => !Number(cambios.salidas ?? guardados.salidas);
  const completarPeajes = (peajes) =>
    setCambios((c) => {
      const nuevo = { ...c, peajes };
      const salidas = !Number(c.salidas ?? guardados.salidas) && salidasDePeajes(peajes, rutas);
      return salidas ? { ...nuevo, salidas: String(salidas) } : nuevo;
    });
  const pistaPeajes = (peajes) => {
    const salidas = salidasVacias() && salidasDePeajes(peajes, rutas);
    return salidas ? `salidas $ ${numero(salidas)}` : null;
  };

  async function guardar(extra = {}) {
    // Los atajos (84 → 84.800) se completan también aquí: el estado de la celda
    // puede no haberse actualizado todavía cuando la fila se guarda al salir.
    const todo = Object.fromEntries(
      Object.entries({ ...valores, relevo, ...extra }).map(([c, v]) => [c, c === 'relevo' ? v : expandirAtajo(c, v, rutas)]),
    );
    // Peajes nuevos sin salidas: se completan las salidas (la fila completa).
    if ((cambios.peajes !== undefined || extra.peajes !== undefined) && !Number(todo.salidas)) {
      const salidas = salidasDePeajes(todo.peajes, rutas);
      if (salidas) todo.salidas = String(salidas);
    }
    // Si cambió alguna cifra y hay algo raro, se avisa y se pide confirmar (no se bloquea).
    const cambioCifras = Object.keys({ ...cambios, ...extra }).some((c) => c !== 'relevo');
    const avisos = cambioCifras ? revisarDia(todo, { otrosIngresos, tarifasPeaje }) : [];
    if (
      avisos.length &&
      !(await confirmar({
        titulo: `Revisa el día ${info.dia} antes de guardar`,
        texto: `• ${avisos.join('\n• ')}`,
        aceptar: 'Guardar igual',
        cancelar: 'Revisar',
      }))
    ) {
      setEstado({ tipo: 'revisar', mensaje: avisos.join(' ') });
      return;
    }
    setEstado({ tipo: 'guardando' });
    try {
      const mes = await api(`/producido/${busetaId}/${info.fecha}`, {
        method: 'PUT',
        cuerpo: {
          ingreso: todo.ingreso,
          peajes: todo.peajes,
          salidas: todo.salidas,
          acpm: todo.acpm,
          acpmCredito: todo.acpmCredito,
          mantenimiento: registro?.mantenimiento ?? 0,
          observacion: registro?.observacion ?? null,
          relevo: todo.relevo,
        },
      });
      setCambios({});
      setEstado({ tipo: 'listo' });
      alActualizar(mes);
    } catch (err) {
      setEstado({ tipo: 'error', mensaje: err.message });
    }
  }

  const hayCambios = Object.keys(cambios).length > 0;

  return (
    <tr
      className={[futuro && 'fila-futura', relevo && 'fila-relevo', estado.tipo === 'error' && 'fila-error']
        .filter(Boolean)
        .join(' ')}
      onBlur={(e) => {
        if (hayCambios && !e.currentTarget.contains(e.relatedTarget)) guardar();
      }}
    >
      <th scope="row" className="col-dia">
        <span className="dia-numero">{info.dia}</span>
        <span className="dia-semana">{info.semana}</span>
      </th>
      {COLUMNAS.map(([campo, titulo], col) => (
        <td key={campo}>
          <CeldaPesos
            valor={valores[campo]}
            alCambiar={(v) => setCambios((c) => ({ ...c, [campo]: v }))}
            fila={indice}
            col={col}
            deshabilitada={deshabilitada}
            etiqueta={`${titulo} del día ${info.dia}`}
            expandir={expandir(campo)}
            alCompletar={campo === 'peajes' ? completarPeajes : undefined}
            pista={campo === 'peajes' ? pistaPeajes : undefined}
          />
        </td>
      ))}
      <td className="col-relevo">
        <label className="relevo" title="El conductor descansa y trabaja el reemplazo">
          <input
            type="checkbox"
            checked={relevo}
            disabled={deshabilitada}
            onChange={(e) => {
              // Se marca de una vez; si el guardado falla, la fila queda en error.
              const marcado = e.target.checked;
              setCambios((c) => ({ ...c, relevo: marcado }));
              guardar({ relevo: marcado });
            }}
          />
          <span className="sr">Relevo el día {info.dia}</span>
        </label>
      </td>
      <td className="col-acciones">
        <button
          type="button"
          className="boton-enlace"
          disabled={deshabilitada}
          onClick={() =>
            abrirVueltas(info, (peajes, salidas) => {
              setCambios((c) => ({ ...c, peajes: String(peajes), salidas: String(salidas) }));
              guardar({ peajes: String(peajes), salidas: String(salidas) });
            })
          }
        >
          Vueltas
        </button>
        <span className={`estado-fila estado-${estado.tipo}`} title={estado.mensaje}>
          {estado.tipo === 'guardando' && 'Guardando…'}
          {estado.tipo === 'error' && '⚠ No se guardó'}
          {estado.tipo === 'revisar' && 'Revisar · sin guardar'}
          {estado.tipo === 'listo' && hayCambios && 'Sin guardar'}
        </span>
      </td>
    </tr>
  );
}

// Cuadrícula del mes: un día por fila, como la planilla, con totales abajo.
export function CuadriculaMes({ mes, alActualizar, abrirVueltas, rutas = [] }) {
  const porFecha = Object.fromEntries(mes.dias.map((d) => [d.fecha, d]));
  // Totales de los días que se ven (no del resumen: con la liquidación de la
  // cooperativa el resumen trae sus valores, que pueden ser otros).
  const total = (campo) => mes.dias.reduce((t, d) => t + Number(d[campo] ?? 0), 0);
  const diasRelevo = mes.dias.filter((d) => d.relevo).length;

  return (
    <div className="cuadricula-contenedor">
      <table className="cuadricula">
        <thead>
          <tr>
            <th scope="col" className="col-dia">
              Día
            </th>
            {COLUMNAS.map(([campo, titulo]) => (
              <th key={campo} scope="col">
                {titulo}
              </th>
            ))}
            <th scope="col" className="col-relevo">
              Relevo
            </th>
            <th scope="col" className="col-acciones">
              <span className="sr">Acciones</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {diasDelMes(mes.anio, mes.mes).map((info, i) => (
            <FilaDia
              key={info.fecha}
              info={info}
              indice={i}
              registro={porFecha[info.fecha]}
              busetaId={mes.buseta.id}
              bloqueada={mes.cerrado}
              alActualizar={alActualizar}
              abrirVueltas={abrirVueltas}
              otrosIngresos={mes.dias.filter((d) => d.fecha !== info.fecha && d.ingreso > 0).map((d) => Number(d.ingreso))}
              rutas={rutas}
            />
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Total</th>
            <td>{numero(total('ingreso'))}</td>
            <td>{numero(total('peajes'))}</td>
            <td>{numero(total('salidas'))}</td>
            <td>{numero(total('acpm'))}</td>
            <td>{numero(total('acpmCredito'))}</td>
            <td className="col-relevo">{diasRelevo || ''}</td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
