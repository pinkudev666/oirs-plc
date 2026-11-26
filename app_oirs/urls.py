from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import SolicitudViewSet, ReporteHibridoView, EstablecimientoListView

# El router genera automáticamente las rutas GET, POST, PUT, PATCH y DELETE
router = DefaultRouter()
router.register(r'solicitudes', SolicitudViewSet, basename='solicitud')

urlpatterns = [
    path('', include(router.urls)),
    path('reportes/', ReporteHibridoView.as_view(), name='reporte_hibrido'),
    # Lista pública de establecimientos (/api/establecimientos/)
    path('establecimientos/', EstablecimientoListView.as_view(), name='lista_establecimientos'),
]