import { useState } from 'react';
import { Link } from 'react-router';
import { Dialogo } from '../../compartido/ui/Dialogo.jsx';
import { Pestanas } from '../../compartido/ui/Pestanas.jsx';
import { DOCUMENTOS } from '../../compartido/utilidades/documentos.js';
import { pesos, textoDocumento } from '../../compartido/utilidades/formato.js';
import { FILTROS_ACTIVO, opcionesActivo } from '../../compartido/utilidades/filtros.js';
import { useDatos } from '../../compartido/utilidades/useDatos.js';
import { IntervalosMantenimiento } from '../mantenimiento/index.js';
import { FormularioBuseta } from './FormularioBuseta.jsx';
import { FotoBuseta } from './FotoBuseta.jsx';
import { Esqueleto } from '../../compartido/ui/Avisos.jsx';

const NUEVA = {
  numeroInterno: '',
  placa: '',
  modelo: '',
  tieneCupo: true,
  valorArriendo: null,
  fechaSoat: '',
  fechaTecnomecanica: '',
  activo: true,
};

export function PaginaBusetas() {
  const { datos, error, cargando, recargar } = useDatos('/busetas');
  const [editando, setEditando] = useState(null);
  const [filtro, setFiltro] = useState('activos');
  const [verIntervalos, setVerIntervalos] = useState(false);
  const busetas = datos?.busetas.filter(FILTROS_ACTIVO[filtro]);

  return (
    <>
      <div className="titulo-pagina">
        <div>
          <h1>Busetas</h1>
          <p className="subtitulo">Flota, documentos y hoja de vida de cada buseta.</p>
        </div>
        <div className="acciones">
          <button type="button" className="boton-secundario-oscuro" onClick={() => setVerIntervalos(true)}>
            Intervalos de mantenimiento
          </button>
          <button type="button" className="boton-principal" onClick={() => setEditando(NUEVA)}>
            + Nueva buseta
          </button>
        </div>
      </div>

      <Pestanas
        etiqueta="Filtrar busetas"
        opciones={opcionesActivo(datos?.busetas, { activos: 'Activas', inactivos: 'Inactivas' })}
        valor={filtro}
        alCambiar={setFiltro}
      />

      {error && <p className="error">{error}</p>}
      {cargando && !datos && <Esqueleto tarjetas={4} />}
      {busetas?.length === 0 && (
        <p className="vacio">
          {datos.busetas.length === 0 ? 'Todavía no hay busetas registradas.' : 'No hay busetas en este filtro.'}
        </p>
      )}

      <ul className="flota">
        {busetas?.map((b) => {
          const docs = DOCUMENTOS.map((d) => ({ ...d, documento: b.documentos[d.clave] }));
          const alDia = docs.filter((d) => d.documento.estado === 'vigente').length;
          const vencidos = docs.filter((d) => d.documento.estado === 'vencido').length;
          const porVencer = docs.filter((d) => d.documento.estado === 'por_vencer').length;
          return (
            <li key={b.id} className={b.activo ? 'ft' : 'ft ft-inactiva'}>
              <Link to={String(b.id)} className="ft-foto" aria-label={`Hoja de vida de la ${b.numeroInterno}`}>
                <FotoBuseta src={`/busetas/${b.id}/foto`} foto={b.foto} alt="" />
                <span className="ft-numero">{b.numeroInterno}</span>
                {!b.activo && <span className="ft-marca">Inactiva</span>}
              </Link>
              <div className="ft-cuerpo">
                <div className="ft-titulo">
                  <strong>{b.placa}</strong>
                  <span className="etiqueta">{b.tieneCupo ? 'Con cupo' : 'Sin cupo'}</span>
                </div>
                <p className="ft-modelo">{b.modelo ?? 'Modelo sin registrar'}</p>
                <dl className="ft-personas">
                  <div>
                    <dt>Conductor</dt>
                    <dd>{b.conductor?.nombre ?? <span className="sin-asignar">Sin asignar</span>}</dd>
                  </div>
                  <div>
                    <dt>Propietario</dt>
                    <dd>{b.propietario?.nombre ?? <span className="sin-asignar">Sin asignar</span>}</dd>
                  </div>
                  {!b.tieneCupo && (
                    <div>
                      <dt>Arriendo</dt>
                      <dd>{pesos(b.valorArriendo)}</dd>
                    </div>
                  )}
                </dl>
                <div className="ft-docs">
                  <ol aria-label="Documentos">
                    {docs.map(({ clave, nombre, documento }) => (
                      <li key={clave} className={`ft-doc ft-doc-${documento.estado}`} title={`${nombre}: ${textoDocumento(documento)}`}>
                        <span className="visualmente-oculto">
                          {nombre}: {textoDocumento(documento)}
                        </span>
                      </li>
                    ))}
                  </ol>
                  <span className={vencidos ? 'ft-docs-texto ft-docs-vencido' : porVencer ? 'ft-docs-texto ft-docs-pronto' : 'ft-docs-texto'}>
                    {vencidos
                      ? `${vencidos} vencido${vencidos > 1 ? 's' : ''}`
                      : porVencer
                        ? `${porVencer} por vencer`
                        : `${alDia} de ${docs.length} al día`}
                  </span>
                </div>
              </div>
              <div className="ft-acciones">
                <Link to={String(b.id)} className="boton-principal">
                  Hoja de vida
                </Link>
                <button type="button" className="boton-enlace" onClick={() => setEditando(b)}>
                  Editar
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <Dialogo
        abierto={editando !== null}
        titulo={editando?.id ? `Editar buseta ${editando.placa}` : 'Nueva buseta'}
        alCerrar={() => setEditando(null)}
      >
        <FormularioBuseta
          inicial={editando}
          alGuardar={() => {
            setEditando(null);
            recargar();
          }}
        />
      </Dialogo>

      <Dialogo abierto={verIntervalos} titulo="Intervalos de mantenimiento" alCerrar={() => setVerIntervalos(false)}>
        <IntervalosMantenimiento />
      </Dialogo>
    </>
  );
}
