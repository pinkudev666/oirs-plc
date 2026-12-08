import re
import logging
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email
from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.core.mail import send_mail
from django.utils.encoding import force_bytes, force_str
from django.utils.html import escape
from django.utils.http import urlsafe_base64_encode, urlsafe_base64_decode
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework.views import APIView
from .models import UsuarioBase
from .serializers import (
    RegistroPacienteSerializer,
    SolicitarRecuperacionSerializer,
    ConfirmarRecuperacionSerializer,
)

# Endpoint público para que un ciudadano cree su cuenta
logger = logging.getLogger(__name__)

# Envía el correo HTML de recuperación de contraseña (válido por 15 minutos)
def _enviar_correo_recuperacion(request, usuario):
    if not usuario.correo_contacto:
        return
    uid = urlsafe_base64_encode(force_bytes(usuario.pk))
    token = default_token_generator.make_token(usuario)
    origen = request.headers.get('Origin') or 'http://localhost:5173'
    enlace = f"{origen}/portal/?uid={uid}&token={token}"

    try:
        send_mail(
            subject='Recuperación de contraseña — Sistema OIRS Padre Las Casas',
            message=(
                f'Hola,\n\nUsa este enlace (válido por 15 minutos y de un solo uso) '
                f'para restablecer tu contraseña:\n{enlace}\n'
            ),
            html_message=f"""
            <div style="font-family: 'Open Sans', Arial, sans-serif; background:#f4f6f9; padding:30px;">
              <div style="max-width:560px; margin:0 auto; background:#ffffff; border-radius:10px; overflow:hidden; border:1px solid #e2e8f0;">
                <div style="background:#0055a5; color:#ffffff; padding:20px 24px; border-bottom:4px solid #0693e3;">
                  <h2 style="margin:0; font-size:18px;">Recuperación de Contraseña — OIRS Digital</h2>
                </div>
                <div style="padding:24px; color:#1e293b; line-height:1.6;">
                  <p style="margin-top:0;">Hola,</p>
                  <p>Recibimos una solicitud o bloqueo preventivo para restablecer la contraseña de tu cuenta en el Portal OIRS.</p>
                  <p>Este enlace es válido por <strong>15 minutos</strong> y puede utilizarse <strong>una sola vez</strong>:</p>
                  <div style="text-align:center; margin:26px 0;">
                    <a href="{enlace}" style="background:#0693e3; color:#ffffff; text-decoration:none; padding:12px 24px; border-radius:6px; font-weight:bold; display:inline-block;">
                      Restablecer mi Contraseña
                    </a>
                  </div>
                  <p style="font-size:12px; color:#64748b; margin-bottom:0;">
                    Si no solicitaste este cambio, puedes ignorar este mensaje.
                  </p>
                </div>
              </div>
            </div>
            """,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[usuario.correo_contacto],
            fail_silently=False,
        )
    except Exception:
        logger.exception('No se pudo enviar correo de recuperación al usuario %s', usuario.rut)


