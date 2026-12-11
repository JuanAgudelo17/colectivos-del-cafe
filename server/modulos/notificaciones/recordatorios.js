// Qué recordatorios le tocan a cada usuario hoy. Función pura (sin base de
// datos): recibe el estado de la flota y devuelve la lista de avisos. Cada aviso
// lleva una `clave` para no repetirlo (la base de datos ignora las repetidas).
//
//   Documentos: al quedar a 30, 7 y 1 día(s) de vencer, y al vencerse.
//   Mantenimiento: cuando un tipo pasa a "pronto" y cuando pasa a "vencido".
//   Kilometraje: una vez por semana si no se reporta hace más de 7 días (solo conductor).
//   Colpass: una vez por semana si hay peajes por entregar al propietario.
//   Producido: si el admin cargó días en las últimas 24 h (solo al conductor).
//   Cierre del mes: del 1 al 5, si el mes anterior tiene producido sin cerrar
//   (solo a los admin): el primer día que se revise y otra vez el día 5.
//   Mensualidad: a quien la paga, 3 días antes de vencer y cada semana si está vencida.
//   Producido bajo (solo admin, semanal): últimos 3 días de una buseta bajo la meta.
//   Pendientes (solo admin, una vez por semana): lo que falta para dejar todo al
//   día (pendientes.js), en un solo aviso.
//
// Le llegan al conductor de la buseta y a todos los admin activos.
import { diasEntre } from '../../compartido/fecha.js';

const NOMBRES_DOCUMENTO = {
  soat: 'SOAT',
  tecnomecanica: 'Tecnomecánica',
  tarjetaOperacion: 'Tarjeta de operación',
  polizaRcc: 'Póliza contractual (RCC)',
  polizaRce: 'Póliza extracontractual (RCE)',
  extintor: 'Extintor',
};

const DIAS_KILOMETRAJE = 7;
const DIA_ULTIMO_RECORDATORIO_CIERRE = 5;

const fechaCorta = (iso) => iso.split('-').reverse().join('/');
const pesos = (valor) => `$ ${new Intl.NumberFormat('es-CO').format(valor)}`;
const km = (valor) => `${new Intl.NumberFormat('es-CO').format(valor)} km`;

// Mes anterior al de `hoy` ('YYYY-MM-DD'): { anio, mes }.
export function mesAnteriorA(hoy) {
  const [anio, mes] = hoy.split('-').map(Number);
  return mes === 1 ? { anio: anio - 1, mes: 12 } : { anio, mes: mes - 1 };
}

const nombreDelMes = (anio, mes) =>
  new Intl.DateTimeFormat('es-CO', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(anio, mes - 1, 1)));

// "2033", "2033 y 2007", "2033, 2007 y 2041"
const enLista = (nombres) =>
  nombres.length === 1 ? nombres[0] : `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`;

// Lunes de la semana de `hoy` ('YYYY-MM-DD'): los avisos semanales usan la semana en la clave.
export function lunesDe(hoy) {
  const fecha = new Date(`${hoy}T12:00:00Z`);
  const desdeLunes = (fecha.getUTCDay() + 6) % 7;
  return new Date(fecha.getTime() - desdeLunes * 86_400_000).toISOString().slice(0, 10);
}

// En qué tramo está un documento (null = todavía no hay que avisar).
function tramoDocumento(dias) {
  if (dias < 0) return 'vencido';
  if (dias <= 1) return '1';
  if (dias <= 7) return '7';
  if (dias <= 30) return '30';
  return null;
}

function cuandoVence(dias) {
  if (dias < 0) return 'se venció';
  if (dias === 0) return 'vence hoy';
  if (dias === 1) return 'vence mañana';
  return `vence en ${dias} días`;
}

function textoMantenimiento({ estado, kmRestantes, dias }) {
  const partes = [];
  if (kmRestantes !== null) partes.push(kmRestantes < 0 ? `se pasó por ${km(-kmRestantes)}` : `faltan ${km(kmRestantes)}`);
  if (dias !== null) partes.push(dias < 0 ? `venció hace ${-dias} días` : `faltan ${dias} días`);
  const detalle = partes.join(' o ');
  return estado === 'vencido' ? `Ya toca: ${detalle}.` : `Toca pronto: ${detalle}.`;
}

