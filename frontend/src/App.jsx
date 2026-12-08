import { useEffect, useState } from 'react';
import LayoutInstitucional from './components/LayoutInstitucional';
import AuthForm from './components/AuthForm';
import SolicitudPublica from './components/SolicitudPublica';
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
  // Controla si el ciudadano eligió ingresar una solicitud sin registrarse
  const [modoSinRegistro, setModoSinRegistro] = useState(
    window.location.hash === '#/sin-registro'
  );

  // Sincroniza el estado si el usuario cambia el hash en el navegador
  useEffect(() => {
    function manejarHash() {
      setModoSinRegistro(window.location.hash === '#/sin-registro');
    }
    window.addEventListener('hashchange', manejarHash);
    return () => window.removeEventListener('hashchange', manejarHash);
  }, []);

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

  // Pantalla de carga inicial mientras se valida el token
  if (verificando) {
    return (
      <LayoutInstitucional
        tituloBanner="OIRS Digital — Salud Municipal"
        migaActual="Verificando sesión"
      >
        <div className="py-5 text-center text-muted">
          <div className="spinner-border text-primary me-2" role="status"></div>
          Cargando sesión...
        </div>
      </LayoutInstitucional>
    );
  }

  // Si no hay sesión iniciada, permite Login/Registro o Ingreso Ciudadano sin Registro
  if (!perfil) {
    if (modoSinRegistro) {
      return (
        <LayoutInstitucional
          tituloBanner="Ingreso Ciudadano OIRS"
          migaActual="Solicitud sin Registro"
        >
          <SolicitudPublica
            onVolverLogin={() => {
              setModoSinRegistro(false);
              window.location.hash = '#/login';
            }}
          />
        </LayoutInstitucional>
      );
    }

    return (
      <LayoutInstitucional
        tituloBanner="OIRS Digital — Salud Municipal"
        migaActual="Acceso al Portal"
      >
        <div className="mx-auto mb-4" style={{ maxWidth: '520px' }}>
          <div className="aesthetic-table-card p-3 d-flex flex-column flex-sm-row align-items-center justify-content-between gap-2 bg-light">
            <div className="small text-dark">
              <strong>¿No deseas registrarte?</strong>
              <div className="text-muted">Puedes ingresar tu solicitud solo con tu RUT.</div>
            </div>
            <button
              type="button"
              className="btn btn-plc btn-sm text-nowrap"
              onClick={() => {
                setModoSinRegistro(true);
                window.location.hash = '#/sin-registro';
              }}
            >
              <i className="fa-solid fa-file-signature me-1"></i> Ingresar sin Registro
            </button>
          </div>
        </div>
        <AuthForm onLoginExitoso={(datos) => setPerfil(datos)} />
      </LayoutInstitucional>
    );
  }

  // Etiqueta legible del rol para la barra superior y el banner
  const esFuncionario = perfil.tipo === 'funcionario';
  const rolLegible = esFuncionario ? perfil.rol_acceso : null;
  const esDireccion = esFuncionario && perfil.rol_acceso === 'Dirección';

  let tituloBanner = 'OIRS Digital — Salud Municipal';
  let migaActual = 'Portal Ciudadano';

  if (verPerfil) {
    tituloBanner = 'Mi Perfil de Usuario';
    migaActual = 'Mi Perfil';
  } else if (esDireccion) {
    tituloBanner = 'Control de Gestión y Plazos';
    migaActual = 'Dirección Dpto. Salud';
  } else if (esFuncionario) {
    tituloBanner = 'Dashboard Operativo OIRS';
    migaActual = 'Encargado CESFAM';
  }

  return (
    <LayoutInstitucional
      usuario={{ ...perfil, rol: rolLegible }}
      tituloBanner={tituloBanner}
      migaActual={migaActual}
      vistaPerfil={verPerfil}
      onTogglePerfil={() => setVerPerfil(!verPerfil)}
      onCerrarSesion={cerrarSesion}
    >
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
    </LayoutInstitucional>
  );
}