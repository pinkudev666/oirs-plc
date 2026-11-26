import { useEffect, useState } from 'react';
import {
  loginUsuario,
  registrarPaciente,
  obtenerPerfil,
  solicitarRecuperacion,
  confirmarRecuperacion,
} from '../services/api';
import { validarRut } from '../utils/validarRut';

// Filtra cualquier carácter que no sea letra (con tildes/ñ) o espacio
function soloLetras(texto) {
  return texto.replace(/[^a-zA-ZáéíóúÁÉÍÓÚüÜñÑ\s]/g, '');
}

// Componente de autenticación: Login, Registro, Solicitar recuperación y Nueva clave
export default function AuthForm({ onLoginExitoso }) {
  // Modos posibles: 'login', 'registro', 'recuperar', 'nueva_clave'
  const [modo, setModo] = useState('login');

  // Parámetros del enlace de recuperación (?uid=...&token=...)
  const [uidReset, setUidReset] = useState('');
  const [tokenReset, setTokenReset] = useState('');

  // Campos del formulario
  const [rut, setRut] = useState('');
  const [password, setPassword] = useState('');
  const [confirmarPassword, setConfirmarPassword] = useState('');
  const [nombres, setNombres] = useState('');
  const [apellidos, setApellidos] = useState('');
  const [correoContacto, setCorreoContacto] = useState('');

  // Controla los botones de ojito para mostrar/ocultar contraseñas
  const [mostrarPassword, setMostrarPassword] = useState(false);
  const [mostrarConfirmar, setMostrarConfirmar] = useState(false);

  // Estados de carga y mensajes
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [mensajeOk, setMensajeOk] = useState('');

  // Si el usuario abrió el enlace del correo (?uid=...&token=...), pasa directo a 'nueva_clave'
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const uid = params.get('uid');
    const token = params.get('token');
    if (uid && token) {
      setUidReset(uid);
      setTokenReset(token);
      setModo('nueva_clave');
    }
  }, []);

  // Limpia alertas y campos sensibles al cambiar de vista
  function cambiarModo(nuevoModo) {
    setModo(nuevoModo);
    setError('');
    setMensajeOk('');
    setMostrarPassword(false);
    setConfirmarPassword('');
    setMostrarConfirmar(false);
  }

  // Validaciones visuales en tiempo real
  const tieneRut = rut.trim().length > 0;
  const rutEsValido = tieneRut ? validarRut(rut) : false;

  const tieneCorreo = correoContacto.trim().length > 0;
  const correoEsValido = tieneCorreo
    ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correoContacto.trim())
    : true;

  const tieneConfirmacion = confirmarPassword.length > 0;
  const passwordsCoinciden = tieneConfirmacion && password === confirmarPassword;

  async function manejarSubmit(e) {
    e.preventDefault();
    setError('');
    setMensajeOk('');
    setCargando(true);

    try {
      if (modo === 'login') {
        const tokens = await loginUsuario(rut, password);
        localStorage.setItem('access_token', tokens.access);
        localStorage.setItem('refresh_token', tokens.refresh);
        const perfil = await obtenerPerfil();
        onLoginExitoso(perfil);
      } else if (modo === 'registro') {
        if (password !== confirmarPassword) {
          setError('Las contraseñas no coinciden.');
          setCargando(false);
          return;
        }
        await registrarPaciente({
          rut,
          nombre_completo: `${nombres.trim()} ${apellidos.trim()}`,
          correo_contacto: correoContacto.trim() || null,
          password,
        });
        setMensajeOk('Cuenta creada con éxito. Ahora puedes iniciar sesión con tu RUT.');
        cambiarModo('login');
        setPassword('');
      } else if (modo === 'recuperar') {
        const res = await solicitarRecuperacion(rut);
        setMensajeOk(res.mensaje);
      } else if (modo === 'nueva_clave') {
        if (password !== confirmarPassword) {
          setError('Las contraseñas no coinciden.');
          setCargando(false);
          return;
        }
        const res = await confirmarRecuperacion(uidReset, tokenReset, password);
        // Limpia ?uid=...&token=... de la barra del navegador y vuelve a Login
        window.history.replaceState({}, '', '/');
        setMensajeOk(res.mensaje + ' Ya puedes iniciar sesión.');
        cambiarModo('login');
        setPassword('');
      }
    } catch (err) {
      if (err?.detail) {
        setError(err.detail);
      } else if (err?.rut) {
        setError(err.rut[0]);
      } else if (err?.nombre_completo) {
        setError(err.nombre_completo[0]);
      } else if (err?.password) {
        setError(err.password[0]);
      } else if (err?.new_password) {
        setError(err.new_password[0]);
      } else {
        setError('Ocurrió un error al conectar con el servidor. Revisa tus datos.');
      }
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="container py-5">
      <div className="row justify-content-center">
        <div className="col-md-6 col-lg-5">
          <div className="card shadow-sm border-0">
            <div className="card-header bg-primary text-white text-center py-3">
              <h4 className="mb-0 fw-bold">Sistema OIRS - Padre Las Casas</h4>
              <small>Departamento de Salud Municipal</small>
            </div>

            <div className="card-body p-4">
              {/* Pestañas principales visibles solo en Login y Registro */}
              {(modo === 'login' || modo === 'registro') && (
                <ul className="nav nav-pills nav-fill mb-4">
                  <li className="nav-item">
                    <button
                      type="button"
                      className={`nav-link ${modo === 'login' ? 'active' : ''}`}
                      onClick={() => cambiarModo('login')}
                    >
                      Iniciar Sesión
                    </button>
                  </li>
                  <li className="nav-item">
                    <button
                      type="button"
                      className={`nav-link ${modo === 'registro' ? 'active' : ''}`}
                      onClick={() => cambiarModo('registro')}
                    >
                      Registrarse (Ciudadano)
                    </button>
                  </li>
                </ul>
              )}

              {modo === 'recuperar' && (
                <h5 className="fw-bold mb-3 text-center">Recuperar Contraseña</h5>
              )}
              {modo === 'nueva_clave' && (
                <h5 className="fw-bold mb-3 text-center">Establecer Nueva Contraseña</h5>
              )}

              {error && <div className="alert alert-danger">{error}</div>}
              {mensajeOk && <div className="alert alert-success">{mensajeOk}</div>}

              <form onSubmit={manejarSubmit}>
                {/* Campo RUT visible en Login, Registro y Recuperar */}
                {modo !== 'nueva_clave' && (
                  <div className="mb-3">
                    <label className="form-label fw-semibold">RUT</label>
                    <input
                      type="text"
                      className={`form-control ${
                        tieneRut ? (rutEsValido ? 'is-valid' : 'is-invalid') : ''
                      }`}
                      placeholder="Ej: 19123456-1"
                      value={rut}
                      onChange={(e) => setRut(e.target.value)}
                      required
                    />
                    {tieneRut && rutEsValido && (
                      <div className="valid-feedback">✓ RUT válido</div>
                    )}
                    {tieneRut && !rutEsValido && (
                      <div className="invalid-feedback">✕ El RUT ingresado no es válido</div>
                    )}
                  </div>
                )}

                {modo === 'registro' && (
                  <>
                    <div className="row">
                      <div className="col-md-6 mb-3">
                        <label className="form-label fw-semibold">Nombres</label>
                        <input
                          type="text"
                          className="form-control"
                          placeholder="Ej: Camila Paz"
                          value={nombres}
                          onChange={(e) => setNombres(soloLetras(e.target.value))}
                          required
                        />
                      </div>
                      <div className="col-md-6 mb-3">
                        <label className="form-label fw-semibold">Apellidos</label>
                        <input
                          type="text"
                          className="form-control"
                          placeholder="Ej: Rojas Vidal"
                          value={apellidos}
                          onChange={(e) => setApellidos(soloLetras(e.target.value))}
                          required
                        />
                      </div>
                    </div>

                    <div className="mb-3">
                      <label className="form-label fw-semibold">
                        Correo de contacto <span className="text-muted fw-normal">(opcional)</span>
                      </label>
                      <input
                        type="email"
                        className={`form-control ${
                          tieneCorreo ? (correoEsValido ? 'is-valid' : 'is-invalid') : ''
                        }`}
                        placeholder="nombre@correo.cl"
                        value={correoContacto}
                        onChange={(e) => setCorreoContacto(e.target.value)}
                      />
                      {tieneCorreo && correoEsValido && (
                        <div className="valid-feedback">✓ Correo válido</div>
                      )}
                      {tieneCorreo && !correoEsValido && (
                        <div className="invalid-feedback">✕ Ingresa un correo válido (ej. nombre@correo.cl)</div>
                      )}
                    </div>
                  </>
                )}

                {/* Campo Contraseña visible en Login, Registro y Nueva Clave */}
                {modo !== 'recuperar' && (
                  <div className="mb-4">
                    <label className="form-label fw-semibold">
                      {modo === 'nueva_clave' ? 'Nueva Contraseña' : 'Contraseña'}
                    </label>
                    <div className="input-group">
                      <input
                        type={mostrarPassword ? 'text' : 'password'}
                        className="form-control"
                        placeholder={
                          modo === 'registro' || modo === 'nueva_clave'
                            ? 'Mín. 8 caracteres, mayúscula, minúscula, número y símbolo'
                            : 'Ingrese su contraseña'
                        }
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                      />
                      <button
                        type="button"
                        className="btn btn-outline-secondary"
                        onClick={() => setMostrarPassword(!mostrarPassword)}
                        aria-label="Mostrar u ocultar contraseña"
                      >
                        {mostrarPassword ? (
                          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="currentColor" viewBox="0 0 16 16">
                            <path d="m10.79 12.912-1.614-1.615a3.5 3.5 0 0 1-4.474-4.474l-2.06-2.06C.938 6.278 0 8 0 8s3 5.5 8 5.5a7 7 0 0 0 2.79-.588M5.21 3.088A7 7 0 0 1 8 2.5c5 0 8 5.5 8 5.5s-.939 1.721-2.641 3.238l-2.062-2.062a3.5 3.5 0 0 0-4.474-4.474z"/>
                            <path d="M5.525 7.646a2.5 2.5 0 0 0 2.829 2.829zm4.95.708-2.829-2.83a2.5 2.5 0 0 1 2.829 2.829zm3.171 6-12-12 .708-.708 12 12z"/>
                          </svg>
                        ) : (
                          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="currentColor" viewBox="0 0 16 16">
                            <path d="M16 8s-3-5.5-8-5.5S0 8 0 8s3 5.5 8 5.5S16 8 16 8M1.173 8a13 13 0 0 1 1.66-2.043C4.12 4.668 5.88 3.5 8 3.5s3.879 1.168 5.168 2.457A13 13 0 0 1 14.828 8q-.086.13-.195.288c-.335.48-.83 1.12-1.465 1.755C11.879 11.332 10.119 12.5 8 12.5s-3.879-1.168-5.168-2.457A13 13 0 0 1 1.172 8z"/>
                            <path d="M8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M4.5 8a3.5 3.5 0 1 1 7 0 3.5 3.5 0 0 1-7 0"/>
                          </svg>
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {/* Confirmar Contraseña visible en Registro y Nueva Clave */}
                {(modo === 'registro' || modo === 'nueva_clave') && (
                  <div className="mb-4">
                    <label className="form-label fw-semibold">Confirmar Contraseña</label>
                    <div className="input-group has-validation">
                      <input
                        type={mostrarConfirmar ? 'text' : 'password'}
                        className={`form-control ${
                          tieneConfirmacion
                            ? passwordsCoinciden
                              ? 'is-valid'
                              : 'is-invalid'
                            : ''
                        }`}
                        placeholder="Repite tu contraseña"
                        value={confirmarPassword}
                        onChange={(e) => setConfirmarPassword(e.target.value)}
                        required
                      />
                      <button
                        type="button"
                        className="btn btn-outline-secondary"
                        onClick={() => setMostrarConfirmar(!mostrarConfirmar)}
                        aria-label="Mostrar u ocultar confirmación de contraseña"
                      >
                        {mostrarConfirmar ? (
                          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="currentColor" viewBox="0 0 16 16">
                            <path d="m10.79 12.912-1.614-1.615a3.5 3.5 0 0 1-4.474-4.474l-2.06-2.06C.938 6.278 0 8 0 8s3 5.5 8 5.5a7 7 0 0 0 2.79-.588M5.21 3.088A7 7 0 0 1 8 2.5c5 0 8 5.5 8 5.5s-.939 1.721-2.641 3.238l-2.062-2.062a3.5 3.5 0 0 0-4.474-4.474z"/>
                            <path d="M5.525 7.646a2.5 2.5 0 0 0 2.829 2.829zm4.95.708-2.829-2.83a2.5 2.5 0 0 1 2.829 2.829zm3.171 6-12-12 .708-.708 12 12z"/>
                          </svg>
                        ) : (
                          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="currentColor" viewBox="0 0 16 16">
                            <path d="M16 8s-3-5.5-8-5.5S0 8 0 8s3 5.5 8 5.5S16 8 16 8M1.173 8a13 13 0 0 1 1.66-2.043C4.12 4.668 5.88 3.5 8 3.5s3.879 1.168 5.168 2.457A13 13 0 0 1 14.828 8q-.086.13-.195.288c-.335.48-.83 1.12-1.465 1.755C11.879 11.332 10.119 12.5 8 12.5s-3.879-1.168-5.168-2.457A13 13 0 0 1 1.172 8z"/>
                            <path d="M8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M4.5 8a3.5 3.5 0 1 1 7 0 3.5 3.5 0 0 1-7 0"/>
                          </svg>
                        )}
                      </button>
                      {tieneConfirmacion && passwordsCoinciden && (
                        <div className="valid-feedback">✓ Las contraseñas coinciden</div>
                      )}
                      {tieneConfirmacion && !passwordsCoinciden && (
                        <div className="invalid-feedback">✕ Las contraseñas no coinciden</div>
                      )}
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  className="btn btn-primary w-100 fw-semibold"
                  disabled={cargando}
                >
                  {cargando
                    ? 'Procesando...'
                    : modo === 'login'
                    ? 'Ingresar'
                    : modo === 'registro'
                    ? 'Crear Cuenta Ciudadana'
                    : modo === 'recuperar'
                    ? 'Enviar enlace de recuperación'
                    : 'Guardar nueva contraseña'}
                </button>

                {/* Enlaces inferiores para ir o volver de recuperación */}
                {modo === 'login' && (
                  <div className="text-center mt-3">
                    <button
                      type="button"
                      className="btn btn-link btn-sm text-decoration-none"
                      onClick={() => cambiarModo('recuperar')}
                    >
                      ¿Olvidaste tu contraseña?
                    </button>
                  </div>
                )}
                {(modo === 'recuperar' || modo === 'nueva_clave') && (
                  <div className="text-center mt-3">
                    <button
                      type="button"
                      className="btn btn-link btn-sm text-decoration-none"
                      onClick={() => cambiarModo('login')}
                    >
                      Volver a Iniciar Sesión
                    </button>
                  </div>
                )}
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}