/**
 * @param {object} p
 * @param {string} p.hoy  'YYYY-MM-DD' (Bogotá)
 * @param {Array<{id, rol, busetaId}>} p.usuarios  usuarios activos
 * @param {Array<{id, numeroInterno, activo, documentos}>} p.busetas
 * @param {Array<{id, kilometraje, estados}>} p.flota  estado de mantenimiento por buseta
 * @param {Array<{busetaId, total}>} p.colpass  peajes pendientes por entregar
 * @param {Array<{busetaId, dias, desde, hasta, producido}>} [p.producidoNuevo]  días cargados en las últimas 24 h
 * @param {{anio, mes, busetas: Array<{busetaId, numeroInterno}>}} [p.porCerrar]  mes anterior con producido sin cerrar
 * @param {Array<{titulo}>} [p.pendientes]  lo que el admin tiene pendiente (pendientesDelAdmin)
 * @param {Array<{busetaId, paga, actual, mesesVencidos, deuda}>} [p.mensualidades]  estado de cada mensualidad
 * @param {Array<{busetaId, numeroInterno, meta, dias}>} [p.bajoMeta]  busetas con 3 días por debajo de la meta
 */
// Agrega la buseta a la dirección (antes del #): el propietario puede tener varias.
function conBuseta(url, busetaId) {
  const [ruta, ancla] = url.split('#');
  const unir = ruta.includes('?') ? '&' : '?';
  return `${ruta}${unir}buseta=${busetaId}${ancla ? `#${ancla}` : ''}`;
}

