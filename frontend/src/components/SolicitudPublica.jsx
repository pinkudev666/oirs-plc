import { useEffect, useState } from 'react';
import { obtenerEstablecimientos, crearSolicitudPublica } from '../services/api';

// Tipos de solicitud disponibles (ordenados como en el formulario oficial OIRS)
const TIPOS_SOLICITUD = ['Reclamo', 'Consulta', 'Sugerencia', 'Felicitación'];
// Medios de entrega de respuesta disponibles
const MEDIOS_RESPUESTA = ['Email', 'Carta Certificada', 'Retiro en Oficina'];

/**
 * Formulario público para que un ciudadano ingrese una solicitud OIRS sin crear cuenta.
 * Exige Nombre completo y RUT por trazabilidad (Ley N° 20.584) y respeta su medio de respuesta.
 */
export default function SolicitudPublica({ onVolverLogin }) {
  const [establecimientos, setEstablecimientos] = useState([]);
  const [nombre, setNombre] = useState('');
  const [rut, setRut] = useState('');
  const [medioRespuesta, setMedioRespuesta] = useState('Email');
  const [correo, setCorreo] = useState('');
  const [direccionPostal, setDireccionPostal] = useState('');
  const [establecimiento, setEstablecimiento] = useState('');
  const [tipoSolicitud, setTipoSolicitud] = useState('Reclamo');
  const [motivo, setMotivo] = useState('');

  const [intentado, setIntentado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [folioCreado, setFolioCreado] = useState(null);

  // Carga los CESFAM disponibles desde el endpoint público
  useEffect(() => {
    obtenerEstablecimientos()
      .then((lista) => {
        setEstablecimientos(lista || []);
        if (lista && lista.length > 0) {
          setEstablecimiento(String(lista[0].id_establecimiento));
        }
      })
      .catch(() => {
        setError('No se pudo cargar la lista de establecimientos.');
      });
  }, []);

  // Envía la solicitud sin autenticación
  async function manejarEnvio(e) {
    e.preventDefault();
    setIntentado(true);
    setError('');

    const faltaCorreo = medioRespuesta === 'Email' && !correo.trim();
    const faltaDireccion = medioRespuesta === 'Carta Certificada' && !direccionPostal.trim();

    if (!nombre.trim() || !rut.trim() || !establecimiento || !tipoSolicitud || !motivo.trim() || faltaCorreo || faltaDireccion) {
      setError('Completa todos los campos obligatorios marcados con *.');
      return;
    }

    setEnviando(true);
    try {
      const resp = await crearSolicitudPublica({
        nombre_ciudadano: nombre.trim(),
        rut_ciudadano: rut.trim(),
        medio_respuesta: medioRespuesta,
        correo_ciudadano: medioRespuesta === 'Email' ? correo.trim() : null,
        direccion_postal: medioRespuesta === 'Carta Certificada' ? direccionPostal.trim() : null,
        establecimiento: Number(establecimiento),
        tipo_solicitud: tipoSolicitud,
        motivo: motivo.trim(),
      });
      setFolioCreado(resp.id_solicitud);
    } catch (err) {
      if (err?.rut_ciudadano?.[0]) {
        setError(err.rut_ciudadano[0]);
      } else if (err?.correo_ciudadano?.[0]) {
        setError(err.correo_ciudadano[0]);
      } else if (err?.direccion_postal?.[0]) {
        setError(err.direccion_postal[0]);
      } else if (err?.detail) {
        setError(err.detail);
      } else {
        setError('No fue posible registrar tu solicitud. Revisa los datos ingresados.');
      }
    } finally {
      setEnviando(false);
    }
  }

  // Reinicia el formulario para ingresar otra solicitud
  function nuevaSolicitud() {
    setFolioCreado(null);
    setNombre('');
    setRut('');
    setMedioRespuesta('Email');
    setCorreo('');
    setDireccionPostal('');
    setTipoSolicitud('Reclamo');
    setMotivo('');
    setIntentado(false);
    setError('');
  }

  // Pantalla de confirmación con el N° de Folio generado
  if (folioCreado) {
    return (
      <div className="mx-auto" style={{ maxWidth: '640px' }}>
        <div className="aesthetic-table-card p-4 text-center">
          <div className="mb-3">
            <i className="fa-solid fa-circle-check text-success" style={{ fontSize: '3rem' }}></i>
          </div>
          <h4 className="fw-bold text-dark mb-2">¡Solicitud Ingresada Exitosamente!</h4>
          <p className="text-muted mb-3">
            Tu requerimiento quedó registrado en el Departamento de Salud Municipal con el siguiente número de seguimiento:
          </p>
          <div className="d-inline-block bg-light border border-primary rounded px-4 py-2 mb-3">
            <span className="text-muted small d-block">N° DE FOLIO</span>
            <span className="fs-2 fw-bold text-primary">#{folioCreado}</span>
          </div>
          {medioRespuesta === 'Email' && correo.trim() && (
            <p className="small text-success fw-semibold mb-3">
              <i className="fa-solid fa-envelope-circle-check me-1"></i>
              Enviamos el comprobante a <strong>{correo.trim()}</strong>.
            </p>
          )}
          {medioRespuesta === 'Carta Certificada' && (
            <p className="small text-primary fw-semibold mb-3">
              <i className="fa-solid fa-envelope-open-text me-1"></i>
              La respuesta será despachada por Carta Certificada a: <strong>{direccionPostal.trim()}</strong>.
            </p>
          )}
          {medioRespuesta === 'Retiro en Oficina' && (
            <p className="small text-primary fw-semibold mb-3">
              <i className="fa-solid fa-building me-1"></i>
              Podrás retirar la respuesta en la Oficina OIRS del establecimiento presentando tu N° de Folio y cédula de identidad.
            </p>
          )}
          <div className="d-flex flex-wrap justify-content-center gap-2 mt-2">
            <button type="button" className="btn btn-plc" onClick={nuevaSolicitud}>
              <i className="fa-solid fa-plus me-2"></i> Ingresar Otra Solicitud
            </button>
            <button type="button" className="btn btn-outline-primary fw-bold" onClick={onVolverLogin}>
              <i className="fa-solid fa-arrow-left me-2"></i> Volver al Acceso
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto" style={{ maxWidth: '760px' }}>
      <div className="d-flex justify-content-between align-items-center mb-3">
        <button type="button" className="btn btn-outline-secondary btn-sm fw-bold" onClick={onVolverLogin}>
          <i className="fa-solid fa-arrow-left me-2"></i> Volver a Iniciar Sesión
        </button>
        <span className="badge bg-info text-dark">Ingreso Ciudadano sin Cuenta</span>
      </div>

      <div className="section-bar">
        <i className="fa-solid fa-file-signature me-2"></i> Formulario de Registro de Solicitud Ciudadana
      </div>

      <form onSubmit={manejarEnvio} noValidate className="aesthetic-table-card p-4">
        {/* Casillas horizontales de tipo de solicitud estilo formulario oficial */}
        <div className="mb-3 p-3 bg-light border rounded">
          <label className="form-label fw-bold d-block mb-2">
            Tipo de Solicitud *
          </label>
          <div className="d-flex flex-wrap gap-2">
            {TIPOS_SOLICITUD.map((tipo) => {
              const seleccionado = tipoSolicitud === tipo;
              return (
                <label
                  key={tipo}
                  className={`d-flex align-items-center gap-2 px-3 py-2 rounded border fw-semibold ${
                    seleccionado
                      ? 'bg-primary text-white border-primary shadow-sm'
                      : 'bg-white text-dark border-secondary-subtle'
                  }`}
                  style={{ cursor: 'pointer', userSelect: 'none' }}
                >
                  <input
                    type="radio"
                    name="tipoSolicitudPublica"
                    value={tipo}
                    checked={seleccionado}
                    onChange={(e) => setTipoSolicitud(e.target.value)}
                    className="form-check-input m-0"
                  />
                  <span>{tipo}</span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Selector de dónde desea recibir la respuesta */}
        <div className="mb-4 p-3 bg-light border rounded">
          <label className="form-label fw-bold d-block mb-2">
            Indique Dónde Desea Recibir Respuesta *
          </label>
          <div className="d-flex flex-wrap gap-3">
            {MEDIOS_RESPUESTA.map((medio) => (
              <label key={medio} className="form-check-label d-flex align-items-center gap-2" style={{ cursor: 'pointer' }}>
                <input
                  type="radio"
                  name="medioRespuestaPublico"
                  value={medio}
                  checked={medioRespuesta === medio}
                  onChange={(e) => setMedioRespuesta(e.target.value)}
                  className="form-check-input m-0"
                />
                <span className="fw-semibold">{medio}</span>
              </label>
            ))}
          </div>
        </div>

        {error && (
          <div className="alert alert-danger border-2" role="alert">
            <i className="fa-solid fa-triangle-exclamation me-2"></i>
            {error}
          </div>
        )}

        <div className="row g-3">
          <div className="col-12 col-md-6">
            <label className="form-label fw-bold" htmlFor="pubNombre">
              Nombre Completo *
            </label>
            <input
              id="pubNombre"
              type="text"
              className={`form-control ${intentado && !nombre.trim() ? 'is-invalid' : ''}`}
              placeholder="Ej: María González"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
            />
            {intentado && !nombre.trim() && (
              <div className="invalid-feedback">✕ Este campo es obligatorio</div>
            )}
          </div>

          <div className="col-12 col-md-6">
            <label className="form-label fw-bold" htmlFor="pubRut">
              RUT *
            </label>
            <input
              id="pubRut"
              type="text"
              className={`form-control ${intentado && !rut.trim() ? 'is-invalid' : ''}`}
              placeholder="Ej: 12345678-9"
              value={rut}
              onChange={(e) => setRut(e.target.value)}
            />
            {intentado && !rut.trim() && (
              <div className="invalid-feedback">✕ Este campo es obligatorio</div>
            )}
          </div>

          <div className="col-12 col-md-6">
            <label className="form-label fw-bold" htmlFor="pubEst">
              Establecimiento (CESFAM) *
            </label>
            <select
              id="pubEst"
              className="form-select"
              value={establecimiento}
              onChange={(e) => setEstablecimiento(e.target.value)}
            >
              {establecimientos.map((est) => (
                <option key={est.id_establecimiento} value={est.id_establecimiento}>
                  {est.nombre_cesfam}
                </option>
              ))}
            </select>
          </div>

          {medioRespuesta === 'Email' && (
            <div className="col-12 col-md-6">
              <label className="form-label fw-bold" htmlFor="pubCorreo">
                Correo Electrónico *
              </label>
              <input
                id="pubCorreo"
                type="email"
                className={`form-control ${intentado && !correo.trim() ? 'is-invalid' : ''}`}
                placeholder="correo@ejemplo.cl"
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
              />
              {intentado && !correo.trim() && (
                <div className="invalid-feedback">✕ Este campo es obligatorio</div>
              )}
            </div>
          )}

          {medioRespuesta === 'Carta Certificada' && (
            <div className="col-12 col-md-6">
              <label className="form-label fw-bold" htmlFor="pubDireccion">
                Dirección Postal (para Carta Certificada) *
              </label>
              <input
                id="pubDireccion"
                type="text"
                className={`form-control ${intentado && !direccionPostal.trim() ? 'is-invalid' : ''}`}
                placeholder="Ej: Maquehue 1441, Padre Las Casas"
                value={direccionPostal}
                onChange={(e) => setDireccionPostal(e.target.value)}
              />
              {intentado && !direccionPostal.trim() && (
                <div className="invalid-feedback">✕ Este campo es obligatorio</div>
              )}
            </div>
          )}

          {medioRespuesta === 'Retiro en Oficina' && (
            <div className="col-12 col-md-6 d-flex align-items-end">
              <div className="alert alert-info py-2 px-3 mb-0 w-100 small">
                <i className="fa-solid fa-building me-1"></i>
                Retirarás tu respuesta en la Oficina OIRS del CESFAM con tu N° de Folio y cédula.
              </div>
            </div>
          )}

          <div className="col-12">
            <label className="form-label fw-bold" htmlFor="pubMotivo">
              Descripción / Motivo *
            </label>
            <textarea
              id="pubMotivo"
              rows="4"
              className={`form-control ${intentado && !motivo.trim() ? 'is-invalid' : ''}`}
              placeholder="Describe brevemente tu solicitud, fecha aproximada de atención y detalles relevantes..."
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
            />
            {intentado && !motivo.trim() && (
              <div className="invalid-feedback">✕ Este campo es obligatorio</div>
            )}
          </div>
        </div>

        <div className="mt-4 d-grid">
          <button type="submit" className="btn btn-plc btn-lg" disabled={enviando}>
            <i className="fa-solid fa-paper-plane me-2"></i>
            {enviando ? 'Enviando solicitud...' : 'Enviar Solicitud OIRS'}
          </button>
        </div>
      </form>
    </div>
  );
}