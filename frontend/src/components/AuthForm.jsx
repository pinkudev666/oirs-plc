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

// Lee el modo actual desde el hash de la URL (#/login, #/registro, #/recuperar)
function obtenerModoDesdeUrl() {
  const params = new URLSearchParams(window.location.search);
  if (params.get('uid') && params.get('token')) return 'nueva_clave';

  const hash = window.location.hash;
  if (hash === '#/login') return 'login';
  if (hash === '#/registro') return 'registro';
  if (hash === '#/recuperar') return 'recuperar';
  return 'inicio';
}

/**
 * Componente de autenticación con rutas separadas (#/login, #/registro, #/recuperar),
 * validación visual de campos obligatorios en rojo, checklist de clave segura y estética PLC.
 */
export default function AuthForm({ onLoginExitoso }) {
  // Modos posibles: 'inicio', 'login', 'registro', 'recuperar', 'nueva_clave'
  const [modo, setModo] = useState(obtenerModoDesdeUrl);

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

  // Controla si el usuario ya intentó enviar el formulario (para marcar campos vacíos en rojo)
  const [intentoEnviar, setIntentoEnviar] = useState(false);

  // Controla los botones de ojito para mostrar/ocultar contraseñas
  const [mostrarPassword, setMostrarPassword] = useState(false);
  const [mostrarConfirmar, setMostrarConfirmar] = useState(false);

  // Estados de carga y mensajes
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [mensajeOk, setMensajeOk] = useState('');

  // Escucha cambios en el enlace (?uid=...&token=...) y botones Atrás/Adelante del navegador
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const uid = params.get('uid');
    const token = params.get('token');
    if (uid && token) {
      setUidReset(uid);
      setTokenReset(token);
      setModo('nueva_clave');
    }

    function alCambiarHash() {
      setModo(obtenerModoDesdeUrl());
      setError('');
      setIntentoEnviar(false);
    }
    window.addEventListener('hashchange', alCambiarHash);
    return () => window.removeEventListener('hashchange', alCambiarHash);
  }, []);

  // Cambia de vista actualizando la ruta en la barra del navegador
  function irARuta(nuevoModo) {
    setError('');
    setMensajeOk('');
    setIntentoEnviar(false);
    setMostrarPassword(false);
    setConfirmarPassword('');
    setMostrarConfirmar(false);

    if (nuevoModo === 'inicio') {
      window.location.hash = '';
    } else if (nuevoModo !== 'nueva_clave') {
      window.location.hash = `#/${nuevoModo}`;
    }
    setModo(nuevoModo);
  }

  // Validaciones visuales en tiempo real
  const tieneRut = rut.trim().length > 0;
  const rutEsValido = tieneRut ? validarRut(rut) : false;
  const faltaRut = intentoEnviar && !tieneRut;

  const tieneNombres = nombres.trim().length > 0;
  const faltaNombres = intentoEnviar && !tieneNombres;

  const tieneApellidos = apellidos.trim().length > 0;
  const faltaApellidos = intentoEnviar && !tieneApellidos;

  const tieneCorreo = correoContacto.trim().length > 0;
  const correoEsValido = tieneCorreo
    ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correoContacto.trim())
    : false;
  const faltaCorreo = intentoEnviar && !tieneCorreo;

  const tienePassword = password.length > 0;
  const faltaPassword = intentoEnviar && !tienePassword;

  // Reglas de contraseña segura en tiempo real (coinciden con el backend)
  const reglasPassword = [
    { texto: 'Mínimo 8 caracteres', cumple: password.length >= 8 },
    { texto: 'Al menos 1 letra mayúscula (A-Z)', cumple: /[A-Z]/.test(password) },
    { texto: 'Al menos 1 letra minúscula (a-z)', cumple: /[a-z]/.test(password) },
    { texto: 'Al menos 1 número (0-9)', cumple: /\d/.test(password) },
    { texto: 'Al menos 1 símbolo (ej. !@#$%*)', cumple: /[^A-Za-z0-9\s]/.test(password) },
  ];
  const reglasCumplidas = reglasPassword.filter((r) => r.cumple).length;
  const passwordEsSegura = reglasCumplidas === reglasPassword.length;
  const porcentajePassword = Math.round((reglasCumplidas / reglasPassword.length) * 100);

  const tieneConfirmacion = confirmarPassword.length > 0;
  const faltaConfirmacion = intentoEnviar && !tieneConfirmacion;
  const passwordsCoinciden = tieneConfirmacion && password === confirmarPassword;

  async function manejarSubmit(e) {
    e.preventDefault();
    setIntentoEnviar(true);
    setError('');
    setMensajeOk('');

    // Verifica campos obligatorios vacíos según la vista activa antes de llamar al backend
    if (modo === 'login' && (!tieneRut || !tienePassword)) {
      setError('Por favor completa los campos obligatorios marcados en rojo.');
      return;
    }
    if (
      modo === 'registro' &&
      (!tieneRut || !tieneNombres || !tieneApellidos || !tieneCorreo || !tienePassword || !tieneConfirmacion)
    ) {
      setError('Por favor completa todos los campos obligatorios marcados en rojo.');
      return;
    }
    if (modo === 'recuperar' && !tieneRut) {
      setError('Debes ingresar tu RUT para recuperar la contraseña.');
      return;
    }
    if (modo === 'nueva_clave' && (!tienePassword || !tieneConfirmacion)) {
      setError('Por favor completa los campos obligatorios marcados en rojo.');
      return;
    }

    setCargando(true);

    try {
      if (modo === 'login') {
        const tokens = await loginUsuario(rut, password);
        localStorage.setItem('access_token', tokens.access);
        localStorage.setItem('refresh_token', tokens.refresh);
        const perfil = await obtenerPerfil();
        window.location.hash = '';
        onLoginExitoso(perfil);
      } else if (modo === 'registro') {
        if (!rutEsValido) {
          setError('El RUT ingresado no es válido.');
          setCargando(false);
          return;
        }
        if (!correoEsValido) {
          setError('Debes ingresar un correo electrónico válido.');
          setCargando(false);
          return;
        }
        if (!passwordEsSegura) {
          setError('Tu contraseña aún no cumple todos los requisitos de seguridad.');
          setCargando(false);
          return;
        }
        if (password !== confirmarPassword) {
          setError('Las contraseñas no coinciden.');
          setCargando(false);
          return;
        }
        await registrarPaciente({
          rut,
          nombre_completo: `${nombres.trim()} ${apellidos.trim()}`,
          correo_contacto: correoContacto.trim(),
          password,
        });
        irARuta('login');
        setMensajeOk('Cuenta creada con éxito. Ahora puedes iniciar sesión con tu RUT.');
        setPassword('');
      } else if (modo === 'recuperar') {
        const res = await solicitarRecuperacion(rut);
        setMensajeOk(res.mensaje);
      } else if (modo === 'nueva_clave') {
        if (!passwordEsSegura) {
          setError('Tu contraseña aún no cumple todos los requisitos de seguridad.');
          setCargando(false);
          return;
        }
        if (password !== confirmarPassword) {
          setError('Las contraseñas no coinciden.');
          setCargando(false);
          return;
        }
        const res = await confirmarRecuperacion(uidReset, tokenReset, password);
        window.history.replaceState({}, '', window.location.pathname);
        irARuta('login');
        setMensajeOk(res.mensaje + ' Ya puedes iniciar sesión.');
        setPassword('');
      }
    } catch (err) {
      if (err?.detail) {
        setError(err.detail);
      } else if (err?.rut) {
        setError(err.rut[0]);
      } else if (err?.nombre_completo) {
        setError(err.nombre_completo[0]);
      } else if (err?.correo_contacto) {
        setError(err.correo_contacto[0]);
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

  const tituloBarra = {
    login: 'Acceso a Usuarios Registrados',
    registro: 'Registro de Cuenta Ciudadana',
    recuperar: 'Recuperar Contraseña',
    nueva_clave: 'Establecer Nueva Contraseña',
  }[modo];

  return (
    <div>
      {/* Pantalla inicial de opciones de acceso */}
      {modo === 'inicio' && (
        <>
          <div className="row g-4 mb-4">
            <div className="col-12 col-lg-8">
              <h2 className="title-cyan">Información y Plazos de Atención</h2>
              <p className="mb-0">
                Bienvenido a la OIRS Digital de la Red de Salud Municipal de Padre Las Casas. A
                través de esta plataforma usted puede ingresar reclamos, sugerencias, consultas o
                felicitaciones dirigidas a nuestros establecimientos (CESFAM). Su requerimiento
                será respondido en un plazo máximo de <strong>15 días hábiles</strong> (Ley N°
                20.584).
              </p>
            </div>
            <div className="col-12 col-lg-4">
              <div className="p-3 bg-light border-start border-4 border-primary rounded-end h-100">
                <h5 className="fw-bold mb-2">
                  <i className="fa-solid fa-circle-info text-primary me-1"></i> Canales de Atención
                </h5>
                <ul className="list-unstyled mb-0 small">
                  <li className="mb-1">
                    <i className="fa-solid fa-location-dot text-primary me-2"></i> Maquehue N° 1441,
                    Padre Las Casas
                  </li>
                  <li className="mb-1">
                    <i className="fa-regular fa-clock text-primary me-2"></i> Lun a Vie: 08:30 a
                    13:00 hrs.
                  </li>
                  <li>
                    <i className="fa-solid fa-phone text-primary me-2"></i> 45 2 590 000
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div className="section-bar">
            <i className="fa-solid fa-door-open me-2"></i> Seleccione cómo desea ingresar al portal
          </div>

          <div className="row g-4">
            <div className="col-12 col-md-6">
              <div
                role="button"
                tabIndex={0}
                className="access-mode-card"
                onClick={() => irARuta('login')}
                onKeyDown={(e) => e.key === 'Enter' && irARuta('login')}
              >
                <div className="d-flex align-items-start gap-3">
                  <div className="text-primary fs-2">
                    <i className="fa-solid fa-user-check"></i>
                  </div>
                  <div>
                    <h4 className="fw-bold mb-2">Ingresar con mi Cuenta</h4>
                    <p className="text-muted mb-3">
                      Inicie sesión con su RUT y contraseña para ingresar solicitudes, revisar sus
                      folios o gestionar casos OIRS.
                    </p>
                    <span className="btn btn-plc btn-sm">
                      Ir a Iniciar Sesión <i className="fa-solid fa-arrow-right ms-1"></i>
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="col-12 col-md-6">
              <div
                role="button"
                tabIndex={0}
                className="access-mode-card"
                onClick={() => irARuta('registro')}
                onKeyDown={(e) => e.key === 'Enter' && irARuta('registro')}
              >
                <div className="d-flex align-items-start gap-3">
                  <div className="text-primary fs-2">
                    <i className="fa-solid fa-user-plus"></i>
                  </div>
                  <div>
                    <h4 className="fw-bold mb-2">Crear Cuenta Ciudadana</h4>
                    <p className="text-muted mb-3">
                      ¿Primera vez en el portal? Regístrese con su RUT y datos básicos para enviar
                      requerimientos y evaluar la atención.
                    </p>
                    <span className="btn btn-plc btn-sm">
                      Ir a Registrarse <i className="fa-solid fa-arrow-right ms-1"></i>
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Vistas dedicadas con campos en vertical centrados */}
      {modo !== 'inicio' && (
        <div className="row justify-content-center">
          <div className="col-12 col-md-8 col-lg-6">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <button
                type="button"
                className="btn btn-outline-primary btn-sm fw-bold"
                onClick={() => irARuta('inicio')}
              >
                <i className="fa-solid fa-arrow-left me-1"></i> Volver
              </button>
              {modo === 'login' && (
                <button
                  type="button"
                  className="btn btn-link btn-sm text-decoration-none fw-semibold"
                  onClick={() => irARuta('registro')}
                >
                  ¿No tienes cuenta? Regístrate aquí
                </button>
              )}
              {modo === 'registro' && (
                <button
                  type="button"
                  className="btn btn-link btn-sm text-decoration-none fw-semibold"
                  onClick={() => irARuta('login')}
                >
                  ¿Ya tienes cuenta? Inicia sesión
                </button>
              )}
            </div>

            <div className="section-bar">
              <i className="fa-solid fa-key me-2"></i>
              {tituloBarra}
            </div>

            <div className="aesthetic-table-card p-4">
              {error && (
                <div className="alert alert-danger" role="alert">
                  <i className="fa-solid fa-triangle-exclamation me-2"></i>
                  {error}
                </div>
              )}
              {mensajeOk && (
                <div className="alert alert-success" role="alert">
                  <i className="fa-solid fa-circle-check me-2"></i>
                  {mensajeOk}
                </div>
              )}

              <form onSubmit={manejarSubmit} noValidate>
                {/* Campo RUT */}
                {modo !== 'nueva_clave' && (
                  <div className="mb-3">
                    <label className="form-label fw-bold" htmlFor="authRut">
                      RUT *
                    </label>
                    <input
                      id="authRut"
                      type="text"
                      className={`form-control ${
                        faltaRut
                          ? 'is-invalid'
                          : tieneRut
                          ? rutEsValido
                            ? 'is-valid'
                            : 'is-invalid'
                          : ''
                      }`}
                      placeholder="Ej: 19123456-1"
                      value={rut}
                      onChange={(e) => setRut(e.target.value)}
                    />
                    {faltaRut && (
                      <div className="invalid-feedback">✕ Este campo es obligatorio</div>
                    )}
                    {tieneRut && rutEsValido && (
                      <div className="valid-feedback">✓ RUT válido</div>
                    )}
                    {tieneRut && !rutEsValido && (
                      <div className="invalid-feedback">✕ El RUT ingresado no es válido</div>
                    )}
                  </div>
                )}

                {/* Campos exclusivos de Registro en vertical */}
                {modo === 'registro' && (
                  <>
                    <div className="mb-3">
                      <label className="form-label fw-bold" htmlFor="authNombres">
                        Nombres *
                      </label>
                      <input
                        id="authNombres"
                        type="text"
                        className={`form-control ${faltaNombres ? 'is-invalid' : ''}`}
                        placeholder="Ej: Camila Paz"
                        value={nombres}
                        onChange={(e) => setNombres(soloLetras(e.target.value))}
                      />
                      {faltaNombres && (
                        <div className="invalid-feedback">✕ Este campo es obligatorio</div>
                      )}
                    </div>

                    <div className="mb-3">
                      <label className="form-label fw-bold" htmlFor="authApellidos">
                        Apellidos *
                      </label>
                      <input
                        id="authApellidos"
                        type="text"
                        className={`form-control ${faltaApellidos ? 'is-invalid' : ''}`}
                        placeholder="Ej: Rojas Vidal"
                        value={apellidos}
                        onChange={(e) => setApellidos(soloLetras(e.target.value))}
                      />
                      {faltaApellidos && (
                        <div className="invalid-feedback">✕ Este campo es obligatorio</div>
                      )}
                    </div>

                    <div className="mb-3">
                      <label className="form-label fw-bold" htmlFor="authCorreo">
                        Correo de contacto *
                      </label>
                      <input
                        id="authCorreo"
                        type="email"
                        className={`form-control ${
                          faltaCorreo
                            ? 'is-invalid'
                            : tieneCorreo
                            ? correoEsValido
                              ? 'is-valid'
                              : 'is-invalid'
                            : ''
                        }`}
                        placeholder="nombre@correo.cl"
                        value={correoContacto}
                        onChange={(e) => setCorreoContacto(e.target.value)}
                      />
                      {faltaCorreo && (
                        <div className="invalid-feedback">✕ Este campo es obligatorio</div>
                      )}
                      {tieneCorreo && correoEsValido && (
                        <div className="valid-feedback">✓ Correo válido</div>
                      )}
                      {tieneCorreo && !correoEsValido && (
                        <div className="invalid-feedback">
                          ✕ Ingresa un correo válido (ej. nombre@correo.cl)
                        </div>
                      )}
                    </div>
                  </>
                )}

                {/* Campo Contraseña */}
                {modo !== 'recuperar' && (
                  <div className="mb-3">
                    <label className="form-label fw-bold" htmlFor="authPass">
                      {modo === 'nueva_clave' ? 'Nueva Contraseña *' : 'Contraseña *'}
                    </label>
                    <div className="input-group has-validation">
                      <input
                        id="authPass"
                        type={mostrarPassword ? 'text' : 'password'}
                        className={`form-control ${faltaPassword ? 'is-invalid' : ''}`}
                        placeholder={
                          modo === 'registro' || modo === 'nueva_clave'
                            ? 'Cree una contraseña segura'
                            : 'Ingrese su contraseña'
                        }
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn btn-outline-secondary"
                        onClick={() => setMostrarPassword(!mostrarPassword)}
                        aria-label="Mostrar u ocultar contraseña"
                      >
                        <i className={`fa-solid ${mostrarPassword ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                      </button>
                      {faltaPassword && (
                        <div className="invalid-feedback">✕ Este campo es obligatorio</div>
                      )}
                    </div>

                    {/* Checklist visual de requisitos en tiempo real */}
                    {(modo === 'registro' || modo === 'nueva_clave') && password.length > 0 && (
                      <div className="mt-2">
                        <div className="progress mb-2" style={{ height: '6px' }}>
                          <div
                            className={`progress-bar ${
                              passwordEsSegura
                                ? 'bg-success'
                                : reglasCumplidas >= 3
                                ? 'bg-warning'
                                : 'bg-danger'
                            }`}
                            style={{ width: `${porcentajePassword}%` }}
                          ></div>
                        </div>
                        <div
                          className={`p-3 rounded border small ${
                            passwordEsSegura
                              ? 'bg-success-subtle border-success'
                              : 'bg-danger-subtle border-danger'
                          }`}
                        >
                          <div className="fw-bold mb-1">
                            {passwordEsSegura ? (
                              <span className="text-success">
                                <i className="fa-solid fa-shield-check me-1"></i> ¡Contraseña segura!
                              </span>
                            ) : (
                              <span className="text-danger">
                                <i className="fa-solid fa-circle-exclamation me-1"></i> Para crear
                                una clave segura te falta:
                              </span>
                            )}
                          </div>
                          <ul className="list-unstyled mb-0">
                            {reglasPassword.map((regla) => (
                              <li
                                key={regla.texto}
                                className={
                                  regla.cumple ? 'text-success fw-semibold' : 'text-danger'
                                }
                              >
                                <i
                                  className={`fa-solid ${
                                    regla.cumple ? 'fa-check' : 'fa-xmark'
                                  } me-2`}
                                ></i>
                                {regla.texto}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Confirmar Contraseña */}
                {(modo === 'registro' || modo === 'nueva_clave') && (
                  <div className="mb-4">
                    <label className="form-label fw-bold" htmlFor="authConfirmPass">
                      Confirmar Contraseña *
                    </label>
                    <div className="input-group has-validation">
                      <input
                        id="authConfirmPass"
                        type={mostrarConfirmar ? 'text' : 'password'}
                        className={`form-control ${
                          faltaConfirmacion
                            ? 'is-invalid'
                            : tieneConfirmacion
                            ? passwordsCoinciden
                              ? 'is-valid'
                              : 'is-invalid'
                            : ''
                        }`}
                        placeholder="Repite tu contraseña"
                        value={confirmarPassword}
                        onChange={(e) => setConfirmarPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn btn-outline-secondary"
                        onClick={() => setMostrarConfirmar(!mostrarConfirmar)}
                        aria-label="Mostrar u ocultar confirmación de contraseña"
                      >
                        <i
                          className={`fa-solid ${mostrarConfirmar ? 'fa-eye-slash' : 'fa-eye'}`}
                        ></i>
                      </button>
                      {faltaConfirmacion && (
                        <div className="invalid-feedback">✕ Este campo es obligatorio</div>
                      )}
                      {tieneConfirmacion && passwordsCoinciden && (
                        <div className="valid-feedback">✓ Las contraseñas coinciden</div>
                      )}
                      {tieneConfirmacion && !passwordsCoinciden && (
                        <div className="invalid-feedback">✕ Las contraseñas no coinciden</div>
                      )}
                    </div>
                  </div>
                )}

                <button type="submit" className="btn btn-plc w-100 mt-2" disabled={cargando}>
                  <i className="fa-solid fa-right-to-bracket me-2"></i>
                  {cargando
                    ? 'Procesando...'
                    : modo === 'login'
                    ? 'Ingresar al Portal'
                    : modo === 'registro'
                    ? 'Crear Cuenta Ciudadana'
                    : modo === 'recuperar'
                    ? 'Enviar Enlace de Recuperación'
                    : 'Guardar Nueva Contraseña'}
                </button>

                <div className="text-center mt-3">
                  {modo === 'login' && (
                    <button
                      type="button"
                      className="btn btn-link btn-sm text-decoration-none fw-semibold"
                      onClick={() => irARuta('recuperar')}
                    >
                      <i className="fa-solid fa-unlock-keyhole me-1"></i> ¿Olvidaste tu contraseña?
                    </button>
                  )}
                  {(modo === 'recuperar' || modo === 'nueva_clave') && (
                    <button
                      type="button"
                      className="btn btn-link btn-sm text-decoration-none fw-semibold"
                      onClick={() => irARuta('login')}
                    >
                      <i className="fa-solid fa-arrow-left me-1"></i> Volver a Iniciar Sesión
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}