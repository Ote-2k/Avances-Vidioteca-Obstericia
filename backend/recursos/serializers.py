"""Serializadores de recursos audiovisuales, documentos y comentarios."""

import math

from django.db.models import Q
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers

from contenido.models import Asignatura, Unidad
from usuarios.models import User

from .models import (
    Comentario,
    Documento,
    Favorito,
    HistorialEntrada,
    Popup,
    Recurso,
)
from .file_validation import (
    validate_document_upload,
    validate_popup_image_upload,
    validate_video_upload,
)
from .permissions import can_access_assignment, can_access_resource, can_access_unit


class NullableFloatField(serializers.FloatField):
    """Acepta el centinela de null usado por formularios multipart."""

    def to_internal_value(self, data):
        if data == "null":
            return None
        return super().to_internal_value(data)


class DocumentoSerializer(serializers.ModelSerializer):
    """Representa un documento cargado o un enlace asociado a un recurso."""

    recurso = serializers.PrimaryKeyRelatedField(
        queryset=Recurso.objects.all(),
    )
    clear_archivo = serializers.BooleanField(write_only=True, required=False)

    class Meta:
        model = Documento
        fields = (
            "id",
            "recurso",
            "title",
            "format",
            "description",
            "archivo",
            "clear_archivo",
            "url",
            "created_at",
        )
        read_only_fields = ("id", "created_at")

    def validate(self, attrs):
        archivo = (
            None
            if attrs.get("clear_archivo")
            else attrs.get("archivo", getattr(self.instance, "archivo", None))
        )
        url = attrs.get("url", getattr(self.instance, "url", ""))
        if archivo and url:
            raise serializers.ValidationError(
                {"url": "Usa un archivo adjunto o un enlace externo, no ambos."}
            )
        uploaded_file = attrs.get("archivo")
        if uploaded_file:
            try:
                validate_document_upload(uploaded_file)
            except ValueError as error:
                raise serializers.ValidationError({"archivo": str(error)}) from error
        return attrs

    def update(self, instance, validated_data):
        if validated_data.pop("clear_archivo", False):
            instance.archivo = ""
        return super().update(instance, validated_data)

    def create(self, validated_data):
        validated_data.pop("clear_archivo", None)
        return super().create(validated_data)


def popup_intervals_overlap(first, second):
    first_duration = 0 if first.pause_video else first.dismiss_after or 5
    second_duration = 0 if second.pause_video else second.dismiss_after or 5
    first_end = first.timestamp + first_duration
    second_end = second.timestamp + second_duration
    if first_duration == 0 and second_duration == 0:
        return first.timestamp == second.timestamp
    if first_duration == 0:
        return second.timestamp <= first.timestamp < second_end
    if second_duration == 0:
        return first.timestamp <= second.timestamp < first_end
    return first.timestamp < second_end and second.timestamp < first_end


