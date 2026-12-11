import { estadoMensualidad } from './estado.js';
import { historialGeneral, listarConfigs, todosLosLibres, todosLosPagos } from './repositorio.js';

// El estado de la mensualidad de cada buseta que la tiene activa (para los avisos).
export async function estadosDeMensualidades(db, hoy) {
  const [configs, pagos, libres, historial] = await Promise.all([
    listarConfigs(db),
    todosLosPagos(db),
    todosLosLibres(db),
    historialGeneral(db),
  ]);
  return configs
    .filter((c) => c.activo && c.desde <= `${hoy.slice(0, 7)}-01`)
    .map((config) => {
      const e = estadoMensualidad({
        config,
        pagos: pagos.filter((p) => p.busetaId === config.busetaId),
        libres: libres.filter((l) => l.busetaId === config.busetaId),
        historial,
        hoy,
      });
      return { busetaId: config.busetaId, paga: config.paga, actual: e.actual, mesesVencidos: e.mesesVencidos, deuda: e.deuda };
    });
}
