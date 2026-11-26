from django.conf import settings
from pymongo import MongoClient


# Retorna la colección 'encuestas_satisfaccion' en MongoDB
def obtener_coleccion_encuestas():
    # Conecta usando la URI protegida en .env / settings.py
    cliente = MongoClient(settings.MONGO_URI)
    db = cliente[settings.MONGO_DB_NAME]
    coleccion = db['encuestas_satisfaccion']

    # Garantiza una sola evaluación por cada solicitud (índice único en id_solicitud)
    coleccion.create_index('id_solicitud', unique=True)
    return coleccion