// URL base de tu API en Django
const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api';

// Construye las cabeceras HTTP e incluye el Token JWT si hay sesión iniciada
function obtenerHeaders(requiereAuth = true) {
  const headers = {
    'Content-Type': 'application/json',
  };
  if (requiereAuth) {
    const token = localStorage.getItem('access_token');
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }
  return headers;
}

// Iniciar sesión con RUT y contraseña (retorna access y refresh token)
export async function loginUsuario(rut, password) {
  const res = await fetch(`${API_URL}/auth/login/`, {
    method: 'POST',
    headers: obtenerHeaders(false),
    body: JSON.stringify({ rut, password }),
  });
  const data = await res.json();
  if (!res.ok) throw data;
  return data;
}

// Registrar un nuevo ciudadano (valida RUT Módulo 11 en Django)
export async function registrarPaciente(datos) {
  const res = await fetch(`${API_URL}/auth/register/`, {
    method: 'POST',
    headers: obtenerHeaders(false),
    body: JSON.stringify(datos),
  });
  const data = await res.json();
  if (!res.ok) throw data;
  return data;
}

// Obtener perfil y rol del usuario logueado (lo crearemos en el Paso 29)
export async function obtenerPerfil() {
  const res = await fetch(`${API_URL}/auth/me/`, {
    headers: obtenerHeaders(true),
  });
  const data = await res.json();
  if (!res.ok) throw data;
  return data;
}

// Listar solicitudes (Django filtra automáticamente según Row-Level Security)
export async function obtenerSolicitudes() {
  const res = await fetch(`${API_URL}/solicitudes/`, {
    headers: obtenerHeaders(true),
  });
  const data = await res.json();
  if (!res.ok) throw data;
  return data;
}

// Crear una nueva solicitud OIRS (solo pacientes)
export async function crearSolicitud(datos) {
  const res = await fetch(`${API_URL}/solicitudes/`, {
    method: 'POST',
    headers: obtenerHeaders(true),
    body: JSON.stringify(datos),
  });
  const data = await res.json();
  if (!res.ok) throw data;
  return data;
}

// Actualizar estado y respuesta formal de una solicitud (solo funcionarios)
export async function actualizarSolicitud(id, datos) {
  const res = await fetch(`${API_URL}/solicitudes/${id}/`, {
    method: 'PATCH',
    headers: obtenerHeaders(true),
    body: JSON.stringify(datos),
  });
  const data = await res.json();
  if (!res.ok) throw data;
  return data;
}

// Enviar encuesta de satisfacción anónima a MongoDB
export async function enviarEncuesta(datos) {
  const res = await fetch(`${API_URL}/encuestas/`, {
    method: 'POST',
    headers: obtenerHeaders(true),
    body: JSON.stringify(datos),
  });
  const data = await res.json();
  if (!res.ok) throw data;
  return data;
}

// Obtener reporte consolidado con filtros opcionales por recinto y fecha (solo Encargado OIRS y Dirección)
export async function obtenerReportes(filtros = {}) {
  const params = new URLSearchParams();
  if (filtros.establecimiento) params.append('establecimiento', filtros.establecimiento);
  if (filtros.fecha_desde) params.append('fecha_desde', filtros.fecha_desde);
  if (filtros.fecha_hasta) params.append('fecha_hasta', filtros.fecha_hasta);

  const query = params.toString();
  const url = query ? `${API_URL}/reportes/?${query}` : `${API_URL}/reportes/`;

  const res = await fetch(url, {
    headers: obtenerHeaders(true),
  });
  const data = await res.json();
  if (!res.ok) throw data;
  return data;
}

// Obtener lista de CESFAM para el formulario ciudadano
export async function obtenerEstablecimientos() {
  const res = await fetch(`${API_URL}/establecimientos/`, {
    headers: obtenerHeaders(false),
  });
  const data = await res.json();
  if (!res.ok) throw data;
  return data;
}

// Solicita el enlace de recuperación de contraseña al correo del RUT ingresado
export async function solicitarRecuperacion(rut) {
  const res = await fetch(`${API_URL}/auth/password-reset/`, {
    method: 'POST',
    headers: obtenerHeaders(false),
    body: JSON.stringify({ rut }),
  });
  const data = await res.json();
  if (!res.ok) throw data;
  return data;
}

// Confirma el cambio de contraseña usando el uid y token del enlace
export async function confirmarRecuperacion(uid, token, new_password) {
  const res = await fetch(`${API_URL}/auth/password-reset-confirm/`, {
    method: 'POST',
    headers: obtenerHeaders(false),
    body: JSON.stringify({ uid, token, new_password }),
  });
  const data = await res.json();
  if (!res.ok) throw data;
  return data;
}

// Actualiza el correo de contacto del usuario autenticado
export async function actualizarCorreoPerfil(correo_contacto) {
  const res = await fetch(`${API_URL}/auth/me/`, {
    method: 'PATCH',
    headers: obtenerHeaders(true),
    body: JSON.stringify({ correo_contacto }),
  });
  const data = await res.json();
  if (!res.ok) throw data;
  return data;
}

// Cambia la contraseña del usuario autenticado validando su clave actual
export async function cambiarPassword(current_password, new_password) {
  const res = await fetch(`${API_URL}/auth/change-password/`, {
    method: 'POST',
    headers: obtenerHeaders(true),
    body: JSON.stringify({ current_password, new_password }),
  });
  const data = await res.json();
  if (!res.ok) throw data;
  return data;
}

// Enviar una solicitud OIRS ciudadana sin iniciar sesión (endpoint público)
export async function crearSolicitudPublica(datos) {
  const res = await fetch(`${API_URL}/solicitudes-publicas/`, {
    method: 'POST',
    headers: obtenerHeaders(false),
    body: JSON.stringify(datos),
  });
  const data = await res.json();
  if (!res.ok) throw data;
  return data;
}