from datetime import timedelta
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient
from app_auth.models import Establecimiento, UsuarioBase, Paciente, Funcionario
from app_oirs.models import Solicitud
from unittest.mock import MagicMock, patch
from django.core import mail


# Pruebas unitarias de lógica legal (15 días hábiles), semáforo, RLS y RBAC
class OirsTests(TestCase):
    def setUp(self):
        self.client = APIClient()

        # Crea 2 CESFAM de prueba
        self.cesfam1 = Establecimiento.objects.create(nombre_cesfam='CESFAM Padre Las Casas')
        self.cesfam2 = Establecimiento.objects.create(nombre_cesfam='CESFAM Conunhueno')

        # Crea un Paciente
        u_pac = UsuarioBase.objects.create_user(rut='19123456-1', password='Salud2026!')
        self.paciente = Paciente.objects.create(usuario=u_pac, nombre_completo='María González')

        # Crea un Encargado OIRS asignado solo al CESFAM 1
        u_func = UsuarioBase.objects.create_user(rut='15111222-6', password='Salud2026!')
        self.encargado = Funcionario.objects.create(
            usuario=u_func,
            nombre_completo='Carolina Fuentes',
            establecimiento=self.cesfam1,
            rol_acceso='Encargado OIRS',
        )

        # Crea un usuario de Dirección (solo lectura comunal)
        u_dir = UsuarioBase.objects.create_user(rut='14222333-K', password='Salud2026!')
        self.direccion = Funcionario.objects.create(
            usuario=u_dir,
            nombre_completo='Director Comunal',
            establecimiento=self.cesfam1,
            rol_acceso='Dirección',
        )

        # Crea 1 solicitud en CESFAM 1 y 1 solicitud en CESFAM 2
        self.sol1 = Solicitud.objects.create(
            paciente=self.paciente,
            establecimiento=self.cesfam1,
            tipo_solicitud='Reclamo',
            motivo='Demora en farmacia',
        )
        self.sol2 = Solicitud.objects.create(
            paciente=self.paciente,
            establecimiento=self.cesfam2,
            tipo_solicitud='Consulta',
            motivo='Horario de atención',
        )

    # 1. Verifica que calcular_dias_habiles salte sábados y domingos (7 días corridos = 5 hábiles)
    def test_calcular_dias_habiles_salta_fines_de_semana(self):
        self.sol1.fecha_ingreso = timezone.now() - timedelta(days=7)
        self.assertEqual(self.sol1.calcular_dias_habiles(), 5)

    # 2. Verifica los estados del semáforo de 15 días hábiles (Ley N° 20.584)
    def test_semaforo_plazos_legales(self):
        self.assertEqual(self.sol1.estado_plazo(), 'En plazo')

        # 18 días corridos equivalen a 12-14 días hábiles -> Por vencer (amarillo)
        self.sol1.fecha_ingreso = timezone.now() - timedelta(days=18)
        self.assertEqual(self.sol1.estado_plazo(), 'Por vencer')

        # 28 días corridos equivalen a 20 días hábiles -> Vencido (rojo)
        self.sol1.fecha_ingreso = timezone.now() - timedelta(days=28)
        self.assertEqual(self.sol1.estado_plazo(), 'Vencido')

        # Una solicitud resuelta siempre queda Cerrado
        self.sol1.estado = 'Resuelto'
        self.assertEqual(self.sol1.estado_plazo(), 'Cerrado')

    # 3. TC-02: Encargado OIRS solo ve solicitudes de su propio CESFAM (RLS)
    def test_rls_encargado_solo_ve_su_cesfam(self):
        self.client.force_authenticate(user=self.encargado.usuario)
        res = self.client.get('/api/solicitudes/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data), 1)
        self.assertEqual(res.data[0]['id_solicitud'], self.sol1.id_solicitud)

    # 4. Un Paciente NO puede modificar/resolver solicitudes (403 Forbidden)
    def test_paciente_no_puede_actualizar_solicitud(self):
        self.client.force_authenticate(user=self.paciente.usuario)
        res = self.client.patch(f'/api/solicitudes/{self.sol1.id_solicitud}/', {
            'estado': 'Resuelto',
        })
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    # 5. Dirección ve todos los CESFAM pero tiene acceso de solo lectura (403 al editar)
    def test_direccion_solo_lectura(self):
        self.client.force_authenticate(user=self.direccion.usuario)
        res_get = self.client.get('/api/solicitudes/')
        self.assertEqual(res_get.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res_get.data), 2)

        res_patch = self.client.patch(f'/api/solicitudes/{self.sol1.id_solicitud}/', {
            'estado': 'Resuelto',
        })
        self.assertEqual(res_patch.status_code, status.HTTP_403_FORBIDDEN)

    # 6. Dirección sin establecimiento asignado (None) consulta toda la red y /me/ sin errores
    def test_direccion_sin_establecimiento_asignado(self):
        u_dir2 = UsuarioBase.objects.create_user(rut='16222334-8', password='Salud2026!')
        Funcionario.objects.create(
            usuario=u_dir2,
            nombre_completo='Directora Sin Recinto',
            establecimiento=None,
            rol_acceso='Dirección',
        )
        self.client.force_authenticate(user=u_dir2)
        res_me = self.client.get('/api/auth/me/')
        self.assertEqual(res_me.status_code, status.HTTP_200_OK)
        self.assertEqual(res_me.data['establecimiento']['nombre'], 'Red Municipal de Salud')

        res_sol = self.client.get('/api/solicitudes/')
        self.assertEqual(res_sol.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res_sol.data), 2)

    # 7. Ingreso ciudadano sin registro exige nombre, RUT válido y datos según medio_respuesta
    def test_solicitud_publica_sin_registro_y_validaciones(self):
        # RUT inválido -> 400
        res_mal_rut = self.client.post('/api/solicitudes-publicas/', {
            'nombre_ciudadano': 'Pedro Pérez',
            'rut_ciudadano': '11111111-0',
            'establecimiento': self.cesfam1.id_establecimiento,
            'tipo_solicitud': 'Reclamo',
            'medio_respuesta': 'Retiro en Oficina',
            'motivo': 'Demora en atención',
        })
        self.assertEqual(res_mal_rut.status_code, status.HTTP_400_BAD_REQUEST)

        # Carta Certificada sin dirección postal -> 400
        res_sin_dir = self.client.post('/api/solicitudes-publicas/', {
            'nombre_ciudadano': 'Pedro Pérez',
            'rut_ciudadano': '19123456-1',
            'establecimiento': self.cesfam1.id_establecimiento,
            'tipo_solicitud': 'Reclamo',
            'medio_respuesta': 'Carta Certificada',
            'motivo': 'Demora en atención',
        })
        self.assertEqual(res_sin_dir.status_code, status.HTTP_400_BAD_REQUEST)

        # Retiro en Oficina válido sin correo -> 201 y devuelve N° de Folio
        res_ok = self.client.post('/api/solicitudes-publicas/', {
            'nombre_ciudadano': 'Pedro Pérez',
            'rut_ciudadano': '19123456-1',
            'establecimiento': self.cesfam1.id_establecimiento,
            'tipo_solicitud': 'Consulta',
            'medio_respuesta': 'Retiro en Oficina',
            'motivo': 'Consulta de horario dental',
        })
        self.assertEqual(res_ok.status_code, status.HTTP_201_CREATED)
        self.assertIn('id_solicitud', res_ok.data)

    # 8. Al resolver Carta Certificada exige confirmación y N° de seguimiento, y no envía Email
    def test_trazabilidad_obligatoria_al_resolver_carta_certificada(self):
        sol_carta = Solicitud.objects.create(
            paciente=self.paciente,
            establecimiento=self.cesfam1,
            tipo_solicitud='Reclamo',
            medio_respuesta='Carta Certificada',
            direccion_postal='Maquehue 1441, Padre Las Casas',
            motivo='Reclamo con respuesta postal',
        )
        self.client.force_authenticate(user=self.encargado.usuario)

        # Sin constancia ni seguimiento -> 400
        res_fail = self.client.patch(f'/api/solicitudes/{sol_carta.id_solicitud}/', {
            'estado': 'Resuelto',
            'respuesta_formal': 'Respuesta emitida.',
        })
        self.assertEqual(res_fail.status_code, status.HTTP_400_BAD_REQUEST)

        # Con confirmación y N° seguimiento Correos de Chile -> 200 y sin correo enviado
        res_ok = self.client.patch(f'/api/solicitudes/{sol_carta.id_solicitud}/', {
            'estado': 'Resuelto',
            'respuesta_formal': 'Respuesta emitida.',
            'entrega_confirmada': True,
            'observacion_entrega': 'Correos Chile N° 1180945221',
        })
        self.assertEqual(res_ok.status_code, status.HTTP_200_OK)
        sol_carta.refresh_from_db()
        self.assertIsNotNone(sol_carta.fecha_resolucion)
        self.assertEqual(len(mail.outbox), 0)

    # 9. Reportes híbridos permiten filtrar por establecimiento y rango de fechas
    @patch('app_oirs.views.obtener_coleccion_encuestas')
    def test_reportes_filtros_recinto_y_fecha(self, mock_coleccion):
        coleccion_falsa = MagicMock()
        coleccion_falsa.find.return_value = []
        mock_coleccion.return_value = coleccion_falsa

        self.client.force_authenticate(user=self.direccion.usuario)

        # Filtro por establecimiento específico -> devuelve solo 1 recinto
        res_est = self.client.get(
            f'/api/reportes/?establecimiento={self.cesfam1.id_establecimiento}'
        )
        self.assertEqual(res_est.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res_est.data['reporte_cesfam']), 1)
        self.assertEqual(
            res_est.data['reporte_cesfam'][0]['id_establecimiento'],
            self.cesfam1.id_establecimiento,
        )

        # Filtro por fecha futura -> 0 solicitudes
        res_fecha = self.client.get('/api/reportes/?fecha_desde=2099-01-01')
        self.assertEqual(res_fecha.status_code, status.HTTP_200_OK)
        self.assertEqual(res_fecha.data['reporte_cesfam'][0]['total_solicitudes'], 0)