class PopupSerializer(serializers.ModelSerializer):
    """Representa pop-ups y valida tiempos, posición y material asociado."""

    recurso = serializers.PrimaryKeyRelatedField(queryset=Recurso.objects.all())
    clear_image = serializers.BooleanField(write_only=True, required=False)
    material = serializers.PrimaryKeyRelatedField(
        queryset=Documento.objects.all(),
        required=False,
        allow_null=True,
    )

    class Meta:
        model = Popup
        fields = (
            "id",
            "recurso",
            "title",
            "message",
            "timestamp",
            "pause_video",
            "dismiss_after",
            "x",
            "y",
            "image",
            "clear_image",
            "material",
        )
        read_only_fields = ("id",)

    def validate_image(self, image):
        try:
            validate_popup_image_upload(image)
        except ValueError as error:
            raise serializers.ValidationError(str(error)) from error
        return image

    def create(self, validated_data):
        validated_data.pop("clear_image", None)
        return super().create(validated_data)

    def update(self, instance, validated_data):
        clear_image = validated_data.pop("clear_image", False)
        if clear_image:
            validated_data["image"] = ""
        old_image_name = instance.image.name
        old_image_storage = instance.image.storage
        updated = super().update(instance, validated_data)
        if clear_image or (
            "image" in validated_data and old_image_name != updated.image.name
        ):
            if old_image_name:
                old_image_storage.delete(old_image_name)
        return updated

    def get_fields(self):
        fields = super().get_fields()
        request = self.context.get("request")
        user = getattr(request, "user", None)
        if not user or not user.is_authenticated:
            resources = Recurso.objects.none()
        elif user.role == User.Role.ADMIN:
            resources = Recurso.objects.all()
        elif user.role in (User.Role.PROFESOR, User.Role.PROFESOR_AREA):
            resources = Recurso.objects.filter(
                Q(unidad__asignatura__owner=user)
                | Q(unidad__asignatura__assigned_professors=user),
            ).distinct()
        elif user.role == User.Role.ALUMNO:
            resources = Recurso.objects.filter(
                unidad__asignatura__published=True,
                is_hidden=False,
                is_draft=False,
            )
        else:
            resources = Recurso.objects.none()

        fields["recurso"].queryset = resources
        fields["material"].queryset = Documento.objects.filter(recurso__in=resources)
        if self.instance:
            fields["recurso"].read_only = True
        return fields

    def validate(self, attrs):
        popup_resource = attrs.get(
            "recurso",
            getattr(self.instance, "recurso", None),
        )
        material = attrs.get(
            "material",
            getattr(self.instance, "material", None),
        )
        if material and material.recurso_id != popup_resource.pk:
            raise serializers.ValidationError(
                {"material": "El material debe pertenecer al mismo recurso."}
            )

        timestamp = attrs.get(
            "timestamp",
            getattr(self.instance, "timestamp", None),
        )
        if timestamp is None or not math.isfinite(timestamp) or timestamp < 0:
            raise serializers.ValidationError(
                {"timestamp": "El segundo de aparición debe ser un valor finito igual o mayor que 0."}
            )

        pause_video = attrs.get(
            "pause_video",
            getattr(self.instance, "pause_video", False),
        )
        dismiss_after = attrs.get(
            "dismiss_after",
            getattr(self.instance, "dismiss_after", 5),
        )
        if pause_video:
            dismiss_after = None
        else:
            if dismiss_after is None:
                dismiss_after = 5
            if not 1 <= dismiss_after <= 60:
                raise serializers.ValidationError(
                    {"dismiss_after": "El cierre automático debe estar entre 1 y 60 segundos."}
                )
        attrs["dismiss_after"] = dismiss_after

        x = attrs.get("x", getattr(self.instance, "x", 72))
        y = attrs.get("y", getattr(self.instance, "y", 58))
        if not math.isfinite(x) or not 0 <= x <= 100:
            raise serializers.ValidationError(
                {"x": "La posición horizontal debe estar entre 0 y 100."}
            )
        if not math.isfinite(y) or not 0 <= y <= 100:
            raise serializers.ValidationError(
                {"y": "La posición vertical debe estar entre 0 y 100."}
            )

        other_popups = Popup.objects.filter(recurso=popup_resource)
        if self.instance:
            other_popups = other_popups.exclude(pk=self.instance.pk)
        candidate = Popup(
            recurso=popup_resource,
            timestamp=timestamp,
            pause_video=pause_video,
            dismiss_after=dismiss_after,
        )
        if any(popup_intervals_overlap(candidate, other) for other in other_popups):
            raise serializers.ValidationError(
                {"timestamp": "El tiempo de aparición se solapa con otro pop-up del recurso."}
            )
        return attrs


