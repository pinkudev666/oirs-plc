import re
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email
from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.core.mail import send_mail
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_encode, urlsafe_base64_decode
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from .models import UsuarioBase
from .serializers import (
    RegistroPacienteSerializer,
    SolicitarRecuperacionSerializer,
    ConfirmarRecuperacionSerializer,
)

# Endpoint público para que un ciudadano cree su cuenta
class RegistroPacienteView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = RegistroPacienteSerializer(data=request.data)
        if serializer.is_valid():
            usuario = serializer.save()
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
            datos['tipo'] = 'funcionario'
            datos['nombre_completo'] = user.funcionario.nombre_completo
            datos['rol_acceso'] = user.funcionario.rol_acceso
            datos['establecimiento'] = {
                'id': user.funcionario.establecimiento_id,
                'nombre': user.funcionario.establecimiento.nombre_cesfam,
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

        # Solo envía correo si el usuario existe y tiene correo_contacto registrado
        if usuario and usuario.correo_contacto:
            uid = urlsafe_base64_encode(force_bytes(usuario.pk))
            token = default_token_generator.make_token(usuario)
            enlace = f"http://localhost:5173/?uid={uid}&token={token}"

            send_mail(
                subject='Recuperación de contraseña — Sistema OIRS Padre Las Casas',
                message=(
                    f'Hola,\n\nUsa este enlace (válido por 15 minutos y de un solo uso) '
                    f'para restablecer tu contraseña:\n{enlace}\n'
                ),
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