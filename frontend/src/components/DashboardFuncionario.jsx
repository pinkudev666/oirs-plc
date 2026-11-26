import { useEffect, useState } from 'react';
import {
  obtenerSolicitudes,
  actualizarSolicitud,
  obtenerReportes,
} from '../services/api';

// Dashboard interno para Encargado OIRS, Unidad Técnica y Dirección
export default function DashboardFuncionario({ perfil }) {
  const [pestana, setPestana] = useState('bandeja');
  const [solicitudes, setSolicitudes] = useState([]);
  const [reportes, setReportes] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [mensajeOk, setMensajeOk] = useState('');

  // Filtros de búsqueda en la bandeja (prototipo sección 5.3)
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('Todos');
  const [filtroTipo, setFiltroTipo] = useState('Todos');

  // Estado para gestionar/resolver una solicitud seleccionada
  const [solicitudActiva, setSolicitudActiva] = useState(null);
  const [nuevoEstado, setNuevoEstado] = useState('Derivado');
  const [respuestaFormal, setRespuestaFormal] = useState('');

  const esSoloLectura = perfil.rol_acceso === 'Dirección';
  const puedeVerReportes =
    perfil.rol_acceso === 'Encargado OIRS' ||
    perfil.rol_acceso === 'Dirección' ||
    perfil.tipo === 'admin';

  // Carga las solicitudes (filtradas por RLS en Django) y los reportes si el rol tiene permiso
  async function cargarDatos() {
    setError('');
    try {
      const lista = await obtenerSolicitudes();
      setSolicitudes(lista);

      if (puedeVerReportes) {
        const rep = await obtenerReportes();
        setReportes(rep.reporte_cesfam || []);
      }
    } catch (err) {
      setError(err?.detail || 'No se pudieron cargar los datos del dashboard.');
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargarDatos();
  }, []);

  // Abre el formulario inline para gestionar o resolver un folio
  function abrirGestion(sol) {
    setSolicitudActiva(sol);
    setNuevoEstado(sol.estado === 'Ingresado' ? 'Derivado' : sol.estado);
    setRespuestaFormal(sol.respuesta_formal || '');
    setError('');
    setMensajeOk('');
  }

  // Envía el PATCH a /api/solicitudes/<id>/
  async function guardarGestion(e) {
    e.preventDefault();
    setError('');
    setMensajeOk('');

    try {
      await actualizarSolicitud(solicitudActiva.id_solicitud, {
        estado: nuevoEstado,
        respuesta_formal: respuestaFormal,
      });
      setMensajeOk(`Folio #${solicitudActiva.id_solicitud} actualizado correctamente.`);
      setSolicitudActiva(null);
      await cargarDatos();
    } catch (err) {
      setError(err?.detail || 'No se pudo actualizar la solicitud.');
    }
  }

  // Devuelve el color del badge según el semáforo de 15 días hábiles (sección 5.5)
  function colorSemaforo(plazo) {
    if (plazo === 'Vencido') return 'bg-danger';
    if (plazo === 'Por vencer') return 'bg-warning text-dark';
    if (plazo === 'En plazo') return 'bg-success';
    return 'bg-secondary';
  }

  // Aplica los filtros locales sobre la bandeja
  const solicitudesFiltradas = solicitudes.filter((s) => {
    const texto = busqueda.trim().toLowerCase();
    const coincideTexto =
      !texto ||
      String(s.id_solicitud).includes(texto) ||
      (s.nombre_paciente || '').toLowerCase().includes(texto);
    const coincideEstado = filtroEstado === 'Todos' || s.estado === filtroEstado;
    const coincideTipo = filtroTipo === 'Todos' || s.tipo_solicitud === filtroTipo;
    return coincideTexto && coincideEstado && coincideTipo;
  });

  // Contadores rápidos para las tarjetas KPI superiores
  const totalEnPlazo = solicitudes.filter((s) => s.estado_plazo === 'En plazo').length;
  const totalVencidas = solicitudes.filter((s) => s.estado_plazo === 'Vencido').length;

  if (cargando) {
    return <div className="container py-4 text-muted">Cargando dashboard...</div>;
  }

  return (
    <div className="container py-4">
      {/* Navegación entre Bandeja y Reportes Híbridos */}
      <ul className="nav nav-tabs mb-4">
        <li className="nav-item">
          <button
            className={`nav-link ${pestana === 'bandeja' ? 'active fw-semibold' : ''}`}
            onClick={() => setPestana('bandeja')}
          >
            Bandeja de Solicitudes
          </button>
        </li>
        {puedeVerReportes && (
          <li className="nav-item">
            <button
              className={`nav-link ${pestana === 'reportes' ? 'active fw-semibold' : ''}`}
              onClick={() => setPestana('reportes')}
            >
              Reportes Híbridos (PostgreSQL + MongoDB)
            </button>
          </li>
        )}
      </ul>

      {error && <div className="alert alert-danger">{error}</div>}
      {mensajeOk && <div className="alert alert-success">{mensajeOk}</div>}

      {pestana === 'bandeja' ? (
        <>
          {/* Tarjetas KPI de resumen */}
          <div className="row g-3 mb-4">
            <div className="col-md-4">
              <div className="card border-0 shadow-sm">
                <div className="card-body">
                  <small className="text-muted">Solicitudes visibles</small>
                  <h3 className="fw-bold mb-0">{solicitudes.length}</h3>
                </div>
              </div>
            </div>
            <div className="col-md-4">
              <div className="card border-0 shadow-sm">
                <div className="card-body">
                  <small className="text-muted">En plazo legal</small>
                  <h3 className="fw-bold text-success mb-0">{totalEnPlazo}</h3>
                </div>
              </div>
            </div>
            <div className="col-md-4">
              <div className="card border-0 shadow-sm">
                <div className="card-body">
                  <small className="text-muted">Plazo vencido (&gt;15 días)</small>
                  <h3 className="fw-bold text-danger mb-0">{totalVencidas}</h3>
                </div>
              </div>
            </div>
          </div>

          {/* Barra de búsqueda y filtros */}
          <div className="card border-0 shadow-sm mb-4">
            <div className="card-body row g-2">
              <div className="col-md-6">
                <input
                  type="text"
                  className="form-control"
                  placeholder="Buscar por folio o nombre de paciente..."
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                />
              </div>
              <div className="col-md-3">
                <select
                  className="form-select"
                  value={filtroEstado}
                  onChange={(e) => setFiltroEstado(e.target.value)}
                >
                  <option value="Todos">Todos los estados</option>
                  <option value="Ingresado">Ingresado</option>
                  <option value="Derivado">Derivado</option>
                  <option value="Resuelto">Resuelto</option>
                </select>
              </div>
              <div className="col-md-3">
                <select
                  className="form-select"
                  value={filtroTipo}
                  onChange={(e) => setFiltroTipo(e.target.value)}
                >
                  <option value="Todos">Todos los tipos</option>
                  <option value="Reclamo">Reclamo</option>
                  <option value="Sugerencia">Sugerencia</option>
                  <option value="Felicitación">Felicitación</option>
                  <option value="Consulta">Consulta</option>
                </select>
              </div>
            </div>
          </div>

          {/* Panel inline para gestionar/resolver una solicitud */}
          {solicitudActiva && (
            <form onSubmit={guardarGestion} className="card border-primary shadow-sm mb-4">
              <div className="card-header bg-primary text-white fw-semibold">
                Gestionar Folio #{solicitudActiva.id_solicitud} — {solicitudActiva.nombre_paciente}
              </div>
              <div className="card-body">
                <p className="mb-3">
                  <strong>Motivo:</strong> {solicitudActiva.motivo}
                </p>
                <div className="row g-3">
                  <div className="col-md-4">
                    <label className="form-label fw-semibold">Estado</label>
                    <select
                      className="form-select"
                      value={nuevoEstado}
                      onChange={(e) => setNuevoEstado(e.target.value)}
                    >
                      <option value="Ingresado">Ingresado</option>
                      <option value="Derivado">Derivado</option>
                      <option value="Resuelto">Resuelto</option>
                    </select>
                  </div>
                  <div className="col-md-8">
                    <label className="form-label fw-semibold">Respuesta formal</label>
                    <textarea
                      className="form-control"
                      rows="2"
                      placeholder="Redacte la respuesta oficial para el ciudadano..."
                      value={respuestaFormal}
                      onChange={(e) => setRespuestaFormal(e.target.value)}
                    />
                  </div>
                </div>
                <div className="mt-3 d-flex gap-2">
                  <button type="submit" className="btn btn-success btn-sm">
                    Guardar cambios
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setSolicitudActiva(null)}
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Tabla de solicitudes */}
          <div className="card border-0 shadow-sm">
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Folio</th>
                    <th>Fecha</th>
                    <th>Paciente</th>
                    <th>CESFAM</th>
                    <th>Tipo</th>
                    <th>Estado</th>
                    <th>Semáforo (15 días)</th>
                    {!esSoloLectura && <th>Acción</th>}
                  </tr>
                </thead>
                <tbody>
                  {solicitudesFiltradas.map((s) => (
                    <tr key={s.id_solicitud}>
                      <td className="fw-bold">#{s.id_solicitud}</td>
                      <td>{new Date(s.fecha_ingreso).toLocaleDateString('es-CL')}</td>
                      <td>{s.nombre_paciente}</td>
                      <td>{s.nombre_establecimiento}</td>
                      <td>{s.tipo_solicitud}</td>
                      <td>{s.estado}</td>
                      <td>
                        <span className={`badge ${colorSemaforo(s.estado_plazo)}`}>
                          {s.estado_plazo} ({s.dias_habiles}d)
                        </span>
                      </td>
                      {!esSoloLectura && (
                        <td>
                          <button
                            className="btn btn-outline-primary btn-sm"
                            onClick={() => abrirGestion(s)}
                          >
                            Gestionar
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                  {solicitudesFiltradas.length === 0 && (
                    <tr>
                      <td colSpan="8" className="text-center text-muted py-4">
                        No hay solicitudes que coincidan con el filtro.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        /* Pestaña de Reportes Híbridos (PostgreSQL + MongoDB) */
        <div className="row g-4">
          {reportes.map((r) => (
            <div key={r.id_establecimiento} className="col-md-6">
              <div className="card border-0 shadow-sm">
                <div className="card-header bg-primary text-white fw-semibold">
                  {r.nombre_cesfam}
                </div>
                <div className="card-body">
                  <p className="mb-2">
                    <strong>Total solicitudes (PostgreSQL):</strong> {r.total_solicitudes} ({r.resueltas} resueltas)
                  </p>
                  <div className="d-flex gap-2 mb-3">
                    <span className="badge bg-success">En plazo: {r.semaforo_plazos.en_plazo}</span>
                    <span className="badge bg-warning text-dark">Por vencer: {r.semaforo_plazos.por_vencer}</span>
                    <span className="badge bg-danger">Vencidas: {r.semaforo_plazos.vencidas}</span>
                  </div>
                  <hr />
                  <p className="mb-1">
                    <strong>Encuestas recibidas (MongoDB):</strong> {r.encuestas_mongodb.total_evaluaciones}
                  </p>
                  <p className="mb-0">
                    <strong>Promedio satisfacción (1–7):</strong>{' '}
                    {r.encuestas_mongodb.promedio_puntuacion ?? 'Sin evaluaciones aún'}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}