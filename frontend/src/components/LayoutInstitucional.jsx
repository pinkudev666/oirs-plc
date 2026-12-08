import { useState, useEffect } from 'react';

/**
 * Marco institucional de la Municipalidad de Padre Las Casas.
 * Incluye barra de accesibilidad (Zoom), cabecera oficial, banner y pie de página.
 */
export default function LayoutInstitucional({
  usuario,
  tituloBanner = 'OIRS Digital — Salud Municipal',
  subtituloBanner = 'Oficina de Informaciones, Reclamos y Sugerencias',
  migaActual = 'Portal Ciudadano',
  vistaPerfil = false,
  onTogglePerfil,
  onCerrarSesion,
  navItems = [],
  children,
}) {
  // Escala de accesibilidad WCAG (1 = 100%, 1.15 = 125%, 1.3 = 150%)
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    document.documentElement.style.setProperty('--zoom-scale', String(zoom));
  }, [zoom]);

  return (
    <div className="d-flex flex-column min-vh-100">
      {/* BARRA SUPERIOR DE ACCESIBILIDAD Y SESIÓN */}
      <div className="demo-bar sticky-top">
        <div className="container d-flex flex-column flex-lg-row justify-content-between align-items-start align-items-lg-center gap-2">
          {/* Lado izquierdo: accesibilidad Zoom */}
          <div className="d-flex align-items-center flex-wrap gap-2">
            <span className="small text-light">
              <i className="fa-solid fa-universal-access text-info me-1"></i> Accesibilidad:
            </span>
            <button
              type="button"
              className={`btn btn-sm py-0 px-2 ${zoom === 1 ? 'btn-info text-dark fw-bold' : 'btn-outline-light'}`}
              onClick={() => setZoom(1)}
            >
              100%
            </button>
            <button
              type="button"
              className={`btn btn-sm py-0 px-2 ${zoom === 1.15 ? 'btn-info text-dark fw-bold' : 'btn-outline-light'}`}
              onClick={() => setZoom(1.15)}
            >
              125%
            </button>
            <button
              type="button"
              className={`btn btn-sm py-0 px-2 ${zoom === 1.3 ? 'btn-warning text-dark fw-bold' : 'btn-outline-warning'}`}
              onClick={() => setZoom(1.3)}
            >
              150%
            </button>
          </div>

          {/* Lado derecho: información de usuario autenticado y botones de sesión */}
          <div className="d-flex align-items-center flex-wrap gap-2">
            {usuario ? (
              <>
                <span className="small text-light me-1">
                  <i className="fa-solid fa-circle-user text-info me-1"></i>
                  <strong>{usuario.nombre_completo || usuario.nombres || usuario.rut}</strong>
                  {usuario.rol && (
                    <span className="badge bg-secondary ms-2 text-uppercase">{usuario.rol}</span>
                  )}
                </span>
                {onTogglePerfil && (
                  <button
                    type="button"
                    className={`demo-pill ${vistaPerfil ? 'active' : ''}`}
                    onClick={onTogglePerfil}
                  >
                    <i className="fa-solid fa-user-gear me-1"></i>
                    {vistaPerfil ? 'Volver al Portal' : 'Mi Perfil'}
                  </button>
                )}
                {onCerrarSesion && (
                  <button
                    type="button"
                    className="demo-pill border-danger text-danger"
                    onClick={onCerrarSesion}
                  >
                    <i className="fa-solid fa-right-from-bracket me-1"></i> Cerrar Sesión
                  </button>
                )}
              </>
            ) : (
              <a href="/" className="demo-pill text-decoration-none">
                <i className="fa-solid fa-arrow-left me-1"></i> Volver al Sitio Institucional
              </a>
            )}
          </div>
        </div>
      </div>

      {/* 1. FRANJA SUPERIOR AZUL MARINO */}
      <div className="plc-top-utility">
        <div className="container d-flex flex-wrap justify-content-center justify-content-md-between align-items-center gap-3">
          <div className="d-flex flex-wrap justify-content-center gap-3 gap-md-4">
            <a href="https://www.padrelascasas.cl/" target="_blank" rel="noreferrer">
              <i className="fa-regular fa-file-lines"></i> Transparencia Activa
            </a>
            <a href="https://www.portaltransparencia.cl/" target="_blank" rel="noreferrer">
              <i className="fa-solid fa-scale-balanced"></i> Solicitud Ley de Transparencia
            </a>
            <a href="/">
              <i className="fa-solid fa-heart-pulse"></i> Departamento de Salud
            </a>
          </div>
          <div className="d-none d-md-flex align-items-center gap-3">
            <a href="tel:+56452590000">
              <i className="fa-solid fa-phone"></i> 45 2 590 000
            </a>
            <a href="mailto:oirs.salud@padrelascasas.cl" title="Correo OIRS">
              <i className="fa-solid fa-envelope"></i>
            </a>
          </div>
        </div>
      </div>

      {/* 2. FRANJA BLANCA CON LOGO CENTRADO Y CORTE DIAGONAL AZUL */}
      <div className="plc-brand-band">
        <div className="container plc-brand-content d-flex justify-content-center align-items-center">
          <a href="/" className="text-decoration-none">
            <img
              src={`${import.meta.env.BASE_URL}logo-muni-plc.png`}
              alt="Logo Municipalidad de Padre Las Casas"
              className="logo-muni-centrado"
            />
          </a>
        </div>
      </div>

      {/* 3. SUB-BARRA DE NAVEGACIÓN OIRS */}
      <nav className="navbar navbar-expand-lg navbar-dark plc-subnav py-0">
        <div className="container">
          <span className="navbar-brand font-condensed fw-bold text-uppercase fs-6 py-2">
            <i className="fa-solid fa-hospital-user text-info me-2"></i>Salud Municipal — OIRS Digital
          </span>
          {navItems.length > 0 && (
            <>
              <button
                className="navbar-toggler my-1"
                type="button"
                data-bs-toggle="collapse"
                data-bs-target="#menuOirs"
                aria-controls="menuOirs"
                aria-expanded="false"
                aria-label="Abrir menú"
              >
                <span className="navbar-toggler-icon"></span>
              </button>
              <div className="collapse navbar-collapse justify-content-end" id="menuOirs">
                <ul className="navbar-nav">
                  {navItems.map((item) => (
                    <li className="nav-item" key={item.id}>
                      <button
                        type="button"
                        className={`nav-link btn btn-link border-0 ${item.active ? 'active' : ''}`}
                        onClick={item.onClick}
                      >
                        {item.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </div>
      </nav>

      {/* 4. BANNER HERO EN TONO TEAL INSTITUCIONAL */}
      <section className="hero-banner">
        <div className="container d-flex flex-column flex-md-row justify-content-between align-items-start align-items-md-center gap-3">
          <div>
            <h1>{tituloBanner}</h1>
            <p className="mb-0 text-white opacity-90">{subtituloBanner}</p>
          </div>
          <div className="breadcrumb-tag">
            Inicio / Salud Municipal / <span className="text-white fw-bold">{migaActual}</span>
          </div>
        </div>
      </section>

      {/* CONTENIDO PRINCIPAL */}
      <main className="container my-4 my-md-5 flex-grow-1">{children}</main>

      {/* PIE DE PÁGINA INSTITUCIONAL */}
      <footer className="main-footer">
        <div className="container">
          <div className="row g-4 justify-content-between">
            <div className="col-12 col-md-6 col-lg-5">
              <h5>Marco Normativo y Enlaces</h5>
              <ul className="footer-list">
                <li>
                  <a href="https://www.bcn.cl/leychile/navegar?idNorma=1039348" target="_blank" rel="noreferrer">
                    Ley N° 20.584 (Derechos y Deberes del Paciente)
                  </a>
                </li>
                <li>
                  <a href="https://www.portaltransparencia.cl/" target="_blank" rel="noreferrer">
                    Portal Transparencia Activa — MU194
                  </a>
                </li>
                <li>
                  <a href="https://www.superdesalud.gob.cl/" target="_blank" rel="noreferrer">
                    Superintendencia de Salud
                  </a>
                </li>
                <li>
                  <a href="https://www.padrelascasas.cl/" target="_blank" rel="noreferrer">
                    Municipalidad de Padre Las Casas
                  </a>
                </li>
              </ul>
            </div>
            <div className="col-12 col-md-6 col-lg-5">
              <h5>Contacto Departamento de Salud</h5>
              <p className="mb-2">
                <i className="fa-solid fa-location-dot text-info me-2"></i> Maquehue 1441, Padre Las Casas
              </p>
              <p className="mb-2">
                <i className="fa-solid fa-phone text-info me-2"></i> 45 2 590 000
              </p>
              <p className="mb-0">
                <i className="fa-solid fa-envelope text-info me-2"></i> oirs.salud@padrelascasas.cl
              </p>
            </div>
          </div>
        </div>
      </footer>
      <div className="post-footer">
        <div className="container d-flex flex-column flex-sm-row justify-content-between align-items-center gap-2 text-center text-sm-start">
          <span>2026 &copy; Departamento de Salud Municipal — Padre Las Casas</span>
          <span>OIRS Digital</span>
        </div>
      </div>
    </div>
  );
}