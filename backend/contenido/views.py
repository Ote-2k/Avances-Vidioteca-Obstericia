"""Vistas de la API para las asignaturas."""

from django.db.models import Q
from django.shortcuts import get_object_or_404
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.generics import ListCreateAPIView, RetrieveUpdateDestroyAPIView
from rest_framework.filters import OrderingFilter, SearchFilter
from rest_framework.permissions import IsAuthenticated
from rest_framework.serializers import ListSerializer
from rest_framework.viewsets import ModelViewSet

from usuarios.models import User

from .models import Asignatura, ComentarioAsignatura, Unidad
from .pagination import AsignaturaPagination
from .permissions import CanManageOwnedAssignment, CanManageOwnedUnit
from .serializers import (
    AsignaturaSerializer,
    ComentarioAsignaturaSerializer,
    UnidadSerializer,
)


class AsignaturaViewSet(ModelViewSet):
    """Expone el CRUD de asignaturas respetando propiedad y publicación."""

    serializer_class = AsignaturaSerializer
    permission_classes = (CanManageOwnedAssignment,)
    filter_backends = (DjangoFilterBackend, SearchFilter, OrderingFilter)
    filterset_fields = ("published",)
    search_fields = ("title", "description")
    ordering_fields = ("title", "created_at", "updated_at")
    ordering = ("title",)
    pagination_class = AsignaturaPagination

    def get_queryset(self):
        user = self.request.user
        if not user.is_authenticated:
            return Asignatura.objects.none()
        if user.role == User.Role.ADMIN:
            return Asignatura.objects.all()
        if user.role in (User.Role.PROFESOR, User.Role.PROFESOR_AREA):
            return Asignatura.objects.filter(
                Q(owner=user) | Q(assigned_professors=user),
            ).distinct()
        if user.role == User.Role.ALUMNO:
            return Asignatura.objects.filter(published=True)
        return Asignatura.objects.none()

    def perform_create(self, serializer):
        assigned_professors = serializer.validated_data.get("assigned_professors", [])
        owner = (
            assigned_professors[0]
            if self.request.user.role == User.Role.ADMIN and assigned_professors
            else self.request.user
        )
        serializer.save(owner=owner)

    def perform_update(self, serializer):
        assigned_professors = serializer.validated_data.get("assigned_professors")
        if (
            self.request.user.role == User.Role.ADMIN
            and assigned_professors
        ):
            serializer.save(owner=assigned_professors[0])
            return
        serializer.save()


class AssignmentScopedQuerysetMixin:
    """Limita unidades según el acceso del usuario a su asignatura."""

    def get_asignatura_queryset(self):
        user = self.request.user
        if not user.is_authenticated:
            return Asignatura.objects.none()
        if user.role == User.Role.ADMIN:
            return Asignatura.objects.all()
        if user.role in (User.Role.PROFESOR, User.Role.PROFESOR_AREA):
            return Asignatura.objects.filter(
                Q(owner=user) | Q(assigned_professors=user),
            ).distinct()
        if user.role == User.Role.ALUMNO:
            return Asignatura.objects.filter(published=True)
        return Asignatura.objects.none()

    def get_asignatura(self):
        return get_object_or_404(
            self.get_asignatura_queryset(),
            pk=self.kwargs["asignatura_id"],
        )

    def get_queryset(self):
        return Unidad.objects.filter(asignatura=self.get_asignatura()).select_related(
            "asignatura",
        )


class UnidadListCreateView(AssignmentScopedQuerysetMixin, ListCreateAPIView):
    """Lista unidades accesibles o crea una unidad en la asignatura de la ruta."""

    serializer_class = UnidadSerializer
    permission_classes = (CanManageOwnedUnit,)

    def perform_create(self, serializer):
        serializer.save(asignatura=self.get_asignatura())


class UnidadDetailView(AssignmentScopedQuerysetMixin, RetrieveUpdateDestroyAPIView):
    """Consulta, edita o elimina una unidad de una asignatura accesible."""

    serializer_class = UnidadSerializer
    permission_classes = (CanManageOwnedUnit,)


class ComentarioAsignaturaListCreateView(AssignmentScopedQuerysetMixin, ListCreateAPIView):
    """Lista y crea comentarios para una asignatura accesible."""

    serializer_class = ComentarioAsignaturaSerializer
    permission_classes = (IsAuthenticated,)

    def get_queryset(self):
        return ComentarioAsignatura.objects.filter(
            asignatura=self.get_asignatura(),
        ).select_related("autor", "respuesta_a")

    def get_serializer(self, *args, **kwargs):
        serializer = super().get_serializer(*args, **kwargs)
        fields_serializer = (
            serializer.child if isinstance(serializer, ListSerializer) else serializer
        )
        fields_serializer.fields["respuesta_a"].queryset = ComentarioAsignatura.objects.filter(
            asignatura=self.get_asignatura(),
        )
        return serializer

    def perform_create(self, serializer):
        serializer.save(
            asignatura=self.get_asignatura(),
            autor=self.request.user,
        )
