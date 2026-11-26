import { useEffect, useState } from 'react';
import {
  obtenerEstablecimientos,
  obtenerSolicitudes,
  crearSolicitud,
  enviarEncuesta,
} from '../services/api';

// Portal ciudadano: ingreso de solicitudes OIRS, seguimiento de folios y encuesta 1-7
export default function PortalPaciente() {
  const [establecimientos, setEstablecimientos] = useState([]);
  const [solicitudes, setSolicitudes] = useState([]);
  const [cargando, setCargando] = useState(true);

  // Campos del formulario de nueva solicitud
  const [establecimientoId, setEstablecimientoId] = useState('');
  const [tipoSolicitud, setTipoSolicitud] = useState('Reclamo');
  const [motivo, setMotivo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [alertaOk, setAlertaOk] = useState('');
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

  // Envía una nueva solicitud OIRS a PostgreSQL
  async function manejarNuevaSolicitud(e) {
    e.preventDefault();
    setAlertaOk('');
    setAlertaError('');
    setEnviando(true);

    try {
      const nueva = await crearSolicitud({
        establecimiento: Number(establecimientoId),
        tipo_solicitud: tipoSolicitud,
        motivo,
      });
      setAlertaOk(`¡Solicitud enviada con éxito! Su folio es el #${nueva.id_solicitud}.`);
      setMotivo('');
      await cargarDatos();
    } catch (err) {
      setAlertaError(err?.detail || 'No se pudo enviar la solicitud.');
    } finally {
      setEnviando(false);
    }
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
      setMensajeEncuesta(`¡Gracias! Evaluación del folio #${folioEncuesta} registrada de forma anónima.`);
      setFolioEncuesta(null);
      setComentarioLibre('');
    } catch (err) {
      setAlertaError(err?.detail || 'No se pudo registrar la encuesta.');
    }
  }

  if (cargando) {
    return <div className="container py-4 text-muted">Cargando portal ciudadano...</div>;
  }

  return (
    <div className="container py-4">
      {alertaOk && <div className="alert alert-success">{alertaOk}</div>}
      {mensajeEncuesta && <div className="alert alert-success">{mensajeEncuesta}</div>}
      {alertaError && <div className="alert alert-danger">{alertaError}</div>}

      <div className="row g-4">
        {/* Columna izquierda: Formulario de ingreso de solicitud OIRS */}
        <div className="col-lg-5">
          <div className="card shadow-sm border-0">
            <div className="card-header bg-primary text-white fw-semibold">
              Ingreso de Solicitud OIRS
            </div>
            <div className="card-body">
              <form onSubmit={manejarNuevaSolicitud}>
                <div className="mb-3">
                  <label className="form-label fw-semibold">Establecimiento (CESFAM)</label>
                  <select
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

                <div className="mb-3">
                  <label className="form-label fw-semibold">Tipo de Solicitud</label>
                  <select
                    className="form-select"
                    value={tipoSolicitud}
                    onChange={(e) => setTipoSolicitud(e.target.value)}
                  >
                    <option value="Reclamo">Reclamo</option>
                    <option value="Sugerencia">Sugerencia</option>
                    <option value="Felicitación">Felicitación</option>
                    <option value="Consulta">Consulta</option>
                  </select>
                </div>

                <div className="mb-3">
                  <label className="form-label fw-semibold">Motivo de la solicitud</label>
                  <textarea
                    className="form-control"
                    rows="4"
                    maxLength="2000"
                    placeholder="Describa su solicitud con el mayor detalle posible..."
                    value={motivo}
                    onChange={(e) => setMotivo(e.target.value)}
                    required
                  />
                  <div className="form-text text-end">{motivo.length} / 2000</div>
                </div>

                <button type="submit" className="btn btn-primary w-100 fw-semibold" disabled={enviando}>
                  {enviando ? 'Enviando...' : 'Enviar Solicitud'}
                </button>
              </form>
            </div>
          </div>
        </div>

        {/* Columna derecha: Historial de folios y encuesta de satisfacción */}
        <div className="col-lg-7">
          <div className="card shadow-sm border-0">
            <div className="card-header bg-white fw-semibold">
              Mis Solicitudes ({solicitudes.length})
            </div>
            <div className="card-body">
              {solicitudes.length === 0 ? (
                <p className="text-muted mb-0">Aún no has ingresado solicitudes.</p>
              ) : (
                <div className="d-flex flex-column gap-3">
                  {solicitudes.map((s) => (
                    <div key={s.id_solicitud} className="border rounded p-3 bg-white">
                      <div className="d-flex justify-content-between align-items-center mb-1">
                        <strong>
                          Folio #{s.id_solicitud} — {s.tipo_solicitud}
                        </strong>
                        <span
                          className={`badge ${
                            s.estado === 'Resuelto'
                              ? 'bg-success'
                              : s.estado === 'Derivado'
                              ? 'bg-warning text-dark'
                              : 'bg-primary'
                          }`}
                        >
                          {s.estado}
                        </span>
                      </div>
                      <small className="text-muted d-block mb-2">
                        {s.nombre_establecimiento} • Ingresada:{' '}
                        {new Date(s.fecha_ingreso).toLocaleDateString('es-CL')}
                      </small>
                      <p className="mb-2">{s.motivo}</p>

                      {s.respuesta_formal && (
                        <div className="alert alert-light border mb-2 py-2">
                          <strong>Respuesta oficial:</strong> {s.respuesta_formal}
                        </div>
                      )}

                      {/* Solo habilita encuesta si la solicitud está en estado Resuelto */}
                      {s.estado === 'Resuelto' && (
                        <button
                          type="button"
                          className="btn btn-outline-primary btn-sm"
                          onClick={() => setFolioEncuesta(s.id_solicitud)}
                        >
                          Evaluar atención (1 a 7)
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Panel emergente inline para responder la encuesta de satisfacción */}
              {folioEncuesta && (
                <form onSubmit={manejarEnviarEncuesta} className="mt-4 p-3 border rounded bg-light">
                  <h6 className="fw-bold mb-2">
                    Encuesta de Satisfacción — Folio #{folioEncuesta}
                  </h6>
                  <p className="small text-muted mb-2">
                    ¿Cómo evalúa nuestra atención? (1 = Muy insatisfecho/a, 7 = Muy satisfecho/a)
                  </p>
                  <div className="btn-group mb-3 w-100" role="group">
                    {[1, 2, 3, 4, 5, 6, 7].map((nota) => (
                      <button
                        key={nota}
                        type="button"
                        className={`btn ${
                          puntuacion === nota ? 'btn-primary' : 'btn-outline-primary'
                        }`}
                        onClick={() => setPuntuacion(nota)}
                      >
                        {nota}
                      </button>
                    ))}
                  </div>
                  <textarea
                    className="form-control mb-3"
                    rows="2"
                    maxLength="1000"
                    placeholder="Comentarios opcionales..."
                    value={comentarioLibre}
                    onChange={(e) => setComentarioLibre(e.target.value)}
                  />
                  <div className="d-flex gap-2">
                    <button type="submit" className="btn btn-success btn-sm">
                      Enviar Evaluación
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setFolioEncuesta(null)}
                    >
                      Cancelar
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}