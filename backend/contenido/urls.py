"""Rutas de la API para el contenido educativo."""

from rest_framework.routers import DefaultRouter
from django.urls import path

from .views import (
    AsignaturaViewSet,
    ComentarioAsignaturaListCreateView,
    UnidadDetailView,
    UnidadListCreateView,
)
from usuarios.views import UserListViewSet
from recursos.views import (
    ComentarioViewSet,
    DocumentoViewSet,
    FavoritoViewSet,
    HistorialViewSet,
    PopupViewSet,
    RecursoViewSet,
)

router = DefaultRouter()
router.register("asignaturas", AsignaturaViewSet, basename="asignatura")
router.register("usuarios", UserListViewSet, basename="user")
router.register("recursos", RecursoViewSet, basename="recurso")
router.register("popups", PopupViewSet, basename="popup")
router.register("favoritos", FavoritoViewSet, basename="favorito")
router.register("historial", HistorialViewSet, basename="historial")
router.register("documentos", DocumentoViewSet, basename="documento")
router.register("comentarios", ComentarioViewSet, basename="comentario")

urlpatterns = [
    path(
        "asignaturas/<int:asignatura_id>/comentarios/",
        ComentarioAsignaturaListCreateView.as_view(),
        name="asignatura-comentarios",
    ),
    path(
        "asignaturas/<int:asignatura_id>/unidades/",
        UnidadListCreateView.as_view(),
        name="unidad-list",
    ),
    path(
        "asignaturas/<int:asignatura_id>/unidades/<int:pk>/",
        UnidadDetailView.as_view(),
        name="unidad-detail",
    ),
    *router.urls,
]
