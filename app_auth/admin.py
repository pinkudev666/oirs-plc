from django.contrib import admin
from .models import UsuarioBase, Establecimiento, Paciente, Funcionario


# Configuración personalizada para mostrar y encriptar claves en el panel /admin
class UsuarioBaseAdmin(admin.ModelAdmin):
    # Columnas visibles en la tabla del listado de usuarios
    list_display = ('id_usuario', 'rut', 'correo_contacto', 'is_active', 'is_staff')
    # Barra de búsqueda por RUT o correo
    search_fields = ('rut', 'correo_contacto')

    # Se ejecuta automáticamente al guardar desde el formulario del /admin
    def save_model(self, request, obj, form, change):
        # Si es usuario nuevo o se cambió la contraseña en el formulario, la encripta
        if not change or 'password' in form.changed_data:
            obj.set_password(obj.password)
        super().save_model(request, obj, form, change)


# Registramos los modelos para gestionarlos desde /admin
admin.site.register(UsuarioBase, UsuarioBaseAdmin)
admin.site.register(Establecimiento)
admin.site.register(Paciente)
admin.site.register(Funcionario)