# Login seguro con mensajes en español, límite de 3 intentos y bloqueo preventivo
class LoginSeguroView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        rut_raw = (request.data.get('rut') or '').strip()
        password = request.data.get('password') or ''

        limpio = rut_raw.replace('.', '').replace('-', '').upper()
        rut_normalizado = f"{limpio[:-1]}-{limpio[-1]}" if len(limpio) >= 2 else rut_raw

        usuario = UsuarioBase.objects.filter(rut=rut_normalizado).first()
        if not usuario:
            usuario = UsuarioBase.objects.filter(rut=rut_raw).first()

        # Si el RUT no existe o la cuenta está desactivada, mensaje genérico en español
        if not usuario or not usuario.is_active:
            return Response(
                {'detail': 'RUT o contraseña incorrectos.'},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        # Si ya estaba bloqueada, exige usar el enlace enviado al correo
        if usuario.cuenta_bloqueada:
            return Response(
                {
                    'detail': (
                        'Tu cuenta está bloqueada por seguridad tras 3 intentos fallidos. '
                        'Revisa tu correo para restablecer tu contraseña (enlace válido por 15 minutos).'
                    )
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        # Verifica la contraseña; si falla, suma intento y bloquea al 3° fallo
        if not usuario.check_password(password):
            usuario.intentos_fallidos += 1
            if usuario.intentos_fallidos >= 3:
                usuario.cuenta_bloqueada = True
                usuario.save(update_fields=['intentos_fallidos', 'cuenta_bloqueada'])
                _enviar_correo_recuperacion(request, usuario)
                return Response(
                    {
                        'detail': (
                            'Cuenta bloqueada por superar 3 intentos fallidos. '
                            'Enviamos un enlace de recuperación válido por 15 minutos a tu correo.'
                        )
                    },
                    status=status.HTTP_403_FORBIDDEN,
                )

            usuario.save(update_fields=['intentos_fallidos'])
            restantes = 3 - usuario.intentos_fallidos
            return Response(
                {'detail': f'RUT o contraseña incorrectos. Te quedan {restantes} intento(s).'},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        # Login exitoso: reinicia el contador de intentos fallidos y emite tokens JWT
        if usuario.intentos_fallidos != 0:
            usuario.intentos_fallidos = 0
            usuario.save(update_fields=['intentos_fallidos'])

        refresh = RefreshToken.for_user(usuario)
        return Response(
            {
                'refresh': str(refresh),
                'access': str(refresh.access_token),
            },
            status=status.HTTP_200_OK,
        )

# Endpoint público para que un ciudadano cree su cuenta
class RegistroPacienteView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = RegistroPacienteSerializer(data=request.data)
        if serializer.is_valid():
            usuario = serializer.save()

            # Envía correo de confirmación si el usuario registró correo_contacto
            if usuario.correo_contacto:
                try:
                    nombre_seguro = escape(usuario.paciente.nombre_completo)
                    rut_seguro = escape(usuario.rut)
                    origen = request.headers.get('Origin') or 'http://localhost:5173'
                    send_mail(
                        subject='Bienvenido/a al Portal OIRS — Salud Municipal Padre Las Casas',
                        message=(
                            f'Hola {usuario.paciente.nombre_completo},\n\n'
                            f'Tu cuenta ciudadana asociada al RUT {usuario.rut} fue creada exitosamente.\n'
                            f'Ya puedes ingresar en: {origen}/portal/\n\n'
                            'Departamento de Salud Municipal — Padre Las Casas'
                        ),
                        html_message=f"""
                        <div style="font-family: 'Open Sans', Arial, sans-serif; background:#f4f6f9; padding:30px;">
                          <div style="max-width:560px; margin:0 auto; background:#ffffff; border-radius:10px; overflow:hidden; border:1px solid #e2e8f0;">
                            <div style="background:#0055a5; color:#ffffff; padding:20px 24px; border-bottom:4px solid #0693e3;">
                              <h2 style="margin:0; font-size:18px;">OIRS Digital — Salud Municipal Padre Las Casas</h2>
                            </div>
                            <div style="padding:24px; color:#1e293b; line-height:1.6;">
                              <p style="margin-top:0;">Hola <strong>{nombre_seguro}</strong>,</p>
                              <p>Tu cuenta ciudadana asociada al RUT <strong>{rut_seguro}</strong> fue creada exitosamente.</p>
                              <p>Ya puedes ingresar al portal para enviar reclamos, sugerencias, consultas o felicitaciones y revisar su trazabilidad.</p>
                              <div style="text-align:center; margin:26px 0;">
                                <a href="{origen}/portal/#/login" style="background:#0693e3; color:#ffffff; text-decoration:none; padding:12px 24px; border-radius:6px; font-weight:bold; display:inline-block;">
                                  Ingresar al Portal OIRS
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
                        recipient_list=[usuario.correo_contacto],
                        fail_silently=False,
                    )
                except Exception:
                    logger.exception('No se pudo enviar el correo de bienvenida al usuario %s', usuario.rut)

            return Response(
                {
                    'mensaje': 'Paciente registrado correctamente.',
                    'rut': usuario.rut,
                },
                status=status.HTTP_201_CREATED,
            )
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


# Devuelve y permite actualizar el perfil del usuario autenticado (GET y PATCH /api/auth/me/)
class PerfilUsuarioView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        datos = {
            'id_usuario': user.id_usuario,
            'rut': user.rut,
            'correo_contacto': user.correo_contacto or '',
            'tipo': 'admin' if user.is_superuser else 'desconocido',
            'nombre_completo': user.rut,
        }

        if hasattr(user, 'funcionario'):
            est = user.funcionario.establecimiento
            datos['tipo'] = 'funcionario'
            datos['nombre_completo'] = user.funcionario.nombre_completo
            datos['rol_acceso'] = user.funcionario.rol_acceso
            # Si es Dirección sin recinto fijo, muestra Red Municipal de Salud
            datos['establecimiento'] = {
                'id': user.funcionario.establecimiento_id,
                'nombre': est.nombre_cesfam if est else 'Red Municipal de Salud',
            }            
        elif hasattr(user, 'paciente'):
            datos['tipo'] = 'paciente'
            datos['nombre_completo'] = user.paciente.nombre_completo

        return Response(datos, status=status.HTTP_200_OK)

    # Permite que cualquier usuario autenticado actualice su propio correo_contacto
    def patch(self, request):
        nuevo_correo = (request.data.get('correo_contacto') or '').strip()

        if nuevo_correo:
            try:
                validate_email(nuevo_correo)
            except DjangoValidationError:
                return Response(
                    {'correo_contacto': ['Ingresa un correo electrónico válido.']},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        request.user.correo_contacto = nuevo_correo or None
        request.user.save(update_fields=['correo_contacto'])
        return Response(
            {
                'mensaje': 'Correo actualizado correctamente.',
                'correo_contacto': request.user.correo_contacto or '',
            },
            status=status.HTTP_200_OK,
        )

# Endpoint para solicitar enlace de recuperación de contraseña por correo
class SolicitarRecuperacionView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = SolicitarRecuperacionSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        rut_raw = serializer.validated_data['rut']
        limpio = rut_raw.replace('.', '').replace('-', '').strip().upper()
        rut_normalizado = f"{limpio[:-1]}-{limpio[-1]}" if len(limpio) >= 2 else rut_raw

        usuario = UsuarioBase.objects.filter(rut=rut_normalizado).first()

        # Solo envía correo si el usuario existe
        if usuario and usuario.correo_contacto:
            uid = urlsafe_base64_encode(force_bytes(usuario.pk))
            token = default_token_generator.make_token(usuario)
            origen = request.headers.get('Origin') or 'http://localhost:5173'
            enlace = f"{origen}/portal/?uid={uid}&token={token}"

            send_mail(
                subject='Recuperación de contraseña — Sistema OIRS Padre Las Casas',
                message=(
                    f'Hola,\n\nUsa este enlace (válido por 15 minutos y de un solo uso) '
                    f'para restablecer tu contraseña:\n{enlace}\n'
                ),
                html_message=f"""
                <div style="font-family: 'Open Sans', Arial, sans-serif; background:#f4f6f9; padding:30px;">
                  <div style="max-width:560px; margin:0 auto; background:#ffffff; border-radius:10px; overflow:hidden; border:1px solid #e2e8f0;">
                    <div style="background:#0055a5; color:#ffffff; padding:20px 24px; border-bottom:4px solid #0693e3;">
                      <h2 style="margin:0; font-size:18px;">Recuperación de Contraseña — OIRS Digital</h2>
                    </div>
                    <div style="padding:24px; color:#1e293b; line-height:1.6;">
                      <p style="margin-top:0;">Hola,</p>
                      <p>Recibimos una solicitud para restablecer la contraseña de tu cuenta en el Portal OIRS.</p>
                      <p>Este enlace es válido por <strong>15 minutos</strong> y puede utilizarse <strong>una sola vez</strong>:</p>
                      <div style="text-align:center; margin:26px 0;">
                        <a href="{enlace}" style="background:#0693e3; color:#ffffff; text-decoration:none; padding:12px 24px; border-radius:6px; font-weight:bold; display:inline-block;">
                          Restablecer mi Contraseña
                        </a>
                      </div>
                      <p style="font-size:12px; color:#64748b; margin-bottom:0;">
                        Si no solicitaste este cambio, puedes ignorar este mensaje.
                      </p>
                    </div>
                  </div>
                </div>
                """,
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[usuario.correo_contacto],
                fail_silently=False,
            )

        # Respuesta genérica para no revelar qué RUTs están registrados
        return Response(
            {'mensaje': 'Si el RUT tiene un correo registrado, recibirás un enlace válido por 15 minutos.'},
            status=status.HTTP_200_OK,
        )


# Endpoint para confirmar el cambio de contraseña usando uid y token
class ConfirmarRecuperacionView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = ConfirmarRecuperacionSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        uid = serializer.validated_data['uid']
        token = serializer.validated_data['token']
        nueva_clave = serializer.validated_data['new_password']

        try:
            user_id = force_str(urlsafe_base64_decode(uid))
            usuario = UsuarioBase.objects.get(pk=user_id)
        except (TypeError, ValueError, OverflowError, UsuarioBase.DoesNotExist):
            return Response(
                {'detail': 'El enlace de recuperación es inválido.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Valida que el token no haya expirado ni sido usado antes
        if not default_token_generator.check_token(usuario, token):
            return Response(

                {'detail': 'El enlace de recuperación es inválido o ha expirado.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Actualiza la contraseña (esto invalida automáticamente el token usado)
        usuario.set_password(nueva_clave)
        usuario.intentos_fallidos = 0
        usuario.cuenta_bloqueada = False
        usuario.save()

        return Response(
            {'mensaje': 'Contraseña actualizada correctamente.'},
            status=status.HTTP_200_OK,
        )

# Permite al usuario logueado cambiar su propia contraseña verificando la actual
class CambiarPasswordView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        actual = request.data.get('current_password', '')
        nueva = request.data.get('new_password', '')

        # Verifica que la contraseña actual sea correcta
        if not request.user.check_password(actual):
            return Response(
                {'detail': 'La contraseña actual es incorrecta.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Valida las mismas reglas de contraseña robusta
        if len(nueva) < 8 or not re.search(r'[A-Z]', nueva) or not re.search(r'[a-z]', nueva) or not re.search(r'[0-9]', nueva) or not re.search(r'[^A-Za-z0-9]', nueva):
            return Response(
                {'detail': 'La nueva contraseña debe tener mín. 8 caracteres, mayúscula, minúscula, número y símbolo.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        request.user.set_password(nueva)
        request.user.save()
        return Response({'mensaje': 'Contraseña actualizada correctamente.'}, status=status.HTTP_200_OK)