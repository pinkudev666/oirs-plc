import { useState } from 'react';
import { actualizarCorreoPerfil, cambiarPassword } from '../services/api';

// Ícono SVG reutilizable para los botones de mostrar/ocultar contraseña
function OjoIcono({ visible }) {
  return visible ? (
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="currentColor" viewBox="0 0 16 16">
      <path d="m10.79 12.912-1.614-1.615a3.5 3.5 0 0 1-4.474-4.474l-2.06-2.06C.938 6.278 0 8 0 8s3 5.5 8 5.5a7 7 0 0 0 2.79-.588M5.21 3.088A7 7 0 0 1 8 2.5c5 0 8 5.5 8 5.5s-.939 1.721-2.641 3.238l-2.062-2.062a3.5 3.5 0 0 0-4.474-4.474z"/>
      <path d="M5.525 7.646a2.5 2.5 0 0 0 2.829 2.829zm4.95.708-2.829-2.83a2.5 2.5 0 0 1 2.829 2.829zm3.171 6-12-12 .708-.708 12 12z"/>
    </svg>
  ) : (
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="currentColor" viewBox="0 0 16 16">
      <path d="M16 8s-3-5.5-8-5.5S0 8 0 8s3 5.5 8 5.5S16 8 16 8M1.173 8a13 13 0 0 1 1.66-2.043C4.12 4.668 5.88 3.5 8 3.5s3.879 1.168 5.168 2.457A13 13 0 0 1 14.828 8q-.086.13-.195.288c-.335.48-.83 1.12-1.465 1.755C11.879 11.332 10.119 12.5 8 12.5s-3.879-1.168-5.168-2.457A13 13 0 0 1 1.172 8z"/>
      <path d="M8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M4.5 8a3.5 3.5 0 1 1 7 0 3.5 3.5 0 0 1-7 0"/>
    </svg>
  );
}

// Vista de autogestión de cuenta (correo de contacto y cambio de contraseña)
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
    <div className="container py-4">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h4 className="fw-bold mb-0">Mi Perfil</h4>
        <button className="btn btn-outline-secondary btn-sm" onClick={onVolver}>
          ← Volver al inicio
        </button>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {mensajeOk && <div className="alert alert-success">{mensajeOk}</div>}

      <div className="row g-4">
        {/* Tarjeta 1: Datos de la cuenta y correo de contacto */}
        <div className="col-md-6">
          <div className="card border-0 shadow-sm h-100">
            <div className="card-header bg-primary text-white fw-semibold">
              Información de la Cuenta
            </div>
            <div className="card-body">
              <p className="mb-1"><strong>Nombre:</strong> {perfil.nombre_completo}</p>
              <p className="mb-1"><strong>RUT:</strong> {perfil.rut}</p>
              <p className="mb-3">
                <strong>Rol:</strong>{' '}
                {perfil.tipo === 'funcionario'
                  ? `${perfil.rol_acceso} (${perfil.establecimiento?.nombre})`
                  : 'Ciudadano (Paciente)'}
              </p>

              <form onSubmit={guardarCorreo}>
                <label className="form-label fw-semibold">Correo de contacto</label>
                <input
                  type="email"
                  className={`form-control mb-2 ${ tieneCorreo ? (correoEsValido ? 'is-valid' : 'is-invalid') : '' }`} placeholder="nombre@correo.cl" value={correo} onChange={(e) => setCorreo(e.target.value)} /> {tieneCorreo && !correoEsValido && ( <div className="invalid-feedback d-block mb-2"> ✕ Ingresa un correo válido (ej. nombre@correo.cl) </div> )} <button type="submit" className="btn btn-primary btn-sm mt-2"> Guardar correo </button> </form> </div> </div> </div>  {/* Tarjeta 2: Cambio de contraseña con botones de ojito */} <div className="col-md-6"> <div className="card border-0 shadow-sm h-100"> <div className="card-header bg-white fw-semibold"> Cambiar Contraseña </div> <div className="card-body"> <form onSubmit={guardarPassword}> <div className="mb-3"> <label className="form-label fw-semibold">Contraseña actual</label> <div className="input-group"> <input type={mostrarActual ? 'text' : 'password'} className="form-control" value={actual} onChange={(e) => setActual(e.target.value)} required /> <button type="button" className="btn btn-outline-secondary" onClick={() => setMostrarActual(!mostrarActual)} aria-label="Mostrar u ocultar contraseña actual" > <OjoIcono visible={mostrarActual} /> </button> </div> </div>  <div className="mb-3"> <label className="form-label fw-semibold">Nueva contraseña</label> <div className="input-group"> <input type={mostrarNueva ? 'text' : 'password'} className="form-control" placeholder="Mín. 8 caracteres, mayúscula, minúscula, número y símbolo" value={nueva} onChange={(e) => setNueva(e.target.value)} required /> <button type="button" className="btn btn-outline-secondary" onClick={() => setMostrarNueva(!mostrarNueva)} aria-label="Mostrar u ocultar nueva contraseña" > <OjoIcono visible={mostrarNueva} /> </button> </div> </div>  <div className="mb-3"> <label className="form-label fw-semibold">Confirmar nueva contraseña</label> <div className="input-group has-validation"> <input type={mostrarConfirmar ? 'text' : 'password'} className={`form-control ${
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
                      <OjoIcono visible={mostrarConfirmar} />
                    </button>
                    {tieneConfirmacion && coinciden && (
                      <div className="valid-feedback">✓ Las contraseñas coinciden</div>
                    )}
                    {tieneConfirmacion && !coinciden && (
                      <div className="invalid-feedback">✕ Las contraseñas no coinciden</div>
                    )}
                  </div>
                </div>

                <button type="submit" className="btn btn-success btn-sm">
                  Actualizar contraseña
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}