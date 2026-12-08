from datetime import timedelta
from django.db import models
from django.utils import timezone
from app_auth.models import Paciente, Establecimiento, Funcionario


# Tabla transaccional principal del sistema OIRS
class Solicitud(models.Model):
    # Tipos de solicitud definidos en el formulario ciudadano (sección 5.3)
    TIPOS_SOLICITUD = [
        ('Reclamo', 'Reclamo'),
        ('Sugerencia', 'Sugerencia'),
        ('Felicitación', 'Felicitación'),
        ('Consulta', 'Consulta'),
    ]

    # Estados permitidos según la restricción CHECK del informe (sección 6.3)
    ESTADOS = [
        ('Ingresado', 'Ingresado'),
        ('Derivado', 'Derivado'),
        ('Resuelto', 'Resuelto'),
    ]

    # Medios de respuesta disponibles para el ciudadano
    MEDIOS_RESPUESTA = [
        ('Email', 'Email'),
        ('Carta Certificada', 'Carta Certificada'),
        ('Retiro en Oficina', 'Retiro en Oficina'),
    ]

    id_solicitud = models.AutoField(primary_key=True)  # Folio único de la solicitud

    # Paciente registrado (opcional para permitir ingreso ciudadano sin cuenta)
    paciente = models.ForeignKey(
        Paciente,
        on_delete=models.PROTECT,
        db_column='id_paciente',
        related_name='solicitudes',
        null=True,
        blank=True,
    )
    # Datos opcionales cuando el ciudadano ingresa sin registrarse
    nombre_ciudadano = models.CharField(max_length=120, blank=True, null=True)
    rut_ciudadano = models.CharField(max_length=20, blank=True, null=True)
    correo_ciudadano = models.EmailField(blank=True, null=True)
    # Preferencia de entrega de respuesta formal (aplica con o sin registro)
    medio_respuesta = models.CharField(
        max_length=30,
        choices=MEDIOS_RESPUESTA,
        default='Email',
    )
    direccion_postal = models.CharField(max_length=200, blank=True, null=True)

    # Trazabilidad de entrega de respuesta (Ley N° 20.584)
    fecha_resolucion = models.DateTimeField(null=True, blank=True)
    entrega_confirmada = models.BooleanField(default=False)
    observacion_entrega = models.CharField(max_length=200, blank=True, null=True)

    establecimiento = models.ForeignKey(
        Establecimiento,
        on_delete=models.PROTECT,
        db_column='id_establecimiento',
        related_name='solicitudes',
    )

    # Funcionario responsable (puede iniciar vacío hasta que el Encargado OIRS la tome)
    funcionario = models.ForeignKey(
        Funcionario,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        db_column='id_funcionario',
        related_name='solicitudes',
    )

    # Se asigna automáticamente al crear el registro (inmutable desde la API)
    fecha_ingreso = models.DateTimeField(auto_now_add=True)
    tipo_solicitud = models.CharField(max_length=50, choices=TIPOS_SOLICITUD)
    estado = models.CharField(max_length=50, choices=ESTADOS, default='Ingresado')
    motivo = models.TextField()  # Descripción ingresada por el ciudadano
    respuesta_formal = models.TextField(blank=True, null=True)  # Se llena al resolver el caso

    class Meta:
        db_table = 'solicitud'  # Nombre exacto de la tabla en PostgreSQL
        verbose_name = 'Solicitud'  # Nombre en singular en el panel /admin
        verbose_name_plural = 'Solicitudes'  # Nombre en plural en el panel /admin

    def __str__(self):
        return f"Folio #{self.id_solicitud} - {self.tipo_solicitud} ({self.estado})"

    # Calcula cuántos días hábiles (lunes a viernes) han pasado desde el ingreso
    def calcular_dias_habiles(self):
        fecha_actual = self.fecha_ingreso.date()
        hoy = timezone.localdate()
        dias_habiles = 0

        # Recorre día por día hasta hoy contando solo de lunes (0) a viernes (4)
        while fecha_actual < hoy:
            fecha_actual += timedelta(days=1)
            if fecha_actual.weekday() < 5:
                dias_habiles += 1

        return dias_habiles

    # Indica el estado de alerta para el semáforo del Dashboard (Ley N° 20.584: máx. 15 días)
    def estado_plazo(self):
        if self.estado == 'Resuelto':
            return 'Cerrado'
        dias = self.calcular_dias_habiles()
        if dias > 15:
            return 'Vencido'  # Rojo
        elif dias >= 11:
            return 'Por vencer'  # Amarillo
        return 'En plazo'  # Verde