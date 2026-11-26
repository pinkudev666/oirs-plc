from rest_framework import serializers


# Valida la estructura de la encuesta antes de guardarla en MongoDB
class EncuestaSatisfaccionSerializer(serializers.Serializer):
    id_solicitud = serializers.IntegerField()
    # Escala de 1 a 7 según el prototipo de la sección 5.3 y pruebas unitarias 8.3
    puntuacion = serializers.IntegerField(min_value=1, max_value=7)
    comentario_libre = serializers.CharField(
        max_length=1000, required=False, allow_blank=True, default=''
    )