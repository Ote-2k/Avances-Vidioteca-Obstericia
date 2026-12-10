"""Serializadores de la API de contenido."""

from rest_framework import serializers

from usuarios.models import User

from .models import Asignatura, Unidad


class AsignaturaSerializer(serializers.ModelSerializer):
    """Representa una asignatura y permite gestionar sus alumnos inscritos."""

    assigned_professors = serializers.PrimaryKeyRelatedField(
        many=True,
        queryset=User.objects.filter(
            role__in=(User.Role.PROFESOR, User.Role.PROFESOR_AREA),
        ),
        required=False,
    )
    enrolled_students = serializers.PrimaryKeyRelatedField(
        many=True,
        queryset=User.objects.filter(role=User.Role.ALUMNO),
        required=False,
    )

    class Meta:
        model = Asignatura
        fields = (
            "id",
            "title",
            "description",
            "cover_url",
            "cover_file",
            "owner",
            "assigned_professors",
            "enrolled_students",
            "published",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "owner", "created_at", "updated_at")

    def validate_cover_file(self, file):
        if file.size >= 5 * 1024 * 1024:
            raise serializers.ValidationError(
                "La miniatura debe pesar menos de 5 MB."
            )
        if file.name.rsplit(".", 1)[-1].lower() not in {"jpg", "jpeg", "png", "webp"}:
            raise serializers.ValidationError(
                "La miniatura debe estar en formato JPG, PNG o WebP."
            )
        return file


class UnidadSerializer(serializers.ModelSerializer):
    """Representa una unidad; la asignatura se fija desde la ruta anidada."""

    class Meta:
        model = Unidad
        fields = ("id", "asignatura", "name", "created_at", "updated_at")
        read_only_fields = ("id", "asignatura", "created_at", "updated_at")