def resolve_navigation_target(user, target_type, target_id):
    if target_type == "asignatura":
        target = Asignatura.objects.filter(pk=target_id).first()
        can_access = target and can_access_assignment(user, target)
        target_field = "asignatura"
    elif target_type == "unidad":
        target = Unidad.objects.select_related("asignatura").filter(
            pk=target_id,
        ).first()
        can_access = target and can_access_unit(user, target)
        target_field = "unidad"
    else:
        target = Recurso.objects.select_related(
            "unidad__asignatura",
        ).filter(pk=target_id).first()
        can_access = target and can_access_resource(user, target)
        target_field = "recurso"

    if not can_access:
        raise serializers.ValidationError(
            {"target_id": "El contenido no existe o no está disponible."}
        )
    return target_field, target


class FavoritoSerializer(serializers.Serializer):
    """Valida favoritos y presenta metadatos obtenidos del contenido real."""

    id = serializers.IntegerField(read_only=True)
    type = serializers.ChoiceField(
        choices=("asignatura", "unidad", "recurso"),
    )
    target_id = serializers.IntegerField(min_value=1)
    assignment_id = serializers.IntegerField(read_only=True)
    assignment_title = serializers.CharField(read_only=True)
    title = serializers.CharField(read_only=True)
    href = serializers.CharField(read_only=True)
    saved_at = serializers.DateTimeField(read_only=True)

    def validate(self, attrs):
        user = self.context["request"].user
        target_field, target = resolve_navigation_target(
            user,
            attrs["type"],
            attrs["target_id"],
        )
        attrs["target"] = target
        attrs["target_field"] = target_field
        return attrs

    def create(self, validated_data):
        target = validated_data["target"]
        target_field = validated_data["target_field"]
        favorite, _ = Favorito.objects.get_or_create(
            usuario=self.context["request"].user,
            **{target_field: target},
        )
        return favorite


class HistorialEntradaSerializer(serializers.Serializer):
    """Registra visitas accesibles y presenta su metadata de navegación."""

    id = serializers.IntegerField(read_only=True)
    key = serializers.CharField(read_only=True)
    type = serializers.ChoiceField(choices=("asignatura", "unidad", "recurso"))
    target_id = serializers.IntegerField(min_value=1)
    assignment_id = serializers.IntegerField(read_only=True)
    assignment_title = serializers.CharField(read_only=True)
    title = serializers.CharField(read_only=True)
    href = serializers.CharField(read_only=True)
    visited_at = serializers.DateTimeField(read_only=True)

    def validate(self, attrs):
        target_field, target = resolve_navigation_target(
            self.context["request"].user,
            attrs["type"],
            attrs["target_id"],
        )
        attrs["target"] = target
        attrs["target_field"] = target_field
        return attrs

    def create(self, validated_data):
        user = self.context["request"].user
        target = validated_data["target"]
        target_field = validated_data["target_field"]
        with transaction.atomic():
            User.objects.select_for_update().get(pk=user.pk)
            existing_entry = HistorialEntrada.objects.filter(
                usuario=user,
                **{target_field: target},
            ).first()
            if existing_entry:
                HistorialEntrada.objects.filter(pk=existing_entry.pk).update(
                    visited_at=timezone.now(),
                )
                existing_entry.refresh_from_db(fields=("visited_at",))
                return existing_entry

            entry = HistorialEntrada.objects.create(
                usuario=user,
                **{target_field: target},
            )
            outdated_ids = list(
                HistorialEntrada.objects.filter(usuario=user)
                .order_by("-visited_at", "-pk")
                .values_list("pk", flat=True)[10:]
            )
            HistorialEntrada.objects.filter(pk__in=outdated_ids).delete()
        return entry


