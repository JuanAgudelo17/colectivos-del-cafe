import { useEffect } from 'react';
import { api } from '../../compartido/api.js';
import { useSesion } from '../../compartido/sesion/contexto.js';
import { IlustracionBuseta } from '../../compartido/ui/Ilustraciones.jsx';
import { fechaLargaHoy, mesActual } from '../../compartido/utilidades/formato.js';
import { useDatos } from '../../compartido/utilidades/useDatos.js';
import { ConBuseta } from './ConBuseta.jsx';
import { MisBusetas } from './MisBusetas.jsx';
import './mi-buseta.css';
import { Esqueleto } from '../../compartido/ui/Avisos.jsx';

// Para verlo sin señal (en carretera): al abrir el inicio con internet se dejan
// guardados los dos meses anteriores de Mi producido y la rentabilidad (el mes
// actual, la buseta y el mantenimiento ya se cargan aquí). Las rutas tienen que
// ser idénticas a las de esas páginas: lo guardado se busca por dirección.
function precargarSinConexion() {
  if (!navigator.onLine) return;
  const { anio, mes } = mesActual();
  const rutas = [1, 2].map((atras) => {
    const fecha = new Date(Date.UTC(anio, mes - 1 - atras, 1));
    return `/producido/mio?anio=${fecha.getUTCFullYear()}&mes=${fecha.getUTCMonth() + 1}`;
  });
  for (const ruta of [...rutas, '/rentabilidad/mia']) api(ruta, { segundoPlano: true }).catch(() => {});
}

// Inicio del conductor: el producido del mes, su buseta con el estado de un
// vistazo (documentos, kilometraje, mantenimiento), lo que requiere atención y
// el mantenimiento. Los documentos en detalle están en su propio módulo.
export function MiBuseta() {
  const { usuario } = useSesion();
  const { datos, error, cargando } = useDatos('/mi-buseta');
  const buseta = datos?.buseta;
  const primerNombre = usuario.nombre.split(' ')[0];
  const esPropietario = usuario.rol === 'propietario';
  const tieneSuyas = (usuario.busetas ?? []).length > 0;

  // Solo el conductor guarda datos para verlos sin señal.
  useEffect(() => {
    if (esPropietario) return;
    const espera = setTimeout(precargarSinConexion, 2000);
    return () => clearTimeout(espera);
  }, [esPropietario]);

  return (
    <>
      <div className="titulo-pagina">
        <div>
          <p className="fecha-hoy">{fechaLargaHoy()}</p>
          <h1>Hola, {primerNombre}</h1>
          <p className="subtitulo">{esPropietario ? 'Así están tus busetas hoy.' : 'Así está tu buseta hoy.'}</p>
        </div>
      </div>

      {tieneSuyas && <MisBusetas elegida={buseta?.id} />}

      {error && <p className="error">{error}</p>}
      {cargando && !datos && <Esqueleto />}

      {datos && !buseta && (
        <section className="mi-buseta-tarjeta mi-buseta-sin">
          <div className="mi-buseta-datos">
            <h2>{esPropietario ? 'Aún no tienes busetas asignadas' : 'Aún no tienes buseta asignada'}</h2>
            <p className="detalle">
              Cuando el administrador te asigne una, aquí vas a ver su información, sus documentos y llevar al día
              el kilometraje y los mantenimientos.
            </p>
          </div>
          <div className="mi-buseta-ilustracion">
            <IlustracionBuseta />
          </div>
        </section>
      )}

      {buseta && <ConBuseta buseta={buseta} />}
    </>
  );
}
