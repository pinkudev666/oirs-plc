from datetime import timedelta
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient
from app_auth.models import Establecimiento, UsuarioBase, Paciente, Funcionario
from app_oirs.models import Solicitud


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