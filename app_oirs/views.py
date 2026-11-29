from app_auth.models import Establecimiento
from app_encuestas.mongo import obtener_coleccion_encuestas
import logging
from django.db import DatabaseError
from .models import Solicitud
from pymongo.errors import PyMongoError
from rest_framework import viewsets, permissions, status
from rest_framework.exceptions import PermissionDenied, APIException
from rest_framework.response import Response
from rest_framework.views import APIView
from .serializers import SolicitudSerializer

# Logger interno del servidor para guardar detalles técnicos sin mostrarlos al usuario
logger = logging.getLogger(__name__)


class SolicitudViewSet(viewsets.ModelViewSet):
    serializer_class = SolicitudSerializer
    # Exige que el usuario envíe un Token JWT válido en todas las peticiones
    permission_classes = [permissions.IsAuthenticated]

    # Segregación horizontal (Row-Level Security) según el perfil del usuario
    def get_queryset(self):
        user = self.request.user

        # Superusuario tiene acceso completo
        if user.is_superuser:
            return Solicitud.objects.all()

        # Si es Funcionario: Dirección ve toda la red; CESFAM ve solo su recinto
        if hasattr(user, 'funcionario'):
            if user.funcionario.rol_acceso == 'Dirección':
                return Solicitud.objects.all()
            return Solicitud.objects.filter(
                establecimiento=user.funcionario.establecimiento
            )

        # Si es Paciente (Ciudadano): solo ve sus propias solicitudes
        if hasattr(user, 'paciente'):
            return Solicitud.objects.filter(paciente=user.paciente)

        # Cualquier otro caso no recibe registros
        return Solicitud.objects.none()

    # Se ejecuta automáticamente al crear una solicitud (POST /api/solicitudes/)
    def perform_create(self, serializer):
        user = self.request.user
        # Solo un usuario con perfil Paciente puede ingresar una solicitud ciudadana
        if not hasattr(user, 'paciente'):
            raise PermissionDenied('Solo los pacientes pueden ingresar solicitudes.')
        # Asigna automáticamente al paciente logueado (evita suplantación)
        serializer.save(paciente=user.paciente)

    # Se ejecuta al actualizar o cerrar una solicitud (PATCH / PUT /api/solicitudes/<id>/)
    def perform_update(self, serializer):
        user = self.request.user
        if not hasattr(user, 'funcionario'):
            raise PermissionDenied('Solo los funcionarios autorizados pueden gestionar solicitudes.')
        if user.funcionario.rol_acceso == 'Dirección':
            raise PermissionDenied('El rol Dirección tiene acceso de solo lectura.')

        try:
            # Registra automáticamente al funcionario que gestionó/cerró la solicitud
            serializer.save(funcionario=user.funcionario)
        except DatabaseError as e:
            # Guarda el error real solo en el log del servidor (CWE-209)
            logger.error("Error de BD al actualizar solicitud: %s", str(e))
            # Devuelve un mensaje genérico y limpio en JSON (HTTP 500)
            raise APIException('No fue posible actualizar la solicitud en este momento.')
    
    # Impide eliminar solicitudes OIRS para garantizar la trazabilidad legal (Ley N° 20.584)
    def perform_destroy(self, instance):
        raise PermissionDenied('Las solicitudes OIRS no pueden eliminarse por trazabilidad legal.')

# Endpoint híbrido que cruza PostgreSQL + MongoDB para el Dashboard de Reportes (TC-04)
class ReporteHibridoView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        user = request.user

        # Control de acceso por rol según matriz RBAC (sección 7.3)
        if user.is_superuser:
            establecimientos = Establecimiento.objects.all()
        elif hasattr(user, 'funcionario'):
            rol = user.funcionario.rol_acceso
            if rol == 'Dirección':
                # Dirección ve el consolidado de toda la red comunal
                establecimientos = Establecimiento.objects.all()
            elif rol == 'Encargado OIRS':
                # Encargado OIRS ve únicamente las métricas de su propio CESFAM
                establecimientos = Establecimiento.objects.filter(
                    id_establecimiento=user.funcionario.establecimiento_id
                )
            else:
                # Unidad Técnica no tiene acceso al dashboard de reportes
                return Response(
                    {'detail': 'No tienes permisos para ver reportes.'},
                    status=status.HTTP_403_FORBIDDEN,
                )
        else:
            # Pacientes no tienen acceso a reportes internos
            return Response(
                {'detail': 'Solo funcionarios autorizados pueden ver reportes.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        try:
            coleccion_encuestas = obtener_coleccion_encuestas()
            resumen_por_cesfam = []

            for cesfam in establecimientos:
                # 1. Consulta relacional en PostgreSQL para este CESFAM
                solicitudes = Solicitud.objects.filter(establecimiento=cesfam)
                ids_solicitudes = list(solicitudes.values_list('id_solicitud', flat=True))

                # Conteo del semáforo de plazos legales (Ley N° 20.584)
                en_plazo = 0
                por_vencer = 0
                vencidas = 0
                resueltas = 0

                for sol in solicitudes:
                    if sol.estado == 'Resuelto':
                        resueltas += 1
                    plazo = sol.estado_plazo()
                    if plazo == 'En plazo':
                        en_plazo += 1
                    elif plazo == 'Por vencer':
                        por_vencer += 1
                    elif plazo == 'Vencido':
                        vencidas += 1

                # 2. Consulta documental en MongoDB cruzando por id_solicitud
                encuestas = list(
                    coleccion_encuestas.find({'id_solicitud': {'$in': ids_solicitudes}})
                )
                total_encuestas = len(encuestas)
                if total_encuestas > 0:
                    suma_notas = sum(e['puntuacion'] for e in encuestas)
                    promedio_nota = round(suma_notas / total_encuestas, 2)
                else:
                    promedio_nota = None

                # 3. Fusión de ambas bases de datos en un solo objeto JSON
                resumen_por_cesfam.append({
                    'id_establecimiento': cesfam.id_establecimiento,
                    'nombre_cesfam': cesfam.nombre_cesfam,
                    'total_solicitudes': len(ids_solicitudes),
                    'resueltas': resueltas,
                    'semaforo_plazos': {
                        'en_plazo': en_plazo,
                        'por_vencer': por_vencer,
                        'vencidas': vencidas,
                    },
                    'encuestas_mongodb': {
                        'total_evaluaciones': total_encuestas,
                        'promedio_puntuacion': promedio_nota,
                    },
                })

            return Response({'reporte_cesfam': resumen_por_cesfam}, status=status.HTTP_200_OK)

        except PyMongoError as e:
            logger.error('Error al consultar MongoDB en reportes: %s', str(e))
            return Response(
                {'detail': 'No fue posible generar el reporte en este momento.'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
    
    # Devuelve la lista de CESFAM registrados para llenar el selector del formulario ciudadano
class EstablecimientoListView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        cesfams = Establecimiento.objects.all().values('id_establecimiento', 'nombre_cesfam')
        return Response(list(cesfams), status=status.HTTP_200_OK)