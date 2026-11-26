import { useEffect, useState } from 'react';
import AuthForm from './components/AuthForm';
import PortalPaciente from './components/PortalPaciente';
import DashboardFuncionario from './components/DashboardFuncionario';
import MiPerfil from './components/MiPerfil';
import { obtenerPerfil } from './services/api';

export default function App() {
  // Guarda los datos del usuario autenticado (null si no hay sesión)
  const [perfil, setPerfil] = useState(null);
  const [verificando, setVerificando] = useState(true);
  // Controla si se muestra la vista "Mi Perfil" en vez del portal/dashboard
  const [verPerfil, setVerPerfil] = useState(false);

  // Al abrir o recargar la página, verifica si ya existe un token válido guardado
  useEffect(() => {
    const token = localStorage.getItem('access_token');
    if (!token) {
      setVerificando(false);
      return;
    }

    obtenerPerfil()
      .then((datos) => setPerfil(datos))
      .catch(() => {
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
      })
      .finally(() => setVerificando(false));
  }, []);

  // Cierra sesión borrando los tokens JWT y volviendo a la vista inicial
  function cerrarSesion() {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    setPerfil(null);
    setVerPerfil(false);
  }

  if (verificando) {
    return (
      <div className="container py-5 text-center text-muted">
        Cargando sesión...
      </div>
    );
  }

  // Si no hay sesión iniciada, muestra la pantalla de Login / Registro
  if (!perfil) {
    return (
      <div className="bg-light min-vh-100">
        <AuthForm onLoginExitoso={(datos) => setPerfil(datos)} />
      </div>
    );
  }

  // Si ya inició sesión, muestra la barra superior y la vista correspondiente
  return (
    <div className="bg-light min-vh-100">
      <nav className="navbar navbar-dark bg-primary px-4 shadow-sm">
        <span className="navbar-brand fw-bold">
          Sistema OIRS — Padre Las Casas
        </span>
        <div className="d-flex align-items-center gap-3 text-white">
          <small>
            <strong>{perfil.nombre_completo}</strong>{' '}
            ({perfil.tipo === 'funcionario' ? perfil.rol_acceso : 'Ciudadano'})
          </small>
          <button
            className="btn btn-light btn-sm"
            onClick={() => setVerPerfil(!verPerfil)}
          >
            {verPerfil ? 'Inicio' : 'Mi Perfil'}
          </button>
          <button
            className="btn btn-outline-light btn-sm"
            onClick={cerrarSesion}
          >
            Cerrar sesión
          </button>
        </div>
      </nav>

      {/* Si verPerfil está activo muestra MiPerfil; si no, el portal según rol */}
      {verPerfil ? (
        <MiPerfil
          perfil={perfil}
          onPerfilActualizado={(nuevo) => setPerfil(nuevo)}
          onVolver={() => setVerPerfil(false)}
        />
      ) : perfil.tipo === 'paciente' ? (
        <PortalPaciente />
      ) : (
        <DashboardFuncionario perfil={perfil} />
      )}
    </div>
  );
}