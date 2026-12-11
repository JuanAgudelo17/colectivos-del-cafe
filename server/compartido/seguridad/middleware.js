import { ErrorHttp, noAutenticado, prohibido } from '../http/errores.js';
import { COOKIE_SESION, borrarCookieSesion, leerCookie, ponerCookieSesion, verificarToken } from './sesion.js';

// Usuario activo de una sesión. Se consulta en cada petición para que
// desactivar a alguien o cambiar su contraseña le corte el acceso de inmediato.
async function buscarUsuarioSesion(db, id) {
  const { rows } = await db.query(
    `SELECT u.id, u.usuario, u.nombre, u.rol,
            u.buseta_id             AS "busetaId",
            u.debe_cambiar_password AS "debeCambiarPassword",
            u.sesion_version        AS "sesionVersion",
            COALESCE(
              (SELECT json_agg(json_build_object('id', b.id, 'numeroInterno', b.numero_interno, 'placa', b.placa)
                               ORDER BY b.numero_interno)
                 FROM buseta b
                WHERE b.propietario_id = u.id AND b.activo),
              '[]'::json)          AS propias,
            (SELECT json_build_object('id', b.id, 'numeroInterno', b.numero_interno, 'placa', b.placa)
               FROM buseta b WHERE b.id = u.buseta_id) AS asignada
       FROM usuario u
      WHERE u.id = $1 AND u.activo`,
    [id],
  );
  return rows[0] ?? null;
}

// El usuario como lo ve la app (lo que devuelven /auth/yo y el login). Propietario:
// sus busetas y la elegida (`pedida`, del encabezado X-Buseta) si es suya; si no,
// la primera. Así todo lo del conductor le sirve igual, una buseta a la vez.
// Conductor que además es dueño de busetas: ve la suya como conductor y las otras
// como dueño, con el mismo selector (`busetas` = la asignada + las propias).
export async function usuarioDeSesion(db, id, pedida = null) {
  const encontrado = await buscarUsuarioSesion(db, id);
  if (!encontrado) return null;
  const { propias: crudas, asignada, ...usuario } = encontrado;
  const propias = (crudas ?? []).map((b) => ({ ...b, id: Number(b.id) }));
  usuario.busetaAsignada = usuario.busetaId;
  if (usuario.rol === 'propietario' || propias.length > 0) {
    const conAsignada = asignada && !propias.some((b) => b.id === Number(asignada.id));
    usuario.busetas = [...(conAsignada ? [{ ...asignada, id: Number(asignada.id) }] : []), ...propias];
    usuario.busetasPropias = propias.map((b) => b.id);
    const elegida = usuario.busetas.find((b) => b.id === Number(pedida));
    usuario.busetaId = (elegida ?? usuario.busetas[0])?.id ?? null;
  }
  return usuario;
}

// Exige una sesión válida y deja el usuario en req.usuario.
// Renueva la cookie en cada petición (expiración por inactividad), salvo las que
// el navegador hace solo en segundo plano (encabezado X-Segundo-Plano: 1, ej. la
// campanita cada 5 min): si no, con la app abierta la sesión nunca vencería.
export async function autenticar(req, res, next) {
  const token = leerCookie(req, COOKIE_SESION);
  const sesion = token && (await verificarToken(token));
  const encontrado = sesion && (await usuarioDeSesion(req.app.locals.db, sesion.id, req.get('x-buseta')));

  // Token de antes del último cambio de contraseña → ya no sirve.
  if (!encontrado || encontrado.sesionVersion !== sesion.version) {
    if (token) borrarCookieSesion(res);
    throw noAutenticado();
  }

  const { sesionVersion, ...usuario } = encontrado;
  req.usuario = usuario;
  if (req.get('x-segundo-plano') !== '1') await ponerCookieSesion(res, usuario.id, sesionVersion);
  next();
}

// Uso: router.get('/x', autenticar, requiereRol('admin'), handler)
// Mientras el usuario tenga una contraseña temporal solo puede cambiarla.
export function requiereRol(...roles) {
  return (req, res, next) => {
    if (!req.usuario) throw noAutenticado();
    if (req.usuario.debeCambiarPassword) {
      throw new ErrorHttp(403, 'Primero debes crear tu propia contraseña');
    }
    if (!roles.includes(req.usuario.rol)) throw prohibido();
    next();
  };
}

// Roles que ven "lo de su buseta": el conductor (la suya) y el propietario (la
// que eligió de las suyas).
export const ROLES_BUSETA = ['conductor', 'propietario'];

// Filtros que toda consulta de producido/facturas debe aplicar según quién pregunta.
// Admin: sin restricción (null). Conductor: solo su buseta y sus registros.
// Propietario: la buseta elegida, con todos sus registros (de cualquier conductor).
export function alcance(usuario) {
  if (usuario.rol === 'admin') return { busetaId: null, conductorId: null };
  // Dueño de la buseta elegida (propietario, o conductor que también es dueño): todo de esa buseta.
  if (usuario.rol === 'propietario' || usuario.busetasPropias?.includes(usuario.busetaId)) {
    return { busetaId: usuario.busetaId, conductorId: null };
  }
  return { busetaId: usuario.busetaId, conductorId: usuario.id };
}

// ¿Es dueño de esta buseta? (propietario o conductor que también es propietario)
export const esDuenoDe = (usuario, busetaId) => Boolean(usuario.busetasPropias?.includes(busetaId));