export function armarRecordatorios({
  hoy,
  usuarios,
  busetas,
  flota,
  colpass,
  producidoNuevo = [],
  porCerrar = null,
  pendientes = [],
  mensualidades = [],
  bajoMeta = [],
}) {
  const admins = usuarios.filter((u) => u.rol === 'admin');
  const conductorDe = (busetaId) => usuarios.find((u) => u.rol === 'conductor' && u.busetaId === busetaId);
  const propietarioDe = (buseta) =>
    buseta.propietario && usuarios.find((u) => u.id === buseta.propietario.id && u.rol !== 'admin');
  const semana = lunesDe(hoy);
  const avisos = [];

  // Arma el aviso para cada destinatario; `url` depende del rol. El propietario ve
  // lo mismo que el conductor (con la buseta en la dirección, porque puede tener
  // varias), salvo lo que es solo tarea del conductor (`paraPropietario: false`).
  const avisar = ({
    buseta,
    clave,
    tipo,
    titulo,
    tituloPropietario = titulo,
    cuerpo,
    urlConductor,
    urlAdmin,
    soloConductor = false,
    paraPropietario = true,
  }) => {
    const conductor = conductorDe(buseta.id);
    if (conductor && urlConductor) {
      avisos.push({ usuarioId: conductor.id, clave, tipo, titulo, cuerpo: cuerpo.conductor, url: urlConductor });
    }
    const propietario = paraPropietario && propietarioDe(buseta);
    // Si el dueño es el mismo conductor, ya le llegó como conductor.
    if (propietario && urlConductor && propietario.id !== conductor?.id) {
      avisos.push({
        usuarioId: propietario.id,
        clave,
        tipo,
        titulo: tituloPropietario,
        cuerpo: cuerpo.propietario ?? cuerpo.conductor,
        url: conBuseta(urlConductor, buseta.id),
      });
    }
    if (soloConductor) return;
    for (const admin of admins) {
      avisos.push({ usuarioId: admin.id, clave, tipo, titulo, cuerpo: cuerpo.admin, url: urlAdmin });
    }
  };

  for (const buseta of busetas.filter((b) => b.activo)) {
    const etiqueta = `la ${buseta.numeroInterno}`;
    const fichaAdmin = `/admin/busetas/${buseta.id}`;

    // ---- Documentos
    for (const [clave, nombre] of Object.entries(NOMBRES_DOCUMENTO)) {
      const documento = buseta.documentos?.[clave];
      if (!documento?.fecha) continue;
      const tramo = tramoDocumento(documento.dias);
      if (!tramo) continue;
      const vencido = tramo === 'vencido';
      avisar({
        buseta,
        clave: `doc:${buseta.id}:${clave}:${documento.fecha}:${tramo}`,
        tipo: 'documento',
        titulo: `${nombre} de ${etiqueta} ${cuandoVence(documento.dias)}`,
        cuerpo: {
          conductor: vencido
            ? `Venció el ${fechaCorta(documento.fecha)}. Avísale al administrador para renovarlo.`
            : `Vence el ${fechaCorta(documento.fecha)}. Avísale al administrador para renovarlo a tiempo.`,
          admin: vencido
            ? `Venció el ${fechaCorta(documento.fecha)}. Renuévalo y actualiza la fecha.`
            : `Vence el ${fechaCorta(documento.fecha)}.`,
        },
        urlConductor: '/conductor/documentos',
        urlAdmin: fichaAdmin,
      });
    }

    const mantenimiento = flota.find((f) => f.id === buseta.id);

    // ---- Mantenimiento (pronto / vencido), una vez por estado y por registro
    for (const e of mantenimiento?.estados ?? []) {
      if (e.estado !== 'pronto' && e.estado !== 'vencido') continue;
      avisar({
        buseta,
        clave: `mant:${buseta.id}:${e.tipo}:${e.ultimo?.id ?? 'nunca'}:${e.estado}`,
        tipo: 'mantenimiento',
        titulo: `${e.nombre} de ${etiqueta}`,
        cuerpo: { conductor: textoMantenimiento(e), admin: textoMantenimiento(e) },
        urlConductor: '/conductor#mantenimiento',
        urlAdmin: fichaAdmin,
      });
    }

    // ---- Kilometraje sin reportar (solo al conductor, una vez por semana)
    const ultimoKm = mantenimiento?.kilometraje?.fecha;
    if (!ultimoKm || diasEntre(ultimoKm, hoy) > DIAS_KILOMETRAJE) {
      avisar({
        buseta,
        clave: `km:${buseta.id}:${semana}`,
        tipo: 'kilometraje',
        titulo: 'Registra el kilometraje de tu buseta',
        cuerpo: {
          conductor: ultimoKm
            ? `El último reporte fue el ${fechaCorta(ultimoKm)}. Así sabemos cuándo toca cada mantenimiento.`
            : 'Todavía no lo has reportado. Así sabemos cuándo toca cada mantenimiento.',
        },
        urlConductor: '/conductor#mantenimiento',
        soloConductor: true,
        paraPropietario: false,
      });
    }

    // ---- Producido cargado ayer (solo al conductor, una vez por día)
    const cargado = producidoNuevo.find((p) => p.busetaId === buseta.id);
    if (cargado) {
      const rango =
        cargado.desde === cargado.hasta
          ? `del ${fechaCorta(cargado.desde)}`
          : `del ${fechaCorta(cargado.desde)} al ${fechaCorta(cargado.hasta)}`;
      avisar({
        buseta,
        clave: `producido:${buseta.id}:${hoy}`,
        tipo: 'producido',
        titulo: cargado.dias === 1 ? 'Se cargó tu producido de 1 día' : `Se cargó tu producido de ${cargado.dias} días`,
        tituloPropietario: `Se cargó el producido de ${etiqueta} (${cargado.dias} ${cargado.dias === 1 ? 'día' : 'días'})`,
        cuerpo: { conductor: `Producido ${rango}: ${pesos(cargado.producido)}. Mira el detalle y en qué se gastó.` },
        urlConductor: `/conductor/mi-producido?anio=${cargado.hasta.slice(0, 4)}&mes=${Number(cargado.hasta.slice(5, 7))}`,
        soloConductor: true,
      });
    }

    // ---- Peajes Colpass por entregar (una vez por semana)
    const pendiente = colpass.find((c) => c.busetaId === buseta.id);
    if (pendiente?.total > 0) {
      avisar({
        buseta,
        clave: `colpass:${buseta.id}:${semana}`,
        tipo: 'colpass',
        titulo: `Peajes Colpass por entregar: ${pesos(pendiente.total)}`,
        cuerpo: {
          conductor: 'Es la plata de los peajes que guardas para el propietario. Cuando la entregues, regístrala.',
          propietario: `El conductor de ${etiqueta} tiene esa plata de peajes Colpass por entregarte.`,
          admin: `El conductor de ${etiqueta} tiene ${pesos(pendiente.total)} de peajes Colpass por entregar.`,
        },
        urlConductor: '/conductor/mi-producido/peajes',
        urlAdmin: '/admin/producido',
      });
    }
  }

  // ---- Cierre del mes anterior (solo admin): del 1 al 5, si quedó algo sin cerrar
  const dia = Number(hoy.slice(8));
  if (porCerrar?.busetas.length && dia <= DIA_ULTIMO_RECORDATORIO_CIERRE) {
    const { anio, mes } = porCerrar;
    const nombre = nombreDelMes(anio, mes);
    const numeros = porCerrar.busetas.map((b) => b.numeroInterno);
    const vez = dia === DIA_ULTIMO_RECORDATORIO_CIERRE ? 'ultimo' : 'primero';
    for (const admin of admins) {
      avisos.push({
        usuarioId: admin.id,
        clave: `cierre:${anio}-${mes}:${vez}`,
        tipo: 'producido',
        titulo: `Falta cerrar ${nombre}${vez === 'ultimo' ? ' (recordatorio)' : ''}`,
        cuerpo:
          numeros.length === 1
            ? `La ${numeros[0]} tiene producido de ${nombre} sin cerrar. Revísalo y toca "Cerrar el mes".`
            : `${enLista(numeros)} tienen producido de ${nombre} sin cerrar. Revísalos y toca "Cerrar el mes".`,
        url: `/admin/producido?busetaId=${porCerrar.busetas[0].busetaId}&anio=${anio}&mes=${mes}`,
      });
    }
  }

  // ---- Mensualidad: por vencer (3 días antes) y vencida (una vez por semana), a quien la paga
  for (const m of mensualidades) {
    const buseta = busetas.find((b) => b.id === m.busetaId);
    if (!buseta) continue;
    const quien = m.paga === 'propietario' ? propietarioDe(buseta) : conductorDe(buseta.id);
    if (!quien) continue;
    const url = m.paga === 'propietario' ? conBuseta('/conductor', buseta.id) : '/conductor';
    if (m.mesesVencidos > 0) {
      avisos.push({
        usuarioId: quien.id,
        clave: `mens:${buseta.id}:vencida:${semana}`,
        tipo: 'mensualidad',
        titulo: m.mesesVencidos === 1 ? 'Tienes la mensualidad vencida' : `Tienes ${m.mesesVencidos} mensualidades vencidas`,
        cuerpo: `Debes ${pesos(m.deuda)} de la ${buseta.numeroInterno}.`,
        url,
      });
    } else if (m.actual?.estado === 'pendiente' && diasEntre(hoy, m.actual.vence) <= 3) {
      avisos.push({
        usuarioId: quien.id,
        clave: `mens:${buseta.id}:${m.actual.anio}-${m.actual.mes}:pronto`,
        tipo: 'mensualidad',
        titulo: `Tu mensualidad vence el ${fechaCorta(m.actual.vence)}`,
        cuerpo: `${pesos(m.actual.valor)} de la ${buseta.numeroInterno}.`,
        url,
      });
    }
  }

  // ---- Producido bajo (solo admin, una vez por semana por buseta)
  for (const b of bajoMeta) {
    for (const admin of admins) {
      avisos.push({
        usuarioId: admin.id,
        clave: `bajo:${b.busetaId}:${semana}`,
        tipo: 'producido',
        titulo: `La ${b.numeroInterno} va por debajo de la meta`,
        cuerpo: `Sus últimos 3 días: ${b.dias.map((d) => pesos(d.ingreso)).join(', ')}. La meta del día es ${pesos(b.meta)}.`,
        url: `/admin/producido?busetaId=${b.busetaId}`,
      });
    }
  }

  // ---- Pendientes del admin (una vez por semana): fechas de documentos, seguro,
  // kilometraje, busetas sin conductor y meses sin cerrar, en un solo aviso.
  if (pendientes.length) {
    for (const admin of admins) {
      avisos.push({
        usuarioId: admin.id,
        clave: `pendientes:${semana}`,
        tipo: 'pendientes',
        titulo: pendientes.length === 1 ? 'Tienes 1 pendiente' : `Tienes ${pendientes.length} pendientes`,
        cuerpo: pendientes.map((p) => p.titulo).join(' · '),
        url: '/admin#pendientes',
      });
    }
  }

  return avisos;
}
