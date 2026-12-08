import { useEffect, useState } from 'react';
import {
  obtenerSolicitudes,
  actualizarSolicitud,
  obtenerReportes,
} from '../services/api';

/**
 * Dashboard interno para Encargado OIRS y Dirección con estética institucional PLC.
 * Integra bandeja con Row-Level Security, trazabilidad de entrega y reportes híbridos filtrables.
 */
export default function DashboardFuncionario({ perfil }) {
  const [pestana, setPestana] = useState('bandeja');
  const [solicitudes, setSolicitudes] = useState([]);
  const [reportes, setReportes] = useState([]);
  const [recintosDisponibles, setRecintosDisponibles] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [cargandoReportes, setCargandoReportes] = useState(false);
  const [error, setError] = useState('');
  const [mensajeOk, setMensajeOk] = useState('');

  // Filtros locales en la bandeja
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('Todos');
  const [filtroTipo, setFiltroTipo] = useState('Todos');

  // Filtros de servidor para la tabla de reportes
  const [filtroRepEst, setFiltroRepEst] = useState('');
  const [filtroRepDesde, setFiltroRepDesde] = useState('');
  const [filtroRepHasta, setFiltroRepHasta] = useState('');

  // Estado para gestionar/resolver una solicitud seleccionada
  const [solicitudActiva, setSolicitudActiva] = useState(null);
  const [nuevoEstado, setNuevoEstado] = useState('Derivado');
  const [respuestaFormal, setRespuestaFormal] = useState('');
  const [entregaConfirmada, setEntregaConfirmada] = useState(false);
  const [observacionEntrega, setObservacionEntrega] = useState('');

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
        const listaRep = rep.reporte_cesfam || [];
        setReportes(listaRep);
        setRecintosDisponibles(listaRep);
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

  // Consulta nuevamente el endpoint de reportes aplicando los filtros seleccionados
  async function aplicarFiltrosReportes(e) {
    e.preventDefault();
    setError('');
    setCargandoReportes(true);
    try {
      const rep = await obtenerReportes({
        establecimiento: filtroRepEst,
        fecha_desde: filtroRepDesde,
        fecha_hasta: filtroRepHasta,
      });
      setReportes(rep.reporte_cesfam || []);
    } catch (err) {
      setError(err?.detail || 'No se pudieron filtrar los reportes.');
    } finally {
      setCargandoReportes(false);
    }
  }

  // Restablece los filtros de reportes y recarga el consolidado completo
  async function limpiarFiltrosReportes() {
    setFiltroRepEst('');
    setFiltroRepDesde('');
    setFiltroRepHasta('');
    setError('');
    setCargandoReportes(true);
    try {
      const rep = await obtenerReportes();
      setReportes(rep.reporte_cesfam || []);
    } catch (err) {
      setError(err?.detail || 'No se pudieron recargar los reportes.');
    } finally {
      setCargandoReportes(false);
    }
  }

  // Abre el formulario para gestionar o resolver un folio
  function abrirGestion(sol) {
    setSolicitudActiva(sol);
    setNuevoEstado(sol.estado === 'Ingresado' ? 'Derivado' : sol.estado);
    setRespuestaFormal(sol.respuesta_formal || '');
    setEntregaConfirmada(Boolean(sol.entrega_confirmada));
    setObservacionEntrega(sol.observacion_entrega || '');
    setError('');
    setMensajeOk('');
  }

  // Envía el PATCH a /api/solicitudes/<id>/
  async function guardarGestion(e) {
    e.preventDefault();
    setError('');
    setMensajeOk('');

    const medio = solicitudActiva.medio_respuesta || 'Email';
    const requiereConstancia =
      nuevoEstado === 'Resuelto' &&
      (medio === 'Carta Certificada' || medio === 'Retiro en Oficina');

    if (requiereConstancia && (!entregaConfirmada || !observacionEntrega.trim())) {
      setError(
        medio === 'Carta Certificada'
          ? 'Para resolver por Carta Certificada debes confirmar el despacho e ingresar el N° de seguimiento de Correos de Chile.'
          : 'Para resolver por Retiro en Oficina debes confirmar el retiro presencial e ingresar la constancia de entrega.'
      );
      return;
    }

    try {
      await actualizarSolicitud(solicitudActiva.id_solicitud, {
        estado: nuevoEstado,
        respuesta_formal: respuestaFormal,
        entrega_confirmada: entregaConfirmada,
        observacion_entrega: observacionEntrega.trim() || null,
      });
      setMensajeOk(`Folio #${solicitudActiva.id_solicitud} actualizado correctamente.`);
      setSolicitudActiva(null);
      await cargarDatos();
    } catch (err) {
      setError(
        err?.observacion_entrega?.[0] ||
          err?.detail ||
          'No se pudo actualizar la solicitud.'
      );
    }
  }

  // Devuelve la clase del semáforo de 15 días hábiles según el mockup
  function claseSemaforo(plazo) {
    if (plazo === 'Vencido') return 'semaforo-rojo';
    if (plazo === 'Por vencer') return 'semaforo-amarillo';
    if (plazo === 'En plazo') return 'semaforo-verde';
    return 'bg-secondary text-white';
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
  const totalEnPlazo = solicitudes.filter(
    (s) => s.tipo_solicitud !== 'Felicitación' && s.estado_plazo === 'En plazo'
  ).length;
  const totalPorVencer = solicitudes.filter(
    (s) => s.tipo_solicitud !== 'Felicitación' && s.estado_plazo === 'Por vencer'
  ).length;
  const totalVencidas = solicitudes.filter(
    (s) => s.tipo_solicitud !== 'Felicitación' && s.estado_plazo === 'Vencido'
  ).length;

  if (cargando) {
    return (
      <div className="py-5 text-center text-muted">
        <div className="spinner-border text-primary me-2" role="status"></div>
        Cargando dashboard...
      </div>
    );
  }

  const medioActivo = solicitudActiva?.medio_respuesta || 'Email';
  const mostrarBloqueEntrega =
    solicitudActiva &&
    nuevoEstado === 'Resuelto' &&
    (medioActivo === 'Carta Certificada' || medioActivo === 'Retiro en Oficina');

  return (
    <div>
      {/* Cabecera de contexto de rol (Encargado OIRS vs Dirección) */}
      <div
        className={`d-flex flex-column flex-md-row justify-content-between align-items-start align-items-md-center gap-2 mb-4 p-3 bg-light border-start border-4 ${
          esSoloLectura ? 'border-dark' : 'border-info'
        } rounded-end`}
      >
        <div>
          <span className={`badge ${esSoloLectura ? 'bg-primary' : 'bg-dark'} mb-1 text-uppercase`}>
            ROL: {perfil.rol_acceso || 'FUNCIONARIO'}
          </span>
          <h3 className="mb-0 fw-bold">
            {esSoloLectura
              ? 'Panel Consolidado de Establecimientos'
              : `Bandeja de Gestión${perfil.nombre_establecimiento ? ` — ${perfil.nombre_establecimiento}` : ''}`}
          </h3>
        </div>
        <div className="text-md-end">
          <small className="text-muted d-block">
            <i className="fa-solid fa-shield-halved text-success me-1"></i>
            {esSoloLectura
              ? 'Supervisión Global (Solo Lectura)'
              : 'Segregación por Establecimiento Activa (RLS)'}
          </small>
          <span className="fw-semibold small">
            {esSoloLectura
              ? 'Vista consolidada de red de salud municipal'
              : 'Mostrando únicamente registros del recinto asignado'}
          </span>
        </div>
      </div>

      {/* Navegación entre Bandeja y Reportes Híbridos */}
      <div className="d-flex flex-wrap gap-2 mb-4">
        <button
          type="button"
          className={`btn ${pestana === 'bandeja' ? 'btn-plc' : 'btn-outline-primary fw-bold'}`}
          onClick={() => setPestana('bandeja')}
        >
          <i className="fa-solid fa-inbox me-2"></i> Bandeja de Solicitudes
        </button>
        {puedeVerReportes && (
          <button
            type="button"
            className={`btn ${pestana === 'reportes' ? 'btn-plc' : 'btn-outline-primary fw-bold'}`}
            onClick={() => setPestana('reportes')}
          >
            <i className="fa-solid fa-chart-column me-2"></i> Reportes Híbridos
          </button>
        )}
      </div>

      {error && (
        <div className="alert alert-danger border-2" role="alert">
          <i className="fa-solid fa-triangle-exclamation me-2"></i>
          {error}
        </div>
      )}
      {mensajeOk && (
        <div className="alert alert-success border-2" role="alert">
          <i className="fa-solid fa-circle-check me-2"></i>
          {mensajeOk}
        </div>
      )}

      {pestana === 'bandeja' ? (
        <>
          {/* Tarjetas KPI de resumen */}
          <div className="row g-3 mb-4">
            <div className="col-6 col-md-3">
              <div className="card border-primary h-100 shadow-sm">
                <div className="card-body">
                  <div className="text-muted small fw-bold">TOTAL VISIBLES</div>
                  <div className="fs-2 fw-bold text-primary">{solicitudes.length}</div>
                </div>
              </div>
            </div>
            <div className="col-6 col-md-3">
              <div className="card border-success h-100 shadow-sm">
                <div className="card-body">
                  <div className="text-muted small fw-bold">EN PLAZO LEGAL</div>
                  <div className="fs-2 fw-bold text-success">{totalEnPlazo}</div>
                </div>
              </div>
            </div>
            <div className="col-6 col-md-3">
              <div className="card border-warning h-100 shadow-sm">
                <div className="card-body">
                  <div className="text-muted small fw-bold">POR VENCER</div>
                  <div className="fs-2 fw-bold text-warning">{totalPorVencer}</div>
                </div>
              </div>
            </div>
            <div className="col-6 col-md-3">
              <div className="card border-danger h-100 shadow-sm">
                <div className="card-body">
                  <div className="text-muted small fw-bold">VENCIDAS (&gt;15 DÍAS)</div>
                  <div className="fs-2 fw-bold text-danger">{totalVencidas}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Barra de búsqueda y filtros */}
          <div className="aesthetic-table-card p-3 mb-4">
            <div className="row g-2">
              <div className="col-12 col-md-6">
                <input
                  type="text"
                  className="form-control"
                  placeholder="Buscar por folio o nombre de paciente..."
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                />
              </div>
              <div className="col-6 col-md-3">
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
              <div className="col-6 col-md-3">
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
            <form onSubmit={guardarGestion} className="aesthetic-table-card mb-4 border-primary">
              <div className="bg-dark text-white px-4 py-3 d-flex justify-content-between align-items-center">
                <h5 className="mb-0 fw-bold">
                  <i className="fa-solid fa-pen-to-square text-info me-2"></i>
                  Gestión de Solicitud #{solicitudActiva.id_solicitud} —{' '}
                  {solicitudActiva.nombre_paciente}
                </h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  aria-label="Cerrar"
                  onClick={() => setSolicitudActiva(null)}
                ></button>
              </div>
              <div className="p-4">
                <div className="p-3 bg-light rounded border mb-3">
                  <div>
                    <strong>Motivo ciudadano:</strong> {solicitudActiva.motivo}
                  </div>
                  <div className="mt-2 pt-2 border-top small">
                    <strong>Medio de respuesta solicitado:</strong>{' '}
                    <span className="badge bg-primary">{medioActivo}</span>
                    {medioActivo === 'Carta Certificada' && solicitudActiva.direccion_postal && (
                      <span className="ms-2 text-dark">
                        — <strong>Dirección:</strong> {solicitudActiva.direccion_postal}
                      </span>
                    )}
                    {medioActivo === 'Email' && (
                      <span className="ms-2 text-muted">
                        (El sistema notificará por correo automáticamente al resolver)
                      </span>
                    )}
                  </div>
                </div>

                <div className="row g-3">
                  <div className="col-12 col-md-4">
                    <label className="form-label fw-bold" htmlFor="estadoSelect">
                      Cambiar Estado
                    </label>
                    <select
                      id="estadoSelect"
                      className="form-select"
                      value={nuevoEstado}
                      onChange={(e) => setNuevoEstado(e.target.value)}
                    >
                      <option value="Ingresado">Ingresado</option>
                      <option value="Derivado">Derivado</option>
                      <option value="Resuelto">Resuelto</option>
                    </select>
                  </div>
                  <div className="col-12 col-md-8">
                    <label className="form-label fw-bold" htmlFor="respuestaText">
                      Respuesta Formal / Observación de Trazabilidad
                    </label>
                    <textarea
                      id="respuestaText"
                      className="form-control"
                      rows="3"
                      placeholder="Redacte la resolución oficial o derivación interna..."
                      value={respuestaFormal}
                      onChange={(e) => setRespuestaFormal(e.target.value)}
                    />
                  </div>
                </div>

                {/* Despliega evidencia obligatoria según el caso al pasar a Resuelto */}
                {mostrarBloqueEntrega && (
                  <div className="mt-3 p-3 bg-light border border-primary rounded">
                    <div className="form-check mb-2">
                      <input
                        id="checkEntrega"
                        type="checkbox"
                        className="form-check-input"
                        checked={entregaConfirmada}
                        onChange={(e) => setEntregaConfirmada(e.target.checked)}
                      />
                      <label className="form-check-label fw-bold" htmlFor="checkEntrega">
                        {medioActivo === 'Carta Certificada'
                          ? 'Confirmo el despacho de la respuesta por Carta Certificada *'
                          : 'Confirmo el retiro presencial de la respuesta en Oficina OIRS *'}
                      </label>
                    </div>
                    <label className="form-label fw-bold small mb-1" htmlFor="obsEntrega">
                      {medioActivo === 'Carta Certificada'
                        ? 'N° de Seguimiento Correos de Chile *'
                        : 'Constancia de Retiro Presencial (nombre quien retira y fecha) *'}
                    </label>
                    <input
                      id="obsEntrega"
                      type="text"
                      className="form-control"
                      placeholder={
                        medioActivo === 'Carta Certificada'
                          ? 'Ej: Correos Chile N° 1180945221'
                          : 'Ej: Retirado por titular RUT 12345678-9 el 08/12/2026'
                      }
                      value={observacionEntrega}
                      onChange={(e) => setObservacionEntrega(e.target.value)}
                    />
                  </div>
                )}

                <div className="mt-3 d-flex flex-wrap gap-2">
                  <button type="submit" className="btn btn-plc">
                    <i className="fa-solid fa-floppy-disk me-2"></i> Guardar Cambios
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline-secondary fw-semibold"
                    onClick={() => setSolicitudActiva(null)}
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Tabla Aesthetic de Bandeja */}
          <div className="section-bar">
            <i className="fa-solid fa-inbox me-2"></i> Bandeja de Entrada y Semaforización de Plazos
          </div>
          <div className="aesthetic-table-card">
            <div className="table-responsive">
              <table className="table aesthetic-table">
                <thead>
                  <tr>
                    <th>Folio</th>
                    <th>Fecha Ingreso</th>
                    <th>Paciente</th>
                    <th>CESFAM</th>
                    <th>Tipo</th>
                    <th>Medio Respuesta</th>
                    <th>Estado</th>
                    <th>Semáforo Legal (15d)</th>
                    {!esSoloLectura && <th className="text-end">Gestión</th>}
                  </tr>
                </thead>
                <tbody>
                  {solicitudesFiltradas.map((s) => (
                    <tr key={s.id_solicitud}>
                      <td className="fw-bold text-primary text-nowrap">#{s.id_solicitud}</td>
                      <td className="text-nowrap">
                        {new Date(s.fecha_ingreso).toLocaleDateString('es-CL')}
                      </td>
                      <td>{s.nombre_paciente}</td>
                      <td>{s.nombre_establecimiento}</td>
                      <td>{s.tipo_solicitud}</td>
                      <td className="text-nowrap">
                        <span className="badge bg-light text-dark border">
                          {s.medio_respuesta || 'Email'}
                        </span>
                        {s.entrega_confirmada && (
                          <i
                            className="fa-solid fa-circle-check text-success ms-1"
                            title={s.observacion_entrega || 'Entrega confirmada'}
                          ></i>
                        )}
                      </td>
                      <td className="fw-semibold">{s.estado}</td>
                      <td>
                        {s.tipo_solicitud === 'Felicitación' ? (
                          <span className="badge bg-info text-dark px-2 py-1">
                            No aplica plazo
                          </span>
                        ) : (
                          <span className={`badge px-2 py-1 ${claseSemaforo(s.estado_plazo)}`}>
                            {s.estado_plazo} ({s.dias_habiles}d)
                          </span>
                        )}
                      </td>
                      {!esSoloLectura && (
                        <td className="text-end text-nowrap">
                          {s.tipo_solicitud === 'Felicitación' ? (
                            <span className="text-muted small fw-semibold">
                              <i className="fa-solid fa-heart text-danger me-1"></i> Sin respuesta
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-sm btn-plc py-1 px-3"
                              onClick={() => abrirGestion(s)}
                            >
                              Gestionar
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                  {solicitudesFiltradas.length === 0 && (
                    <tr>
                      <td colSpan={esSoloLectura ? 8 : 9} className="text-center text-muted py-4">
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
        /* Pestaña de Reportes Híbridos con filtros por recinto y rango de fechas */
        <>
          <form onSubmit={aplicarFiltrosReportes} className="aesthetic-table-card p-3 mb-4">
            <div className="row g-2 align-items-end">
              <div className="col-12 col-md-4">
                <label className="form-label small fw-bold mb-1" htmlFor="filtroRepEst">
                  Establecimiento
                </label>
                <select
                  id="filtroRepEst"
                  className="form-select"
                  value={filtroRepEst}
                  onChange={(e) => setFiltroRepEst(e.target.value)}
                >
                  <option value="">Todos los recintos</option>
                  {recintosDisponibles.map((rec) => (
                    <option key={rec.id_establecimiento} value={rec.id_establecimiento}>
                      {rec.nombre_cesfam}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-6 col-md-3">
                <label className="form-label small fw-bold mb-1" htmlFor="filtroRepDesde">
                  Desde
                </label>
                <input
                  id="filtroRepDesde"
                  type="date"
                  className="form-control"
                  value={filtroRepDesde}
                  onChange={(e) => setFiltroRepDesde(e.target.value)}
                />
              </div>
              <div className="col-6 col-md-3">
                <label className="form-label small fw-bold mb-1" htmlFor="filtroRepHasta">
                  Hasta
                </label>
                <input
                  id="filtroRepHasta"
                  type="date"
                  className="form-control"
                  value={filtroRepHasta}
                  onChange={(e) => setFiltroRepHasta(e.target.value)}
                />
              </div>
              <div className="col-12 col-md-2 d-flex gap-2">
                <button
                  type="submit"
                  className="btn btn-plc flex-grow-1"
                  disabled={cargandoReportes}
                >
                  {cargandoReportes ? '...' : 'Filtrar'}
                </button>
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  title="Limpiar filtros"
                  onClick={limpiarFiltrosReportes}
                  disabled={cargandoReportes}
                >
                  <i className="fa-solid fa-rotate-left"></i>
                </button>
              </div>
            </div>
          </form>

          <div className="section-bar">
            <i className="fa-solid fa-chart-column me-2"></i> Cumplimiento Ley N° 20.584 y
            Satisfacción Usuaria
          </div>
          <div className="aesthetic-table-card">
            <div className="table-responsive">
              <table className="table aesthetic-table">
                <thead>
                  <tr>
                    <th>Establecimiento</th>
                    <th className="text-center">Total Solicitudes</th>
                    <th style={{ minWidth: '190px' }}>Resueltas</th>
                    <th className="text-center">Alertas Activas</th>
                    <th className="text-center">En Plazo</th>
                    <th className="text-center">Encuestas</th>
                    <th className="text-end">Índice Satisfacción</th>
                  </tr>
                </thead>
                <tbody>
                  {reportes.map((r) => {
                    const porcentajeResueltas =
                      r.total_solicitudes > 0
                        ? Math.round((r.resueltas / r.total_solicitudes) * 100)
                        : 0;
                    const vencidas = r.semaforo_plazos?.vencidas || 0;
                    const porVencer = r.semaforo_plazos?.por_vencer || 0;

                    return (
                      <tr key={r.id_establecimiento}>
                        <td>
                          <div className="d-flex align-items-center gap-3">
                            <div className="cesfam-badge-icon">
                              <i className="fa-solid fa-hospital"></i>
                            </div>
                            <div className="fw-bold text-dark">{r.nombre_cesfam}</div>
                          </div>
                        </td>
                        <td className="text-center">
                          <span className="fs-5 fw-bold text-dark">{r.total_solicitudes}</span>
                        </td>
                        <td>
                          <div className="d-flex justify-content-between align-items-center mb-1">
                            <span className="fw-bold text-success small">
                              {porcentajeResueltas}%
                            </span>
                            <span className="text-muted" style={{ fontSize: '0.75rem' }}>
                              {r.resueltas} / {r.total_solicitudes}
                            </span>
                          </div>
                          <div
                            className="progress"
                            style={{
                              height: '7px',
                              borderRadius: '999px',
                              backgroundColor: '#e2e8f0',
                            }}
                          >
                            <div
                              className="progress-bar bg-success"
                              style={{
                                width: `${porcentajeResueltas}%`,
                                borderRadius: '999px',
                              }}
                            ></div>
                          </div>
                        </td>
                        <td className="text-center">
                          {vencidas > 0 ? (
                            <span className="pill-soft-danger">
                              <i className="fa-solid fa-circle-exclamation"></i> {vencidas} Vencidas
                            </span>
                          ) : porVencer > 0 ? (
                            <span className="pill-soft-warning">
                              <i className="fa-solid fa-triangle-exclamation"></i> {porVencer} Por
                              vencer
                            </span>
                          ) : (
                            <span className="pill-soft-success">
                              <i className="fa-solid fa-circle-check"></i> 0 Alertas
                            </span>
                          )}
                        </td>
                        <td className="text-center fw-semibold text-secondary">
                          {r.semaforo_plazos?.en_plazo || 0}
                        </td>
                        <td className="text-center fw-bold text-primary">
                          {r.encuestas_mongodb?.total_evaluaciones ?? 0}
                        </td>
                        <td className="text-end">
                          <span className="rating-pill">
                            <i className="fa-solid fa-star text-warning"></i>{' '}
                            {r.encuestas_mongodb?.promedio_puntuacion ?? 'S/E'}{' '}
                            <span className="text-muted fw-normal small">/ 7.0</span>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {reportes.length === 0 && (
                    <tr>
                      <td colSpan="7" className="text-center text-muted py-4">
                        No hay datos de reportes disponibles para ese filtro.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}