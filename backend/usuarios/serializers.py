"""Serializadores de lectura para las cuentas de usuario."""

from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from .models import User


class UserProfileSerializer(serializers.ModelSerializer):
    """Expone la información básica del usuario autenticado, sin su contraseña."""

    class Meta:
        model = User
        fields = ("id", "email", "first_name", "last_name", "role")
        read_only_fields = fields


class UserListSerializer(serializers.ModelSerializer):
    """Expone solo los datos básicos de una cuenta en el listado administrativo."""

    class Meta:
        model = User
        fields = ("id", "email", "first_name", "last_name", "role")
        read_only_fields = fields


class AdminUserUpdateSerializer(serializers.ModelSerializer):
    """Permite actualizar datos de cuenta sin exponer ni escribir hashes."""

    password = serializers.CharField(
        write_only=True,
        required=False,
        allow_blank=True,
        trim_whitespace=False,
    )

    class Meta:
        model = User
        fields = ("email", "first_name", "last_name", "password")

    def validate_email(self, value):
        normalized_email = User.objects.normalize_email(value.strip()).lower()
        if User.objects.exclude(pk=self.instance.pk).filter(
            email__iexact=normalized_email,
        ).exists():
            raise serializers.ValidationError(
                "Ya existe un usuario con ese correo."
            )
        return normalized_email

    def validate_password(self, value):
        if value:
            validate_password(value, self.instance)
        return value

    def update(self, instance, validated_data):
        password = validated_data.pop("password", "")
        for field, value in validated_data.items():
            setattr(instance, field, value)
        if password:
            instance.set_password(password)
        instance.save()
        return instance
