import re
from rest_framework import serializers
from .models import Solicitud


# Convierte objetos Solicitud a JSON y valida los datos que entran por la API
class SolicitudSerializer(serializers.ModelSerializer):
    # Muestra el nombre del paciente registrado o el nombre ingresado sin cuenta
    nombre_paciente = serializers.SerializerMethodField()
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
            'fecha_resolucion',
            'tipo_solicitud',
            'estado',
            'motivo',
            'medio_respuesta',
            'direccion_postal',
            'entrega_confirmada',
            'observacion_entrega',
            'respuesta_formal',
            'dias_habiles',
            'estado_plazo',
        ]
        # Protege campos críticos para que nadie los altere al enviar el JSON
        read_only_fields = ['id_solicitud', 'paciente', 'fecha_ingreso', 'fecha_resolucion']

    # Devuelve el nombre del paciente registrado o del ciudadano sin cuenta
    def get_nombre_paciente(self, obj):
        if obj.paciente:
            return obj.paciente.nombre_completo
        return obj.nombre_ciudadano or 'Ciudadano (Sin registro)'

    # Valida dirección al crear y exige constancia de entrega al resolver Carta o Retiro
    def validate(self, attrs):
        if attrs.get('medio_respuesta') == 'Carta Certificada':
            if not (attrs.get('direccion_postal') or '').strip():
                raise serializers.ValidationError({
                    'direccion_postal': 'Ingresa la dirección postal para enviar la carta certificada.'
                })

        # Al actualizar una solicitud existente a estado 'Resuelto'
        if self.instance and attrs.get('estado') == 'Resuelto':
            medio = attrs.get('medio_respuesta', self.instance.medio_respuesta)
            confirmada = attrs.get('entrega_confirmada', self.instance.entrega_confirmada)
            obs = (attrs.get('observacion_entrega', self.instance.observacion_entrega) or '').strip()

            if medio == 'Carta Certificada' and (not confirmada or not obs):
                raise serializers.ValidationError({
                    'observacion_entrega': 'Para resolver por Carta Certificada debes confirmar el despacho e ingresar el N° de seguimiento de Correos de Chile.'
                })
            if medio == 'Retiro en Oficina' and (not confirmada or not obs):
                raise serializers.ValidationError({
                    'observacion_entrega': 'Para resolver por Retiro en Oficina debes confirmar el retiro presencial e ingresar la constancia de entrega.'
                })
        return attrs


# Serializer público para ingreso ciudadano sin cuenta (exige nombre y RUT por trazabilidad)
class SolicitudPublicaSerializer(serializers.ModelSerializer):
    nombre_establecimiento = serializers.CharField(
        source='establecimiento.nombre_cesfam',
        read_only=True,
    )

    class Meta:
        model = Solicitud
        fields = [
            'id_solicitud',
            'establecimiento',
            'nombre_establecimiento',
            'tipo_solicitud',
            'motivo',
            'medio_respuesta',
            'direccion_postal',
            'nombre_ciudadano',
            'rut_ciudadano',
            'correo_ciudadano',
            'fecha_ingreso',
            'estado',
        ]
        read_only_fields = ['id_solicitud', 'fecha_ingreso', 'estado']
        extra_kwargs = {
            'nombre_ciudadano': {'required': True, 'allow_blank': False},
            'rut_ciudadano': {'required': True, 'allow_blank': False},
            'correo_ciudadano': {'required': False, 'allow_blank': True, 'allow_null': True},
            'direccion_postal': {'required': False, 'allow_blank': True, 'allow_null': True},
        }

    # Valida formato y dígito verificador (Módulo 11) del RUT ciudadano
    def validate_rut_ciudadano(self, value):
        limpio = re.sub(r'[.\-\s]', '', value or '').upper()
        if len(limpio) < 8 or not limpio[:-1].isdigit() or limpio[-1] not in '0123456789K':
            raise serializers.ValidationError('Ingresa un RUT chileno válido (ej. 12345678-9).')

        cuerpo, dv = limpio[:-1], limpio[-1]
        suma = 0
        multiplo = 2
        for digito in reversed(cuerpo):
            suma += int(digito) * multiplo
            multiplo = 2 if multiplo == 7 else multiplo + 1
        resto = 11 - (suma % 11)
        dv_esperado = '0' if resto == 11 else ('K' if resto == 10 else str(resto))

        if dv != dv_esperado:
            raise serializers.ValidationError('El dígito verificador del RUT no es válido.')

        return f'{cuerpo}-{dv}'

    # Exige correo si eligió Email, o dirección postal si eligió Carta Certificada
    def validate(self, attrs):
        medio = attrs.get('medio_respuesta', 'Email')
        if medio == 'Email' and not (attrs.get('correo_ciudadano') or '').strip():
            raise serializers.ValidationError({
                'correo_ciudadano': 'Ingresa tu correo electrónico para recibir la respuesta por Email.'
            })
        if medio == 'Carta Certificada' and not (attrs.get('direccion_postal') or '').strip():
            raise serializers.ValidationError({
                'direccion_postal': 'Ingresa la dirección postal para enviar la carta certificada.'
            })
        return attrs