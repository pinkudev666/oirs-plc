"""
URL configuration for oirs_plc project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/6.1/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from app_auth.views import (
    LoginSeguroView, 
    RegistroPacienteView,
    PerfilUsuarioView,
    SolicitarRecuperacionView,
    ConfirmarRecuperacionView,
    CambiarPasswordView
)
from app_encuestas.views import EncuestaSatisfaccionView  # Vista de encuestas en MongoDB
from django.conf import settings
from django.contrib import admin
from django.urls import path, include
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

urlpatterns = [
    # Ruta privada y aleatoria del panel de administración (oculta /admin/)
    path(settings.ADMIN_URL, admin.site.urls),
    # Devuelve el perfil del usuario logueado (Paciente o Funcionario)
    path('api/auth/me/', PerfilUsuarioView.as_view(), name='perfil_usuario'),
    # Endpoint público para registrar nuevos ciudadanos (valida RUT y crea UsuarioBase + Paciente)
    path('api/auth/register/', RegistroPacienteView.as_view(), name='registro_paciente'),
    # Endpoint para iniciar sesión con RUT y password (retorna access y refresh token)
    path('api/auth/login/', LoginSeguroView.as_view(), name='token_obtain_pair'),
    # Endpoint para renovar el access token usando el refresh token
    path('api/auth/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    # Rutas de gestión OIRS (/api/solicitudes/)
    path('api/', include('app_oirs.urls')),
    # Endpoint para registrar encuestas de satisfacción anónimas en MongoDB
    path('api/encuestas/', EncuestaSatisfaccionView.as_view(), name='encuesta_satisfaccion'),
    # Recuperación de contraseña (enlace de un solo uso y caducidad de 15 min)
    path('api/auth/password-reset/', SolicitarRecuperacionView.as_view(), name='password_reset'),
    path('api/auth/password-reset-confirm/', ConfirmarRecuperacionView.as_view(), name='password_reset_confirm'),
    path('api/auth/change-password/', CambiarPasswordView.as_view(), name='cambiar_password'),
]