class ComentarioSerializer(serializers.ModelSerializer):
    """Expone el autor y conserva las respuestas dentro del recurso original."""

    autor_nombre = serializers.CharField(source="autor.get_full_name", read_only=True)
    autor_email = serializers.EmailField(source="autor.email", read_only=True)
    recurso = serializers.PrimaryKeyRelatedField(
        queryset=Recurso.objects.all(),
    )
    respuesta_a = serializers.PrimaryKeyRelatedField(
        queryset=Comentario.objects.all(),
        required=False,
        allow_null=True,
    )

    class Meta:
        model = Comentario
        fields = (
            "id",
            "recurso",
            "autor",
            "autor_nombre",
            "autor_email",
            "text",
            "respuesta_a",
            "created_at",
        )
        read_only_fields = ("id", "autor", "autor_nombre", "autor_email", "created_at")

    def validate(self, attrs):
        recurso = attrs.get("recurso", getattr(self.instance, "recurso", None))
        respuesta_a = attrs.get(
            "respuesta_a",
            getattr(self.instance, "respuesta_a", None),
        )
        if respuesta_a and respuesta_a.recurso_id != recurso.pk:
            raise serializers.ValidationError(
                {"respuesta_a": "La respuesta debe pertenecer al mismo recurso."}
            )
        return attrs


class RecursoSerializer(serializers.ModelSerializer):
    """Representa un recurso y sus documentos y comentarios relacionados."""

    unidad = serializers.PrimaryKeyRelatedField(
        queryset=Unidad.objects.all(),
    )
    trim_end = NullableFloatField(required=False, allow_null=True)
    clear_video_file = serializers.BooleanField(write_only=True, required=False)
    creador_email = serializers.EmailField(source="creador.email", read_only=True)
    materials = DocumentoSerializer(many=True, read_only=True)
    comments = ComentarioSerializer(many=True, read_only=True)

    class Meta:
        model = Recurso
        fields = (
            "id",
            "unidad",
            "title",
            "description",
            "video_file",
            "clear_video_file",
            "video_url",
            "trim_start",
            "trim_end",
            "is_hidden",
            "is_draft",
            "created_at",
            "creador",
            "creador_email",
            "materials",
            "comments",
        )
        read_only_fields = ("id", "creador", "creador_email", "created_at")

    def get_fields(self):
        fields = super().get_fields()
        request = self.context.get("request")
        user = getattr(request, "user", None)
        if user and user.is_authenticated:
            if user.role == User.Role.ADMIN:
                units = Unidad.objects.all()
            elif user.role in (User.Role.PROFESOR, User.Role.PROFESOR_AREA):
                units = Unidad.objects.filter(
                    Q(asignatura__owner=user)
                    | Q(asignatura__assigned_professors=user),
                ).distinct()
            else:
                units = Unidad.objects.none()
            fields["unidad"].queryset = units
        else:
            fields["unidad"].queryset = Unidad.objects.none()
        return fields

    def validate(self, attrs):
        trim_start = attrs.get(
            "trim_start",
            getattr(self.instance, "trim_start", 0.0),
        )
        trim_end = attrs.get(
            "trim_end",
            getattr(self.instance, "trim_end", None),
        )
        if trim_end is not None and trim_end <= trim_start:
            raise serializers.ValidationError(
                {"trim_end": "El final del video debe ser posterior al inicio."}
            )

        video_file = (
            None
            if attrs.get("clear_video_file")
            else attrs.get("video_file", getattr(self.instance, "video_file", None))
        )
        video_url = attrs.get(
            "video_url",
            getattr(self.instance, "video_url", ""),
        )
        if video_file and video_url:
            raise serializers.ValidationError(
                {"video_url": "Usa un archivo de video o una URL externa, no ambos."}
            )
        uploaded_file = attrs.get("video_file")
        if uploaded_file:
            try:
                validate_video_upload(uploaded_file)
            except ValueError as error:
                raise serializers.ValidationError({"video_file": str(error)}) from error
        return attrs

    def update(self, instance, validated_data):
        if validated_data.pop("clear_video_file", False):
            instance.video_file = ""
        return super().update(instance, validated_data)

    def create(self, validated_data):
        validated_data.pop("clear_video_file", None)
        return super().create(validated_data)
