from django.core import mail
from django.contrib.auth.tokens import default_token_generator
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework import status
from app_auth.models import UsuarioBase, Paciente
from app_auth.utils import validar_rut


# Pruebas unitarias de identidad, hashing y registro ciudadano
class AuthTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    # 1. Valida RUTs reales (incluyendo terminados en K y con puntos)
    def test_rut_valido_modulo_11(self):
        self.assertTrue(validar_rut('19123456-1'))
        self.assertTrue(validar_rut('18.456.789-K'))

    # 2. Rechaza RUTs con dígito verificador incorrecto o formato inválido
    def test_rut_invalido_modulo_11(self):
        self.assertFalse(validar_rut('19123456-9'))
        self.assertFalse(validar_rut('12345678-0'))
        self.assertFalse(validar_rut(''))

    # 3. Verifica que la clave se guarde encriptada y check_password funcione
    def test_hashing_password_seguro(self):
        usuario = UsuarioBase.objects.create_user(rut='20123456-5', password='Salud2026!')
        self.assertNotEqual(usuario.password, 'Salud2026!')
        self.assertTrue(usuario.check_password('Salud2026!'))
        self.assertFalse(usuario.check_password('OtraClave1!'))

    # 4. Rechaza registro con contraseña débil (sin mayúscula/símbolo)
    def test_registro_rechaza_password_debil(self):
        res = self.client.post('/api/auth/register/', {
            'rut': '20123456-5',
            'nombre_completo': 'Camila Rojas',
            'password': 'password123',  # Sin mayúscula ni carácter especial
        })
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    # 5. Permite registro válido y normaliza el RUT sin puntos
    def test_registro_paciente_exitoso(self):
        res = self.client.post('/api/auth/register/', {
            'rut': '20.123.456-5',
            'nombre_completo': 'Camila Rojas',
            'correo_contacto': 'camila@test.cl',
            'password': 'Salud2026!',
        })
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(Paciente.objects.filter(usuario__rut='20123456-5').exists())

# 6. Verifica que solicitar recuperación envíe el correo al correo_contacto
    def test_solicitar_recuperacion_envia_correo(self):
        UsuarioBase.objects.create_user(
            rut='20123456-5',
            password='Salud2026!',
            correo_contacto='camila@test.cl',
        )
        res = self.client.post('/api/auth/password-reset/', {'rut': '20123456-5'})
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ['camila@test.cl'])

    # 7. Verifica que el token cambie la contraseña y sea de un solo uso (sección 7.2)
    def test_confirmar_recuperacion_y_un_solo_uso(self):
        usuario = UsuarioBase.objects.create_user(
            rut='20123456-5',
            password='Salud2026!',
            correo_contacto='camila@test.cl',
        )
        uid = urlsafe_base64_encode(force_bytes(usuario.pk))
        token = default_token_generator.make_token(usuario)

        # Primer uso: debe cambiar la contraseña (200 OK)
        res1 = self.client.post('/api/auth/password-reset-confirm/', {
            'uid': uid,
            'token': token,
            'new_password': 'NuevaClave2026!',
        })
        self.assertEqual(res1.status_code, status.HTTP_200_OK)
        usuario.refresh_from_db()
        self.assertTrue(usuario.check_password('NuevaClave2026!'))

        # Segundo uso con el mismo token: debe fallar (400 Bad Request)
        res2 = self.client.post('/api/auth/password-reset-confirm/', {
            'uid': uid,
            'token': token,
            'new_password': 'OtraClave2026!',
        })
        self.assertEqual(res2.status_code, status.HTTP_400_BAD_REQUEST)

    # 8. Rechaza restablecer la contraseña si la nueva clave es débil
    def test_confirmar_recuperacion_rechaza_clave_debil(self):
        usuario = UsuarioBase.objects.create_user(rut='20123456-5', password='Salud2026!')
        uid = urlsafe_base64_encode(force_bytes(usuario.pk))
        token = default_token_generator.make_token(usuario)

        res = self.client.post('/api/auth/password-reset-confirm/', {
            'uid': uid,
            'token': token,
            'new_password': '123',
        })
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
    
    # 9. Rechaza registro ciudadano sin correo_contacto (ahora obligatorio)
    def test_registro_exige_correo_contacto(self):
        res = self.client.post('/api/auth/register/', {
            'rut': '20123456-5',
            'nombre_completo': 'Camila Rojas',
            'password': 'Salud2026!',
        })
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    # 10. Bloquea la cuenta al 3° fallo de login, envía correo y desbloquea al recuperar
    def test_bloqueo_tras_tres_intentos_y_desbloqueo(self):
        usuario = UsuarioBase.objects.create_user(
            rut='20123456-5',
            password='Salud2026!',
            correo_contacto='camila@test.cl',
        )

        # Primeros 2 intentos fallidos -> 401
        for _ in range(2):
            res = self.client.post('/api/auth/login/', {
                'rut': '20123456-5',
                'password': 'Incorrecta1!',
            })
            self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)

        # 3° intento fallido -> 403, bloquea cuenta y envía correo de recuperación
        res3 = self.client.post('/api/auth/login/', {
            'rut': '20123456-5',
            'password': 'Incorrecta1!',
        })
        self.assertEqual(res3.status_code, status.HTTP_403_FORBIDDEN)
        usuario.refresh_from_db()
        self.assertTrue(usuario.cuenta_bloqueada)
        self.assertEqual(len(mail.outbox), 1)

        # Incluso con la clave correcta sigue bloqueada hasta recuperar
        res_bloq = self.client.post('/api/auth/login/', {
            'rut': '20123456-5',
            'password': 'Salud2026!',
        })
        self.assertEqual(res_bloq.status_code, status.HTTP_403_FORBIDDEN)

        # Al restablecer contraseña se desbloquea y permite iniciar sesión
        uid = urlsafe_base64_encode(force_bytes(usuario.pk))
        token = default_token_generator.make_token(usuario)
        res_conf = self.client.post('/api/auth/password-reset-confirm/', {
            'uid': uid,
            'token': token,
            'new_password': 'NuevaClave2026!',
        })
        self.assertEqual(res_conf.status_code, status.HTTP_200_OK)

        res_ok = self.client.post('/api/auth/login/', {
            'rut': '20123456-5',
            'password': 'NuevaClave2026!',
        })
        self.assertEqual(res_ok.status_code, status.HTTP_200_OK)

    # 11. Un login exitoso reinicia el contador de intentos fallidos a 0
    def test_login_exitoso_reinicia_intentos_fallidos(self):
        usuario = UsuarioBase.objects.create_user(
            rut='20123456-5',
            password='Salud2026!',
            correo_contacto='camila@test.cl',
        )
        self.client.post('/api/auth/login/', {'rut': '20123456-5', 'password': 'Mala1!'})
        res = self.client.post('/api/auth/login/', {'rut': '20123456-5', 'password': 'Salud2026!'})
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        usuario.refresh_from_db()
        self.assertEqual(usuario.intentos_fallidos, 0)