import { useEffect, useState } from 'react';
import {
  obtenerEstablecimientos,
  obtenerSolicitudes,
  crearSolicitud,
  enviarEncuesta,
} from '../services/api';

const MEDIOS_RESPUESTA = ['Email', 'Carta Certificada', 'Retiro en Oficina'];

/**
 * Portal ciudadano con estética institucional PLC:
 * ingreso de solicitudes OIRS, historial en tabla moderna y encuesta anónima 1-7.
 */
export default function PortalPaciente() {
  const [establecimientos, setEstablecimientos] = useState([]);
  const [solicitudes, setSolicitudes] = useState([]);
  const [cargando, setCargando] = useState(true);

  // Pestaña activa dentro del portal ('ingresar' | 'folios' | 'encuesta')
  const [subTab, setSubTab] = useState('ingresar');

  // Campos del formulario de nueva solicitud
  const [establecimientoId, setEstablecimientoId] = useState('');
  const [tipoSolicitud, setTipoSolicitud] = useState('Reclamo');
  const [medioRespuesta, setMedioRespuesta] = useState('Email');
  const [direccionPostal, setDireccionPostal] = useState('');
  const [motivo, setMotivo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [ultimoFolio, setUltimoFolio] = useState(null);
  const [alertaError, setAlertaError] = useState('');

  // Estado para la encuesta de satisfacción (nota 1 al 7 en MongoDB)
  const [folioEncuesta, setFolioEncuesta] = useState(null);
  const [puntuacion, setPuntuacion] = useState(7);
  const [comentarioLibre, setComentarioLibre] = useState('');
  const [mensajeEncuesta, setMensajeEncuesta] = useState('');

  // Carga los CESFAM y las solicitudes propias del paciente al entrar
  async function cargarDatos() {
    try {
      const [listaCesfam, listaSolicitudes] = await Promise.all([
        obtenerEstablecimientos(),
        obtenerSolicitudes(),
      ]);
      setEstablecimientos(listaCesfam);
      if (listaCesfam.length > 0 && !establecimientoId) {
        setEstablecimientoId(String(listaCesfam[0].id_establecimiento));
      }
      setSolicitudes(listaSolicitudes);
    } catch {
      setAlertaError('No se pudieron cargar los datos iniciales.');
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargarDatos();
  }, []);

  // Envía una nueva solicitud OIRS
  async function manejarNuevaSolicitud(e) {
    e.preventDefault();
    setUltimoFolio(null);
    setAlertaError('');

    if (medioRespuesta === 'Carta Certificada' && !direccionPostal.trim()) {
      setAlertaError('Ingresa la dirección postal para enviar la carta certificada.');
      return;
    }

    setEnviando(true);
    try {
      const nueva = await crearSolicitud({
        establecimiento: Number(establecimientoId),
        tipo_solicitud: tipoSolicitud,
        medio_respuesta: medioRespuesta,
        direccion_postal: medioRespuesta === 'Carta Certificada' ? direccionPostal.trim() : null,
        motivo,
      });
      setUltimoFolio(nueva.id_solicitud);
      setMotivo('');
      setDireccionPostal('');
      await cargarDatos();
    } catch (err) {
      setAlertaError(
        err?.direccion_postal?.[0] || err?.detail || 'No se pudo enviar la solicitud.'
      );
    } finally {
      setEnviando(false);
    }
  }

  // Abre la pestaña de encuesta vinculada a un folio resuelto
  function abrirEncuestaFolio(idSolicitud) {
    setAlertaError('');
    setMensajeEncuesta('');
    setFolioEncuesta(idSolicitud);
    setPuntuacion(7);
    setSubTab('encuesta');
  }

  // Envía la encuesta anónima (1 a 7) a MongoDB
  async function manejarEnviarEncuesta(e) {
    e.preventDefault();
    setAlertaError('');
    setMensajeEncuesta('');

    try {
      await enviarEncuesta({
        id_solicitud: folioEncuesta,
        puntuacion,
        comentario_libre: comentarioLibre,
      });
      setMensajeEncuesta(
        `¡Gracias! Evaluación del folio #${folioEncuesta} registrada de forma anónima.`
      );
      setFolioEncuesta(null);
      setComentarioLibre('');
      setSubTab('folios');
    } catch (err) {
      setAlertaError(err?.detail || 'No se pudo registrar la encuesta.');
    }
  }

  // Devuelve la píldora de estado estilizada según el mockup
  function renderEstadoBadge(estado) {
    if (estado === 'Resuelto') {
      return (
        <span className="pill-soft-success">
          <i className="fa-solid fa-circle-check"></i> Resuelto
        </span>
      );
    }
    if (estado === 'Derivado') {
      return (
        <span className="pill-soft-warning">
          <i className="fa-solid fa-share-from-square"></i> Derivado
        </span>
      );
    }
    return (
      <span
        className="pill-soft-warning"
        style={{ backgroundColor: '#e0f2fe', color: '#0369a1' }}
      >
        <i className="fa-solid fa-clock"></i> {estado}
      </span>
    );
  }

  if (cargando) {
    return (
      <div className="py-5 text-center text-muted">
        <div className="spinner-border text-primary me-2" role="status"></div>
        Cargando portal ciudadano...
      </div>
    );
  }

  const tipos = [
    { valor: 'Reclamo', etiqueta: 'Reclamo' },
    { valor: 'Sugerencia', etiqueta: 'Sugerencia' },
    { valor: 'Consulta', etiqueta: 'Consulta' },
    { valor: 'Felicitación', etiqueta: 'Felicitaciones / Agradecimiento' },
  ];

  return (
    <div>
      {/* Navegación interna del Portal Ciudadano */}
      <div className="d-flex flex-wrap gap-2 mb-4">
        <button
          type="button"
          className={`btn ${subTab === 'ingresar' ? 'btn-plc' : 'btn-outline-primary fw-bold'}`}
          onClick={() => setSubTab('ingresar')}
        >
          <i className="fa-solid fa-file-pen me-2"></i> Ingresar Solicitud
        </button>
        <button
          type="button"
          className={`btn ${subTab === 'folios' ? 'btn-plc' : 'btn-outline-primary fw-bold'}`}
          onClick={() => setSubTab('folios')}
        >
          <i className="fa-solid fa-folder-open me-2"></i> Mis Folios ({solicitudes.length})
        </button>
        {folioEncuesta && (
          <button
            type="button"
            className={`btn ${subTab === 'encuesta' ? 'btn-plc' : 'btn-outline-primary fw-bold'}`}
            onClick={() => setSubTab('encuesta')}
          >
            <i className="fa-solid fa-star me-2"></i> Encuesta Folio #{folioEncuesta}
          </button>
        )}
      </div>

      {/* Alertas globales */}
      {mensajeEncuesta && (
        <div className="alert alert-success border-2" role="alert">
          <i className="fa-solid fa-circle-check me-2"></i>
          {mensajeEncuesta}
        </div>
      )}
      {alertaError && (
        <div className="alert alert-danger border-2" role="alert">
          <i className="fa-solid fa-triangle-exclamation me-2"></i>
          {alertaError}
        </div>
      )}

      {/* SUB-PESTAÑA 1: FORMULARIO DE INGRESO OIRS */}
      {subTab === 'ingresar' && (
        <div>
          <div className="section-bar">
            <i className="fa-solid fa-file-pen me-2"></i> Formulario de Solicitud OIRS
          </div>

          <div className="aesthetic-table-card p-4">
            <form onSubmit={manejarNuevaSolicitud}>
              {/* Selección de tipo de solicitud en grupo visual */}
              <div className="mb-3">
                <label className="form-label fw-bold d-block">Tipo de Solicitud *</label>
                <div className="radio-card-group d-flex flex-column flex-sm-row flex-wrap gap-3 gap-md-4">
                  {tipos.map((t) => (
                    <div className="form-check" key={t.valor}>
                      <input
                        className="form-check-input"
                        type="radio"
                        name="tipoSolicitud"
                        id={`tipo-${t.valor}`}
                        value={t.valor}
                        checked={tipoSolicitud === t.valor}
                        onChange={(e) => setTipoSolicitud(e.target.value)}
                      />
                      <label
                        className="form-check-label fw-semibold"
                        htmlFor={`tipo-${t.valor}`}
                      >
                        {t.etiqueta}
                      </label>
                    </div>
                  ))}
                </div>
              </div>

              {/* Preferencia de medio de respuesta */}
              <div className="mb-4 p-3 bg-light border rounded">
                <label className="form-label fw-bold d-block mb-2">
                  Indique Dónde Desea Recibir Respuesta *
                </label>
                <div className="d-flex flex-wrap gap-3">
                  {MEDIOS_RESPUESTA.map((medio) => (
                    <label
                      key={medio}
                      className="form-check-label d-flex align-items-center gap-2"
                      style={{ cursor: 'pointer' }}
                    >
                      <input
                        className="form-check-input m-0"
                        type="radio"
                        name="medioRespuestaPaciente"
                        value={medio}
                        checked={medioRespuesta === medio}
                        onChange={(e) => setMedioRespuesta(e.target.value)}
                      />
                      <span className="fw-semibold">{medio}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="row g-3">
                <div className="col-12 col-md-6">
                  <label className="form-label fw-bold" htmlFor="cesfamSelect">
                    Establecimiento de Salud (CESFAM) *
                  </label>
                  <select
                    id="cesfamSelect"
                    className="form-select"
                    value={establecimientoId}
                    onChange={(e) => setEstablecimientoId(e.target.value)}
                    required
                  >
                    {establecimientos.map((c) => (
                      <option key={c.id_establecimiento} value={c.id_establecimiento}>
                        {c.nombre_cesfam}
                      </option>
                    ))}
                  </select>
                </div>

                {medioRespuesta === 'Carta Certificada' && (
                  <div className="col-12 col-md-6">
                    <label className="form-label fw-bold" htmlFor="pacDireccionPostal">
                      Dirección Postal (para Carta Certificada) *
                    </label>
                    <input
                      id="pacDireccionPostal"
                      type="text"
                      className="form-control"
                      placeholder="Ej: Maquehue 1441, Padre Las Casas"
                      value={direccionPostal}
                      onChange={(e) => setDireccionPostal(e.target.value)}
                      required
                    />
                  </div>
                )}

                {medioRespuesta === 'Retiro en Oficina' && (
                  <div className="col-12 col-md-6 d-flex align-items-end">
                    <div className="alert alert-info py-2 px-3 mb-0 w-100 small">
                      <i className="fa-solid fa-building me-1"></i>
                      Podrás retirar la respuesta en la Oficina OIRS del establecimiento presentando tu N° de Folio y cédula.
                    </div>
                  </div>
                )}

                <div className="col-12">
                  <label className="form-label fw-bold" htmlFor="motivoText">
                    Descripción / Motivo de la Solicitud *
                  </label>
                  <textarea
                    id="motivoText"
                    className="form-control"
                    rows="5"
                    maxLength="2000"
                    placeholder="Describa claramente los hechos, fecha y unidad involucrada..."
                    value={motivo}
                    onChange={(e) => setMotivo(e.target.value)}
                    required
                  />
                  <div className="form-text text-end">{motivo.length} / 2000 caracteres</div>
                </div>

                <div className="col-12 d-flex flex-column flex-sm-row justify-content-between align-items-stretch align-items-sm-center gap-3 mt-3">
                  <span className="text-muted small">
                    <i className="fa-solid fa-shield-halved text-primary me-1"></i> Su requerimiento
                    quedará registrado con folio único y plazo legal de 15 días hábiles.
                  </span>
                  <button type="submit" className="btn btn-plc" disabled={enviando}>
                    <i className="fa-solid fa-paper-plane me-2"></i>
                    {enviando ? 'Enviando...' : 'Enviar Solicitud OIRS'}
                  </button>
                </div>
              </div>
            </form>

            {/* Confirmación transaccional al crear folio */}
            {ultimoFolio && (
              <div className="alert alert-info border-2 mt-4 mb-0" role="alert">
                <h5 className="alert-heading fw-bold">
                  <i className="fa-solid fa-circle-check text-success me-2"></i> ¡Solicitud
                  Registrada Exitosamente!
                </h5>
                <p className="mb-2">
                  Su requerimiento fue ingresado en el sistema bajo el folio{' '}
                  <strong>#{ultimoFolio}</strong>.
                </p>
                <hr />
                <div className="d-flex flex-column flex-sm-row justify-content-between align-items-start align-items-sm-center gap-2">
                  <span>
                    <strong>Plazo máximo legal de respuesta:</strong> 15 días hábiles
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-primary fw-semibold"
                    onClick={() => setSubTab('folios')}
                  >
                    Ver en Mis Folios
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-PESTAÑA 2: HISTORIAL DE FOLIOS EN TABLA AESTHETIC */}
      {subTab === 'folios' && (
        <div>
          <div className="section-bar">
            <i className="fa-solid fa-magnifying-glass me-2"></i> Mis Solicitudes (
            {solicitudes.length})
          </div>

          <div className="aesthetic-table-card">
            {solicitudes.length === 0 ? (
              <div className="p-4 text-center text-muted">
                Aún no has ingresado solicitudes OIRS.
              </div>
            ) : (
              <div className="table-responsive">
                <table className="table aesthetic-table">
                  <thead>
                    <tr>
                      <th>Folio</th>
                      <th>Establecimiento</th>
                      <th>Tipo</th>
                      <th>Fecha Ingreso</th>
                      <th>Detalle y Respuesta</th>
                      <th>Estado</th>
                      <th className="text-end">Acción</th>
                    </tr>
                  </thead>
                  <tbody>
                    {solicitudes.map((s) => (
                      <tr key={s.id_solicitud}>
                        <td className="fw-bold text-primary text-nowrap">#{s.id_solicitud}</td>
                        <td className="fw-semibold">{s.nombre_establecimiento}</td>
                        <td>{s.tipo_solicitud}</td>
                        <td className="text-nowrap">
                          {new Date(s.fecha_ingreso).toLocaleDateString('es-CL')}
                        </td>
                        <td style={{ minWidth: '240px' }}>
                          <div>{s.motivo}</div>
                          {s.respuesta_formal && (
                            <div className="mt-2 p-2 rounded bg-light border-start border-3 border-success small">
                              <strong>Respuesta oficial:</strong> {s.respuesta_formal}
                            </div>
                          )}
                        </td>
                        <td>{renderEstadoBadge(s.estado)}</td>
                        <td className="text-end text-nowrap">
                          {s.tipo_solicitud === 'Felicitación' ? (
                            <span className="text-muted small fw-semibold">
                              <i className="fa-solid fa-heart text-danger me-1"></i> Recibida
                            </span>
                          ) : s.estado === 'Resuelto' ? (
                            <button
                              type="button"
                              className="btn btn-sm btn-plc py-1 px-3"
                              onClick={() => abrirEncuestaFolio(s.id_solicitud)}
                            >
                              <i className="fa-solid fa-star me-1"></i> Evaluar (1–7)
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-secondary"
                              disabled
                            >
                              En proceso
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-PESTAÑA 3: ENCUESTA DE SATISFACCIÓN ANÓNIMA */}
      {subTab === 'encuesta' && folioEncuesta && (
        <div>
          <div className="section-bar">
            <i className="fa-solid fa-clipboard-check me-2"></i> Encuesta de Satisfacción — Folio #
            {folioEncuesta}
          </div>

          <div className="aesthetic-table-card p-4">
            <div className="alert alert-secondary">
              <i className="fa-solid fa-user-secret me-2"></i> <strong>Evaluación anónima:</strong>{' '}
              Sus respuestas se almacenan desvinculadas de su RUT para mejorar la calidad de
              atención del CESFAM.
            </div>

            <form onSubmit={manejarEnviarEncuesta}>
              <div className="mb-4">
                <label className="form-label fw-bold">
                  1. ¿Cómo evalúa nuestra atención y respuesta? (1 = Muy insatisfecho/a, 7 = Muy
                  satisfecho/a)
                </label>
                <div className="btn-group w-100" role="group" aria-label="Puntuación 1 a 7">
                  {[1, 2, 3, 4, 5, 6, 7].map((nota) => (
                    <button
                      key={nota}
                      type="button"
                      className={`btn fw-bold ${
                        puntuacion === nota ? 'btn-plc' : 'btn-outline-primary'
                      }`}
                      onClick={() => setPuntuacion(nota)}
                    >
                      {nota}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mb-4">
                <label className="form-label fw-bold" htmlFor="comentarioEncuesta">
                  2. Comentarios o sugerencias adicionales (opcional)
                </label>
                <textarea
                  id="comentarioEncuesta"
                  className="form-control"
                  rows="3"
                  maxLength="1000"
                  placeholder="Su opinión nos ayuda a mejorar..."
                  value={comentarioLibre}
                  onChange={(e) => setComentarioLibre(e.target.value)}
                />
              </div>

              <div className="d-flex flex-wrap gap-2">
                <button type="submit" className="btn btn-plc">
                  <i className="fa-solid fa-check me-2"></i> Enviar Evaluación Anónima
                </button>
                <button
                  type="button"
                  className="btn btn-outline-secondary fw-semibold"
                  onClick={() => {
                    setFolioEncuesta(null);
                    setSubTab('folios');
                  }}
                >
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}