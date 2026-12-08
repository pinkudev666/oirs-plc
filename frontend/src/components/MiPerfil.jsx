import { useState } from 'react';
import { actualizarCorreoPerfil, cambiarPassword } from '../services/api';

/**
 * Vista de autogestión de cuenta con estética institucional PLC:
 * actualización de correo de contacto y cambio de contraseña.
 */
export default function MiPerfil({ perfil, onPerfilActualizado, onVolver }) {
  const [correo, setCorreo] = useState(perfil.correo_contacto || '');
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [confirmar, setConfirmar] = useState('');

  // Controlan el ojito de cada campo de contraseña por separado
  const [mostrarActual, setMostrarActual] = useState(false);
  const [mostrarNueva, setMostrarNueva] = useState(false);
  const [mostrarConfirmar, setMostrarConfirmar] = useState(false);

  const [mensajeOk, setMensajeOk] = useState('');
  const [error, setError] = useState('');

  // Validación regex de correo en tiempo real
  const tieneCorreo = correo.trim().length > 0;
  const correoEsValido = tieneCorreo
    ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo.trim())
    : true;

  // Validación de coincidencia de nueva contraseña
  const tieneConfirmacion = confirmar.length > 0;
  const coinciden = tieneConfirmacion && nueva === confirmar;

  async function guardarCorreo(e) {
    e.preventDefault();
    setError('');
    setMensajeOk('');
    if (tieneCorreo && !correoEsValido) {
      setError('Ingresa un correo electrónico válido.');
      return;
    }
    try {
      const res = await actualizarCorreoPerfil(correo.trim());
      onPerfilActualizado({ ...perfil, correo_contacto: res.correo_contacto });
      setMensajeOk(res.mensaje);
    } catch (err) {
      setError(err?.correo_contacto?.[0] || 'No se pudo actualizar el correo.');
    }
  }

  async function guardarPassword(e) {
    e.preventDefault();
    setError('');
    setMensajeOk('');
    if (nueva !== confirmar) {
      setError('Las contraseñas nuevas no coinciden.');
      return;
    }
    try {
      const res = await cambiarPassword(actual, nueva);
      setMensajeOk(res.mensaje);
      setActual('');
      setNueva('');
      setConfirmar('');
      setMostrarActual(false);
      setMostrarNueva(false);
      setMostrarConfirmar(false);
    } catch (err) {
      setError(err?.detail || 'No se pudo cambiar la contraseña.');
    }
  }

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-4">
        <h2 className="title-cyan mb-0">Configuración de Cuenta</h2>
        <button type="button" className="btn btn-outline-primary fw-bold" onClick={onVolver}>
          <i className="fa-solid fa-arrow-left me-2"></i> Volver al Portal
        </button>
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

      <div className="row g-4">
        {/* Columna 1: Información de la cuenta y correo de contacto */}
        <div className="col-12 col-lg-6">
          <div className="section-bar">
            <i className="fa-solid fa-id-card me-2"></i> Información de la Cuenta
          </div>
          <div className="aesthetic-table-card p-4">
            <div className="p-3 bg-light rounded border mb-4">
              <p className="mb-2">
                <strong>Nombre:</strong> {perfil.nombre_completo}
              </p>
              <p className="mb-2">
                <strong>RUT:</strong> {perfil.rut}
              </p>
              <p className="mb-0">
                <strong>Rol:</strong>{' '}
                {perfil.tipo === 'funcionario'
                  ? `${perfil.rol_acceso}${perfil.establecimiento?.nombre ? ` (${perfil.establecimiento.nombre})` : ''}`
                  : 'Ciudadano (Paciente)'}
              </p>
            </div>

            <form onSubmit={guardarCorreo}>
              <label className="form-label fw-bold" htmlFor="perfilCorreo">
                Correo de contacto
              </label>
              <input
                id="perfilCorreo"
                type="email"
                className={`form-control mb-2 ${
                  tieneCorreo ? (correoEsValido ? 'is-valid' : 'is-invalid') : ''
                }`}
                placeholder="nombre@correo.cl"
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
              />
              {tieneCorreo && !correoEsValido && (
                <div className="invalid-feedback d-block mb-2">
                  ✕ Ingresa un correo válido (ej. nombre@correo.cl)
                </div>
              )}
              <button type="submit" className="btn btn-plc mt-2">
                <i className="fa-solid fa-floppy-disk me-2"></i> Guardar Correo
              </button>
            </form>
          </div>
        </div>

        {/* Columna 2: Cambio de contraseña con ojitos */}
        <div className="col-12 col-lg-6">
          <div className="section-bar">
            <i className="fa-solid fa-lock me-2"></i> Cambiar Contraseña
          </div>
          <div className="aesthetic-table-card p-4">
            <form onSubmit={guardarPassword}>
              <div className="mb-3">
                <label className="form-label fw-bold" htmlFor="passActual">
                  Contraseña actual *
                </label>
                <div className="input-group">
                  <input
                    id="passActual"
                    type={mostrarActual ? 'text' : 'password'}
                    className="form-control"
                    value={actual}
                    onChange={(e) => setActual(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="btn btn-outline-secondary"
                    onClick={() => setMostrarActual(!mostrarActual)}
                    aria-label="Mostrar u ocultar contraseña actual"
                  >
                    <i className={`fa-solid ${mostrarActual ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                  </button>
                </div>
              </div>

              <div className="mb-3">
                <label className="form-label fw-bold" htmlFor="passNueva">
                  Nueva contraseña *
                </label>
                <div className="input-group">
                  <input
                    id="passNueva"
                    type={mostrarNueva ? 'text' : 'password'}
                    className="form-control"
                    placeholder="Mín. 8 car., mayús, minús, núm y símbolo"
                    value={nueva}
                    onChange={(e) => setNueva(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="btn btn-outline-secondary"
                    onClick={() => setMostrarNueva(!mostrarNueva)}
                    aria-label="Mostrar u ocultar nueva contraseña"
                  >
                    <i className={`fa-solid ${mostrarNueva ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                  </button>
                </div>
              </div>

              <div className="mb-4">
                <label className="form-label fw-bold" htmlFor="passConfirmar">
                  Confirmar nueva contraseña *
                </label>
                <div className="input-group has-validation">
                  <input
                    id="passConfirmar"
                    type={mostrarConfirmar ? 'text' : 'password'}
                    className={`form-control ${
                      tieneConfirmacion ? (coinciden ? 'is-valid' : 'is-invalid') : ''
                    }`}
                    value={confirmar}
                    onChange={(e) => setConfirmar(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="btn btn-outline-secondary"
                    onClick={() => setMostrarConfirmar(!mostrarConfirmar)}
                    aria-label="Mostrar u ocultar confirmación"
                  >
                    <i className={`fa-solid ${mostrarConfirmar ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                  </button>
                  {tieneConfirmacion && coinciden && (
                    <div className="valid-feedback">✓ Las contraseñas coinciden</div>
                  )}
                  {tieneConfirmacion && !coinciden && (
                    <div className="invalid-feedback">✕ Las contraseñas no coinciden</div>
                  )}
                </div>
              </div>

              <button type="submit" className="btn btn-plc">
                <i className="fa-solid fa-key me-2"></i> Actualizar Contraseña
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}