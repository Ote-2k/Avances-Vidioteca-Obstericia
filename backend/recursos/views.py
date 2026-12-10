"""Vistas de la API para recursos, documentos y comentarios."""

from django.db.models import Q
from django_filters import rest_framework as filters
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.mixins import CreateModelMixin, DestroyModelMixin, ListModelMixin
from rest_framework.permissions import IsAuthenticated
from rest_framework.serializers import ListSerializer
from rest_framework.viewsets import GenericViewSet, ModelViewSet

from usuarios.models import User

from .models import (
    Comentario,
    Documento,
    Favorito,
    HistorialEntrada,
    Popup,
    Recurso,
)
from .permissions import (
    CanManageResource,
    CanManageResourceComment,
    CanManageResourceDocument,
    CanManageResourcePopup,
)
from .serializers import (
    ComentarioSerializer,
    DocumentoSerializer,
    FavoritoSerializer,
    HistorialEntradaSerializer,
    PopupSerializer,
    RecursoSerializer,
)


def visible_resources_for(user):
    """Devuelve los recursos visibles para el rol autenticado."""
    resources = Recurso.objects.select_related("unidad__asignatura", "creador")
    if not user.is_authenticated:
        return resources.none()
    if user.role == User.Role.ADMIN:
        return resources
    if user.role in (User.Role.PROFESOR, User.Role.PROFESOR_AREA):
        return resources.filter(
            Q(unidad__asignatura__owner=user)
            | Q(unidad__asignatura__assigned_professors=user),
        ).distinct()
    if user.role == User.Role.ALUMNO:
        return resources.filter(
            unidad__asignatura__published=True,
            is_hidden=False,
            is_draft=False,
        )
    return resources.none()


class RecursoFilter(filters.FilterSet):
    """Filtra recursos accesibles por asignatura o unidad."""

    asignatura = filters.NumberFilter(field_name="unidad__asignatura_id")
    unidad = filters.NumberFilter(field_name="unidad_id")

    class Meta:
        model = Recurso
        fields = ("asignatura", "unidad")


class RecursoViewSet(ModelViewSet):
    """Expone el CRUD de recursos dentro de asignaturas accesibles."""

    serializer_class = RecursoSerializer
    permission_classes = (CanManageResource,)
    filter_backends = (DjangoFilterBackend,)
    filterset_class = RecursoFilter

    def get_queryset(self):
        if not self.request.user.is_authenticated:
            return Recurso.objects.none()
        return visible_resources_for(self.request.user)

    def perform_create(self, serializer):
        serializer.save(creador=self.request.user)


class PopupViewSet(ModelViewSet):
    """Gestiona pop-ups dentro de los recursos accesibles."""

    serializer_class = PopupSerializer
    permission_classes = (CanManageResourcePopup,)
    filter_backends = (DjangoFilterBackend,)
    filterset_fields = ("recurso",)

    def get_queryset(self):
        if not self.request.user.is_authenticated:
            return Popup.objects.none()
        return Popup.objects.filter(
            recurso__in=visible_resources_for(self.request.user),
        ).select_related(
            "recurso__unidad__asignatura",
            "material",
        )


def visible_navigation_entries_for(entries, user):
    if user.role == User.Role.ADMIN:
        return entries
    if user.role in (User.Role.PROFESOR, User.Role.PROFESOR_AREA):
        return entries.filter(
            Q(asignatura__owner=user)
            | Q(asignatura__assigned_professors=user)
            | Q(unidad__asignatura__owner=user)
            | Q(unidad__asignatura__assigned_professors=user)
            | Q(recurso__unidad__asignatura__owner=user)
            | Q(recurso__unidad__asignatura__assigned_professors=user)
        )
    if user.role == User.Role.ALUMNO:
        return entries.filter(
            Q(asignatura__published=True)
            | Q(unidad__asignatura__published=True)
            | Q(
                recurso__unidad__asignatura__published=True,
                recurso__is_hidden=False,
                recurso__is_draft=False,
            )
        )
    return entries.none()


class FavoritoViewSet(
    ListModelMixin,
    CreateModelMixin,
    DestroyModelMixin,
    GenericViewSet,
):
    """Lista, guarda y elimina favoritos de la sesión autenticada."""

    serializer_class = FavoritoSerializer
    permission_classes = (IsAuthenticated,)

    def get_queryset(self):
        user = self.request.user
        favorites = Favorito.objects.filter(usuario=user).select_related(
            "asignatura",
            "unidad__asignatura",
            "recurso__unidad__asignatura",
        )
        if self.action != "list":
            return favorites
        return visible_navigation_entries_for(favorites, user)


class HistorialViewSet(ListModelMixin, CreateModelMixin, GenericViewSet):
    """Lista y registra las visitas recientes de la sesión autenticada."""

    serializer_class = HistorialEntradaSerializer
    permission_classes = (IsAuthenticated,)

    def get_queryset(self):
        user = self.request.user
        entries = HistorialEntrada.objects.filter(usuario=user).select_related(
            "asignatura",
            "unidad__asignatura",
            "recurso__unidad__asignatura",
        )
        return visible_navigation_entries_for(entries, user)


class DocumentoViewSet(ModelViewSet):
    """Gestiona documentos y enlaces pertenecientes a recursos accesibles."""

    serializer_class = DocumentoSerializer
    permission_classes = (CanManageResourceDocument,)

    def get_queryset(self):
        if not self.request.user.is_authenticated:
            return Documento.objects.none()
        return Documento.objects.filter(
            recurso__in=visible_resources_for(self.request.user),
        ).select_related("recurso__unidad__asignatura")

    def get_serializer(self, *args, **kwargs):
        serializer = super().get_serializer(*args, **kwargs)
        fields_serializer = (
            serializer.child if isinstance(serializer, ListSerializer) else serializer
        )
        fields_serializer.fields["recurso"].queryset = visible_resources_for(
            self.request.user,
        )
        return serializer


class ComentarioViewSet(ModelViewSet):
    """Lista y crea comentarios en recursos accesibles."""

    serializer_class = ComentarioSerializer
    permission_classes = (CanManageResourceComment,)

    def get_queryset(self):
        if not self.request.user.is_authenticated:
            return Comentario.objects.none()
        return Comentario.objects.filter(
            recurso__in=visible_resources_for(self.request.user),
        ).select_related(
            "recurso__unidad__asignatura",
            "autor",
            "respuesta_a",
        )

    def get_serializer(self, *args, **kwargs):
        serializer = super().get_serializer(*args, **kwargs)
        fields_serializer = (
            serializer.child if isinstance(serializer, ListSerializer) else serializer
        )
        fields_serializer.fields["recurso"].queryset = visible_resources_for(
            self.request.user,
        )
        fields_serializer.fields["respuesta_a"].queryset = Comentario.objects.filter(
            recurso__in=visible_resources_for(self.request.user),
        )
        return serializer

    def perform_create(self, serializer):
        serializer.save(autor=self.request.user)
