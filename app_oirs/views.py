from app_auth.models import Establecimiento
from app_encuestas.mongo import obtener_coleccion_encuestas
import logging
from django.db import DatabaseError
from django.conf import settings
from django.core.mail import send_mail
from django.utils.dateparse import parse_date
from django.utils.html import escape
from django.utils import timezone
from .models import Solicitud
from pymongo.errors import PyMongoError
from rest_framework import viewsets, permissions, status
from rest_framework.exceptions import PermissionDenied, APIException
from rest_framework.response import Response
from rest_framework.views import APIView
from .serializers import SolicitudSerializer, SolicitudPublicaSerializer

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
            solicitud = serializer.save(funcionario=user.funcionario)
        except DatabaseError as e:
            # Guarda el error real solo en el log del servidor (CWE-209)
            logger.error("Error de BD al actualizar solicitud: %s", str(e))
            # Devuelve un mensaje genérico y limpio en JSON (HTTP 500)
            raise APIException('No fue posible actualizar la solicitud en este momento.')

        # Registra fecha de resolución y confirma entrega automática si es por Email
        if solicitud.estado == 'Resuelto':
            campos_actualizar = []
            if not solicitud.fecha_resolucion:
                solicitud.fecha_resolucion = timezone.now()
                campos_actualizar.append('fecha_resolucion')
            if solicitud.medio_respuesta == 'Email':
                solicitud.entrega_confirmada = True
                if not solicitud.observacion_entrega:
                    solicitud.observacion_entrega = 'Notificación enviada automáticamente por Email'
                campos_actualizar.extend(['entrega_confirmada', 'observacion_entrega'])
            if campos_actualizar:
                solicitud.save(update_fields=campos_actualizar)

        # Notifica por correo al ciudadano (con cuenta o sin registro) si dejó correo, excepto felicitaciones
        if solicitud.paciente:
            correo_paciente = getattr(solicitud.paciente.usuario, 'correo_contacto', None)
            nombre_destinatario = solicitud.paciente.nombre_completo
        else:
            correo_paciente = solicitud.correo_ciudadano
            nombre_destinatario = solicitud.nombre_ciudadano or 'Ciudadano/a'

        if solicitud.medio_respuesta == 'Email' and correo_paciente and solicitud.tipo_solicitud != 'Felicitación':
            origen = self.request.headers.get('Origin') or 'http://oirs-plc.local'
            enlace_portal = f"{origen}/portal/"
            nombre_seguro = escape(nombre_destinatario)
            cesfam_seguro = escape(solicitud.establecimiento.nombre_cesfam)
            estado_seguro = escape(solicitud.estado)
            respuesta_segura = escape(solicitud.respuesta_formal or '')

            bloque_respuesta_html = (
                f'<div style="background:#f8fafc; border-left:4px solid #0693e3; padding:12px 16px; margin:16px 0;">'
                f'<strong>Respuesta / Observación oficial:</strong><br>{respuesta_segura}</div>'
                if respuesta_segura
                else ''
            )
            aviso_encuesta_html = (
                '<p>Como tu solicitud fue marcada como <strong>Resuelta</strong>, ya puedes ingresar al portal para responder nuestra encuesta anónima de satisfacción (1 a 7).</p>'
                if (solicitud.estado == 'Resuelto' and solicitud.paciente)
                else ''
            )

            try:
                send_mail(
                    subject=f'Actualización Folio #{solicitud.id_solicitud} ({solicitud.estado}) — OIRS Padre Las Casas',
                    message=(
                        f'Hola {nombre_destinatario},\n\n'
                        f'Tu solicitud OIRS #{solicitud.id_solicitud} ({cesfam_seguro}) cambió al estado: {solicitud.estado}.\n'
                        f'{f"Respuesta oficial: {solicitud.respuesta_formal}\n" if solicitud.respuesta_formal else ""}'
                        f'Revisa el detalle en: {enlace_portal}\n'
                    ),
                    html_message=f"""
                    <div style="font-family: 'Open Sans', Arial, sans-serif; background:#f4f6f9; padding:30px;">
                      <div style="max-width:560px; margin:0 auto; background:#ffffff; border-radius:10px; overflow:hidden; border:1px solid #e2e8f0;">
                        <div style="background:#0055a5; color:#ffffff; padding:20px 24px; border-bottom:4px solid #0693e3;">
                          <h2 style="margin:0; font-size:18px;">Actualización de Solicitud OIRS #{solicitud.id_solicitud}</h2>
                        </div>
                        <div style="padding:24px; color:#1e293b; line-height:1.6;">
                          <p style="margin-top:0;">Hola <strong>{nombre_seguro}</strong>,</p>
                          <p>Tu requerimiento ingresado en <strong>{cesfam_seguro}</strong> ha sido actualizado al estado: <strong>{estado_seguro}</strong>.</p>
                          {bloque_respuesta_html}
                          {aviso_encuesta_html}
                          <div style="text-align:center; margin:24px 0;">
                            <a href="{enlace_portal}" style="background:#0693e3; color:#ffffff; text-decoration:none; padding:12px 24px; border-radius:6px; font-weight:bold; display:inline-block;">
                              Ver en el Portal OIRS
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
                    recipient_list=[correo_paciente],
                    fail_silently=False,
                )
            except Exception:
                logger.exception('No se pudo enviar notificación de actualización para folio #%s', solicitud.id_solicitud)

    # Impide eliminar solicitudes OIRS para garantizar la trazabilidad legal (Ley N° 20.584)
    def perform_destroy(self, instance):
        raise PermissionDenied('Las solicitudes OIRS no pueden eliminarse por trazabilidad legal.')


# Endpoint híbrido para el Dashboard de Reportes con filtros por fecha y recinto (TC-04)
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

        # Filtros opcionales por recinto y rango de fechas (YYYY-MM-DD)
        est_param = request.query_params.get('establecimiento')
        if est_param and est_param.isdigit():
            establecimientos = establecimientos.filter(id_establecimiento=int(est_param))

        fecha_desde = parse_date(request.query_params.get('fecha_desde') or '')
        fecha_hasta = parse_date(request.query_params.get('fecha_hasta') or '')

        try:
            coleccion_encuestas = obtener_coleccion_encuestas()
            resumen_por_cesfam = []

            for cesfam in establecimientos:
                # 1. Consulta relacional en PostgreSQL para este CESFAM
                solicitudes = Solicitud.objects.filter(establecimiento=cesfam)
                if fecha_desde:
                    solicitudes = solicitudes.filter(fecha_ingreso__date__gte=fecha_desde)
                if fecha_hasta:
                    solicitudes = solicitudes.filter(fecha_ingreso__date__lte=fecha_hasta)

                ids_solicitudes = list(solicitudes.values_list('id_solicitud', flat=True))

                # Conteo del semáforo de plazos legales (Ley N° 20.584)
                en_plazo = 0
                por_vencer = 0
                vencidas = 0
                resueltas = 0

                for sol in solicitudes:
                    if sol.estado == 'Resuelto':
                        resueltas += 1
                    # Excluye felicitaciones del semáforo de plazos (15 días hábiles)
                    if sol.tipo_solicitud == 'Felicitación':
                        continue
                    plazo = sol.estado_plazo()
                    if plazo == 'En plazo':
                        en_plazo += 1
                    elif plazo == 'Por vencer':
                        por_vencer += 1
                    elif plazo == 'Vencido':
                        vencidas += 1

                # 2. Consulta documental en MongoDB cruzando por id_solicitud ya filtrado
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


# Endpoint público para que un ciudadano ingrese una solicitud OIRS sin registrarse
class SolicitudPublicaCreateView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = SolicitudPublicaSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        solicitud = serializer.save(paciente=None)

        # Si el ciudadano dejó correo opcional, envía comprobante con su N° de Folio
        if solicitud.medio_respuesta == 'Email' and solicitud.correo_ciudadano:
            nombre_seguro = escape(solicitud.nombre_ciudadano)
            cesfam_seguro = escape(solicitud.establecimiento.nombre_cesfam)
            tipo_seguro = escape(solicitud.tipo_solicitud)
            try:
                send_mail(
                    subject=f'Comprobante Folio #{solicitud.id_solicitud} — OIRS Padre Las Casas',
                    message=(
                        f'Hola {solicitud.nombre_ciudadano},\n\n'
                        f'Tu solicitud OIRS ({solicitud.tipo_solicitud}) para {solicitud.establecimiento.nombre_cesfam} '
                        f'fue ingresada correctamente con el Folio #{solicitud.id_solicitud}.\n\n'
                        'Departamento de Salud Municipal — Padre Las Casas'
                    ),
                    html_message=f"""
                    <div style="font-family: 'Open Sans', Arial, sans-serif; background:#f4f6f9; padding:30px;">
                      <div style="max-width:560px; margin:0 auto; background:#ffffff; border-radius:10px; overflow:hidden; border:1px solid #e2e8f0;">
                        <div style="background:#0055a5; color:#ffffff; padding:20px 24px; border-bottom:4px solid #0693e3;">
                          <h2 style="margin:0; font-size:18px;">Comprobante de Ingreso OIRS — Folio #{solicitud.id_solicitud}</h2>
                        </div>
                        <div style="padding:24px; color:#1e293b; line-height:1.6;">
                          <p style="margin-top:0;">Hola <strong>{nombre_seguro}</strong>,</p>
                          <p>Tu solicitud de tipo <strong>{tipo_seguro}</strong> dirigida a <strong>{cesfam_seguro}</strong> quedó registrada con el <strong>Folio #{solicitud.id_solicitud}</strong>.</p>
                          <p>Si corresponde respuesta formal (Ley N° 20.584), recibirás las actualizaciones en este correo.</p>
                          <p style="font-size:12px; color:#64748b; margin-bottom:0;">
                            Departamento de Salud Municipal — Maquehue 1441, Padre Las Casas
                          </p>
                        </div>
                      </div>
                    </div>
                    """,
                    from_email=settings.DEFAULT_FROM_EMAIL,
                    recipient_list=[solicitud.correo_ciudadano],
                    fail_silently=False,
                )
            except Exception:
                logger.exception('No se pudo enviar comprobante público para folio #%s', solicitud.id_solicitud)

        return Response(
            {
                'id_solicitud': solicitud.id_solicitud,
                'mensaje': f'Solicitud ingresada correctamente con el Folio #{solicitud.id_solicitud}.',
            },
            status=status.HTTP_201_CREATED,
        )