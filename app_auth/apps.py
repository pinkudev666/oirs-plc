from django.apps import AppConfig

class AppAuthConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'app_auth'

def ready(self):
        # Importar las señales para que se registren al iniciar la app
        import app_auth.signals