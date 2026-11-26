from rest_framework import serializers
from .models import Solicitud


# Convierte objetos Solicitud a JSON y valida los datos que entran por la API
class SolicitudSerializer(serializers.ModelSerializer):
    # Campos informativos extra de solo lectura para mostrar nombres en el Dashboard
    nombre_paciente = serializers.CharField(
        source='paciente.nombre_completo',
        read_only=True,
    )
    nombre_establecimiento = serializers.CharField(
        source='establecimiento.nombre_cesfam',
        read_only=True,
    )

    # Campos calculados automáticamente desde los métodos del modelo (Ley N° 20.584)
    dias_habiles = serializers.IntegerField(
        source='calcular_dias_habiles',
        read_only=True,
    )
    estado_plazo = serializers.CharField(
        read_only=True,
    )

    class Meta:
        model = Solicitud
        fields = [
            'id_solicitud',
            'paciente',
            'nombre_paciente',
            'establecimiento',
            'nombre_establecimiento',
            'funcionario',
            'fecha_ingreso',
            'tipo_solicitud',
            'estado',
            'motivo',
            'respuesta_formal',
            'dias_habiles',
            'estado_plazo',
        ]
        # Protege campos críticos para que nadie los altere al enviar el JSON
        read_only_fields = ['id_solicitud', 'paciente', 'fecha_ingreso']