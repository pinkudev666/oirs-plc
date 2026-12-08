import logging
from django.conf import settings
from django.contrib import admin
from django.contrib.auth.tokens import default_token_generator
from django.core.mail import send_mail
from django.utils.encoding import force_bytes
from django.utils.html import escape
from django.utils.http import urlsafe_base64_encode
from .models import UsuarioBase, Establecimiento, Paciente, Funcionario

logger = logging.getLogger(__name__)


# Configuración personalizada para mostrar y encriptar claves en el panel administrativo
class UsuarioBaseAdmin(admin.ModelAdmin):
    # Columnas visibles en la tabla del listado de usuarios
    list_display = ('id_usuario', 'rut', 'correo_contacto', 'is_active', 'is_staff', 'cuenta_bloqueada')
    # Barra de búsqueda por RUT o correo
    search_fields = ('rut', 'correo_contacto')

    # Se ejecuta automáticamente al guardar desde el formulario de Django Admin
    def save_model(self, request, obj, form, change):
        # Si es usuario nuevo o se cambió la contraseña en el formulario, la encripta
        if not change or 'password' in form.changed_data:
            obj.set_password(obj.password)
        super().save_model(request, obj, form, change)

        # Recarga el usuario desde la BD para que el hash del token coincida exacto al validar
        obj.refresh_from_db()

        # Al crear un usuario nuevo con correo, envía enlace de bienvenida/activación (15 min)
        if not change and obj.correo_contacto:
            uid = urlsafe_base64_encode(force_bytes(obj.pk))
            token = default_token_generator.make_token(obj)
            host = request.get_host()
            base_url = (
                'http://oirs-plc.local'
                if ('127.0.0.1' in host or 'localhost' in host)
                else f'{request.scheme}://{host}'
            )
            enlace = f'{base_url}/portal/?uid={uid}&token={token}'
            rut_seguro = escape(obj.rut)

            try:
                send_mail(
                    subject='Cuenta creada en OIRS Digital — Salud Municipal Padre Las Casas',
                    message=(
                        f'Hola,\n\nSe ha creado tu cuenta en el Portal OIRS Digital (RUT: {obj.rut}).\n'
                        f'Define tu contraseña personal usando este enlace (válido por 15 minutos):\n{enlace}\n'
                    ),
                    html_message=f"""
                    <div style="font-family: 'Open Sans', Arial, sans-serif; background:#f4f6f9; padding:30px;">
                      <div style="max-width:560px; margin:0 auto; background:#ffffff; border-radius:10px; overflow:hidden; border:1px solid #e2e8f0;">
                        <div style="background:#0055a5; color:#ffffff; padding:20px 24px; border-bottom:4px solid #0693e3;">
                          <h2 style="margin:0; font-size:18px;">Bienvenido/a — OIRS Digital Padre Las Casas</h2>
                        </div>
                        <div style="padding:24px; color:#1e293b; line-height:1.6;">
                          <p style="margin-top:0;">Hola,</p>
                          <p>Se ha creado tu cuenta institucional asociada al RUT <strong>{rut_seguro}</strong>.</p>
                          <p>Para definir tu contraseña personal, haz clic en el siguiente botón (enlace válido por <strong>15 minutos</strong>):</p>
                          <div style="text-align:center; margin:26px 0;">
                            <a href="{enlace}" style="background:#0693e3; color:#ffffff; text-decoration:none; padding:12px 24px; border-radius:6px; font-weight:bold; display:inline-block;">
                              Configurar mi Contraseña
                            </a>
                          </div>
                          <p style="font-size:12px; color:#64748b; margin-bottom:0;">
                            Departamento de Salud Municipal — Maquehue 1441, Padre Las Casas
                          </p>
                        </div>
                      </div>
                    </div>
                    """,
                    from_email=settings.DEFAULT_FROM_EMAIL,
                    recipient_list=[obj.correo_contacto],
                    fail_silently=False,
                )
            except Exception:
                logger.exception('No se pudo enviar correo de bienvenida desde Admin a %s', obj.rut)


# Registramos los modelos para gestionarlos desde Django Admin
admin.site.register(UsuarioBase, UsuarioBaseAdmin)
admin.site.register(Establecimiento)
admin.site.register(Paciente)
admin.site.register(Funcionario)