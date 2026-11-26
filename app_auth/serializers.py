from django.db import transaction
from rest_framework import serializers
from .models import UsuarioBase, Paciente
from .utils import validar_rut
import re


# Serializer para registrar un ciudadano (crea UsuarioBase + Paciente en una sola operación)
class RegistroPacienteSerializer(serializers.Serializer):
    rut = serializers.CharField(max_length=12)
    correo_contacto = serializers.EmailField(
        max_length=100, required=False, allow_blank=True, allow_null=True
    )
    # write_only=True evita que la contraseña vuelva en la respuesta JSON
    password = serializers.CharField(write_only=True, min_length=8)
    nombre_completo = serializers.CharField(max_length=100)

    # Valida el RUT con Módulo 11 y evita duplicados con distinto formato (puntos/guion)
    def validate_rut(self, value):
        if not validar_rut(value):
            raise serializers.ValidationError('El RUT ingresado no es válido.')

        # Normaliza a formato sin puntos y con guion (ej. 19123456-1)
        limpio = value.replace('.', '').replace('-', '').strip().upper()
        rut_normalizado = f"{limpio[:-1]}-{limpio[-1]}"

        if UsuarioBase.objects.filter(rut=rut_normalizado).exists():
            raise serializers.ValidationError('Ya existe una cuenta registrada con este RUT.')

        return rut_normalizado


    # Crea UsuarioBase y Paciente de forma atómica (si falla uno, se revierte todo)
    def create(self, validated_data):
        with transaction.atomic():
            usuario = UsuarioBase.objects.create_user(
                rut=validated_data['rut'],
                password=validated_data['password'],
                correo_contacto=validated_data.get('correo_contacto'),
            )
            Paciente.objects.create(
                usuario=usuario,
                nombre_completo=validated_data['nombre_completo'],
            )
        return usuario

    # Valida en el servidor que nombre_completo solo contenga letras y espacios
    def validate_nombre_completo(self, value):
        if not re.match(r'^[a-zA-ZáéíóúÁÉÍÓÚüÜñÑ\s]+$', value.strip()):
            raise serializers.ValidationError('El nombre solo debe contener letras y espacios.')
        return value.strip()

    # Valida contraseña robusta: mín. 8 caracteres, mayúscula, minúscula, número y símbolo
    def validate_password(self, value):
        if not re.search(r'[A-Z]', value):
            raise serializers.ValidationError('La contraseña debe incluir al menos una letra mayúscula.')
        if not re.search(r'[a-z]', value):
            raise serializers.ValidationError('La contraseña debe incluir al menos una letra minúscula.')
        if not re.search(r'[0-9]', value):
            raise serializers.ValidationError('La contraseña debe incluir al menos un número.')
        if not re.search(r'[^A-Za-z0-9]', value):
            raise serializers.ValidationError('La contraseña debe incluir al menos un carácter especial (ej. !@#$%._-).')
        return value

# Serializer para solicitar enlace de recuperación ingresando el RUT
class SolicitarRecuperacionSerializer(serializers.Serializer):
    rut = serializers.CharField(max_length=12)


# Serializer para confirmar el cambio de contraseña con token de un solo uso
class ConfirmarRecuperacionSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True, min_length=8)

    # Aplica las mismas reglas de contraseña robusta que el registro
    def validate_new_password(self, value):
        if not re.search(r'[A-Z]', value):
            raise serializers.ValidationError('La contraseña debe incluir al menos una letra mayúscula.')
        if not re.search(r'[a-z]', value):
            raise serializers.ValidationError('La contraseña debe incluir al menos una letra minúscula.')
        if not re.search(r'[0-9]', value):
            raise serializers.ValidationError('La contraseña debe incluir al menos un número.')
        if not re.search(r'[^A-Za-z0-9]', value):
            raise serializers.ValidationError('La contraseña debe incluir al menos un carácter especial.')
        return value