import logging
from datetime import datetime, timezone
from pymongo.errors import DuplicateKeyError, PyMongoError
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from app_oirs.models import Solicitud
from .mongo import obtener_coleccion_encuestas
from .serializers import EncuestaSatisfaccionSerializer

logger = logging.getLogger(__name__)


# Endpoint para enviar una encuesta anónima de satisfacción (POST /api/encuestas/)
class EncuestaSatisfaccionView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        # Solo ciudadanos (Paciente) pueden responder encuestas (sección 7.3)
        if not hasattr(request.user, 'paciente'):
            return Response(
                {'detail': 'Solo los pacientes pueden responder encuestas.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = EncuestaSatisfaccionSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        datos = serializer.validated_data
        id_solicitud = datos['id_solicitud']

        # 1. Consulta en PostgreSQL que la solicitud exista y sea de este paciente
        solicitud = Solicitud.objects.filter(
            id_solicitud=id_solicitud,
            paciente=request.user.paciente,
        ).first()

        if not solicitud:
            return Response(
                {'detail': 'Solicitud no encontrada para este paciente.'},
                status=status.HTTP_404_NOT_FOUND,
            )

        # Las felicitaciones no requieren respuesta ni encuesta de satisfacción
        if solicitud.tipo_solicitud == 'Felicitación':
            return Response(
                {'detail': 'Las felicitaciones no requieren encuesta de satisfacción.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # 2. Regla de negocio (sección 6.5 / TC-05): solo tickets en estado 'Resuelto'
        if solicitud.estado != 'Resuelto':
            return Response(
                {'detail': 'Solo puedes evaluar solicitudes que ya estén en estado Resuelto.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # 3. Documento anónimo para MongoDB (NO incluye RUT ni id_paciente)
        documento = {
            'id_solicitud': solicitud.id_solicitud,
            'id_establecimiento': solicitud.establecimiento_id,
            'puntuacion': datos['puntuacion'],
            'comentario_libre': datos['comentario_libre'],
            'fecha_evaluacion': datetime.now(timezone.utc),
        }

        try:
            coleccion = obtener_coleccion_encuestas()
            resultado = coleccion.insert_one(documento)
            return Response(
                {
                    'mensaje': 'Encuesta registrada de forma anónima.',
                    'id_encuesta': str(resultado.inserted_id),
                },
                status=status.HTTP_201_CREATED,
            )
        except DuplicateKeyError:
            # Impide evaluar dos veces la misma solicitud
            return Response(
                {'detail': 'Esta solicitud ya cuenta con una evaluación.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except PyMongoError as e:
            # Guarda el detalle en log interno sin exponer errores al usuario (CWE-209)
            logger.error('Error al guardar encuesta en MongoDB: %s', str(e))
            return Response(
                {'detail': 'No fue posible registrar la encuesta en este momento.'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )