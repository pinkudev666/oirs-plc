from unittest.mock import MagicMock, patch
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient
from app_auth.models import Establecimiento, UsuarioBase, Paciente, Funcionario
from app_oirs.models import Solicitud
from app_encuestas.serializers import EncuestaSatisfaccionSerializer


# Pruebas unitarias y de privacidad para el módulo de encuestas (MongoDB)
class EncuestasTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.cesfam = Establecimiento.objects.create(nombre_cesfam='CESFAM Padre Las Casas')

        u_pac = UsuarioBase.objects.create_user(rut='19123456-1', password='Salud2026!')
        self.paciente = Paciente.objects.create(usuario=u_pac, nombre_completo='María González')

        u_func = UsuarioBase.objects.create_user(rut='15111222-6', password='Salud2026!')
        self.funcionario = Funcionario.objects.create(
            usuario=u_func,
            nombre_completo='Carolina Fuentes',
            establecimiento=self.cesfam,
            rol_acceso='Encargado OIRS',
        )

        # Solicitud aún abierta ('Ingresado') y otra ya cerrada ('Resuelto')
        self.sol_abierta = Solicitud.objects.create(
            paciente=self.paciente,
            establecimiento=self.cesfam,
            tipo_solicitud='Reclamo',
            estado='Ingresado',
            motivo='Espera en box',
        )
        self.sol_resuelta = Solicitud.objects.create(
            paciente=self.paciente,
            establecimiento=self.cesfam,
            tipo_solicitud='Consulta',
            estado='Resuelto',
            motivo='Buena atención',
            respuesta_formal='Muchas gracias por su comentario.',
        )

    # 1. Sección 8.3: Rechaza puntuación fuera del rango 1 a 7 (ej. 10 o 0)
    def test_puntuacion_fuera_de_rango_rechazada(self):
        s_mayor = EncuestaSatisfaccionSerializer(data={'id_solicitud': 1, 'puntuacion': 10})
        s_menor = EncuestaSatisfaccionSerializer(data={'id_solicitud': 1, 'puntuacion': 0})
        self.assertFalse(s_mayor.is_valid())
        self.assertFalse(s_menor.is_valid())

    # 2. Bloquea encuesta si la solicitud aún NO está en estado 'Resuelto'
    def test_bloquea_encuesta_si_solicitud_no_esta_resuelta(self):
        self.client.force_authenticate(user=self.paciente.usuario)
        res = self.client.post('/api/encuestas/', {
            'id_solicitud': self.sol_abierta.id_solicitud,
            'puntuacion': 5,
        })
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    # 3. Un Funcionario NO puede responder encuestas ciudadanas (403 Forbidden)
    def test_funcionario_no_puede_enviar_encuesta(self):
        self.client.force_authenticate(user=self.funcionario.usuario)
        res = self.client.post('/api/encuestas/', {
            'id_solicitud': self.sol_resuelta.id_solicitud,
            'puntuacion': 7,
        })
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    # 4. TC-05: Guarda encuesta en solicitud 'Resuelto' garantizando anonimato (sin RUT)
    @patch('app_encuestas.views.obtener_coleccion_encuestas')
    def test_encuesta_resuelta_se_guarda_anonima(self, mock_coleccion):
        # Simula el objeto colección de MongoDB y su respuesta insert_one
        coleccion_falsa = MagicMock()
        coleccion_falsa.insert_one.return_value.inserted_id = '65b9d3f8e4b0'
        mock_coleccion.return_value = coleccion_falsa

        self.client.force_authenticate(user=self.paciente.usuario)
        res = self.client.post('/api/encuestas/', {
            'id_solicitud': self.sol_resuelta.id_solicitud,
            'puntuacion': 7,
            'comentario_libre': 'Excelente atención.',
        })

        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        # Verifica exactamente qué documento se envió a MongoDB
        doc_insertado = coleccion_falsa.insert_one.call_args[0][0]
        self.assertNotIn('rut', doc_insertado)
        self.assertNotIn('id_paciente', doc_insertado)
        self.assertEqual(doc_insertado['puntuacion'], 7)

    # 5. Bloquea encuesta si la solicitud es de tipo 'Felicitación'
    def test_bloquea_encuesta_en_felicitacion(self):
        sol_felic = Solicitud.objects.create(
            paciente=self.paciente,
            establecimiento=self.cesfam,
            tipo_solicitud='Felicitación',
            estado='Resuelto',
            motivo='Excelente trato en enfermería',
        )
        self.client.force_authenticate(user=self.paciente.usuario)
        res = self.client.post('/api/encuestas/', {
            'id_solicitud': sol_felic.id_solicitud,
            'puntuacion': 7,
        })
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)