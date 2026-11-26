from django.contrib import admin
from .models import Solicitud


# Configuración del panel /admin para visualizar y filtrar solicitudes OIRS
class SolicitudAdmin(admin.ModelAdmin):
    # Columnas que se muestran en la tabla principal de solicitudes
    list_display = (
        'id_solicitud',
        'tipo_solicitud',
        'estado',
        'establecimiento',
        'paciente',
        'fecha_ingreso',
        'estado_plazo',  # Muestra si está En plazo, Por vencer o Vencido
    )
    # Filtros laterales para revisar rápido por estado, tipo o CESFAM
    list_filter = ('estado', 'tipo_solicitud', 'establecimiento')
    # Barra de búsqueda por folio o RUT del paciente
    search_fields = ('id_solicitud', 'paciente__usuario__rut', 'paciente__nombre_completo')
    # Impide editar la fecha de ingreso desde el panel (integridad de plazos legales)
    readonly_fields = ('fecha_ingreso',)


# Registra el modelo Solicitud con su configuración personalizada
admin.site.register(Solicitud, SolicitudAdmin)