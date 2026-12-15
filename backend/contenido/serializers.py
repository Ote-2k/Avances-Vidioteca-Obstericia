"""Serializadores de la API de contenido."""

from rest_framework import serializers

from usuarios.models import User

from .models import Asignatura, ComentarioAsignatura, Unidad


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

    def validate_assigned_professors(self, professors):
        request = self.context.get("request")
        assignment = self.instance
        if (
            request
            and request.user.is_authenticated
            and request.user.role == User.Role.PROFESOR_AREA
            and assignment
            and (
                assignment.owner_id == request.user.pk
                or assignment.assigned_professors.filter(pk=request.user.pk).exists()
            )
            and request.user.pk not in {professor.pk for professor in professors}
        ):
            raise serializers.ValidationError(
                "No puedes quitarte como profesor de área de la asignatura."
            )
        return professors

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


class ComentarioAsignaturaSerializer(serializers.ModelSerializer):
    """Representa comentarios de asignatura con respuestas en el mismo hilo."""

    asignatura = serializers.PrimaryKeyRelatedField(read_only=True)
    autor = serializers.PrimaryKeyRelatedField(read_only=True)
    autor_nombre = serializers.CharField(source="autor.get_full_name", read_only=True)
    autor_email = serializers.EmailField(source="autor.email", read_only=True)
    respuesta_a = serializers.PrimaryKeyRelatedField(
        queryset=ComentarioAsignatura.objects.all(),
        required=False,
        allow_null=True,
    )

    class Meta:
        model = ComentarioAsignatura
        fields = (
            "id",
            "asignatura",
            "autor",
            "autor_nombre",
            "autor_email",
            "text",
            "respuesta_a",
            "created_at",
        )
        read_only_fields = ("id", "asignatura", "autor", "autor_nombre", "autor_email", "created_at")

    def validate(self, attrs):
        parent = attrs.get("respuesta_a")
        assignment_id = self.context["view"].kwargs["asignatura_id"]
        if parent and str(parent.asignatura_id) != str(assignment_id):
            raise serializers.ValidationError(
                {"respuesta_a": "La respuesta debe pertenecer a la misma asignatura."}
            )
        return attrs
