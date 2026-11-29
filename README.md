# Sistema Web de Gestión y Trazabilidad OIRS — Padre Las Casas

Plataforma web para la gestión de solicitudes ciudadanas (Reclamos, Sugerencias, Felicitaciones y Consultas) del Departamento de Salud Municipal de Padre Las Casas, en conformidad con la **Ley N° 20.584** (plazo legal de respuesta de 15 días hábiles).

## Tecnologías
- **Backend:** Python, Django, Django REST Framework, SimpleJWT
- **Bases de Datos:** PostgreSQL (núcleo transaccional y trazabilidad) + MongoDB (encuestas anónimas de satisfacción)
- **Frontend:** React (Vite) + Bootstrap 5
- **Despliegue / Portal:** WordPress + Nginx (Proxy Inverso) + Gunicorn + Certbot (HTTPS)

## Estructura del Proyecto
- `app_auth/`: Autenticación por RUT (Módulo 11), `UsuarioBase`, `Paciente`, `Funcionario`, `Establecimiento`, perfil y recuperación de contraseña.
- `app_oirs/`: Gestión de solicitudes OIRS, cálculo de días hábiles, semáforo de plazos, Row-Level Security por CESFAM y reportes híbridos.
- `app_encuestas/`: Registro de encuestas anónimas (1 a 7) en MongoDB solo para solicitudes resueltas.
- `frontend/`: Interfaz web en React + Bootstrap (Login/Registro, Portal Ciudadano, Dashboard de Funcionarios y Mi Perfil).
- `tests/`: Suite de pruebas unitarias y de integración (`python manage.py test tests -v 2`).

## Instalación Local

### 1. Backend (Django)
```bash
python -m venv venv
venv\Scripts\activate        # En Linux/Mac: source venv/bin/activate
pip install -r requirements.txt
```
Crea un archivo `.env` en la raíz con `SECRET_KEY`, `DEBUG`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT`, `MONGO_URI`, `MONGO_DB_NAME` y `CORS_ALLOWED_ORIGINS`. Luego ejecuta:
```bash
python manage.py migrate
python manage.py runserver
```

### 2. Frontend (React)
```bash
cd frontend
npm install
npm run dev
```

## Pruebas Automatizadas
```bash
python manage.py test tests -v 2
```