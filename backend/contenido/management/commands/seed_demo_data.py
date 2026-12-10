"""Crea cuentas y contenido de demostración sin guardar contraseñas en código."""

import os

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.core.validators import validate_email
from django.db import transaction

from contenido.models import Asignatura, Unidad
from recursos.models import Favorito, HistorialEntrada, Popup, Recurso
from usuarios.models import User


class Command(BaseCommand):
    help = "Crea cuentas y contenido reutilizable para probar la videoteca."

    @transaction.atomic
    def handle(self, *args, **options):
        student = self.get_demo_user(
            email_variable="DEMO_STUDENT_EMAIL",
            password_variable="DEMO_STUDENT_PASSWORD",
            default_email="alumno.demo@example.com",
            role=User.Role.ALUMNO,
            first_name="Alumno",
        )
        professor = self.get_demo_user(
            email_variable="DEMO_PROFESSOR_EMAIL",
            password_variable="DEMO_PROFESSOR_PASSWORD",
            default_email="profesor.demo@example.com",
            role=User.Role.PROFESOR,
            first_name="Profesor",
        )

        assignment, _ = Asignatura.objects.update_or_create(
            owner=professor,
            title="Obstetricia de demostración",
            defaults={
                "description": "Asignatura de ejemplo para probar la API.",
                "published": True,
            },
        )
        unit, _ = Unidad.objects.update_or_create(
            asignatura=assignment,
            name="Control prenatal",
        )
        resource, _ = Recurso.objects.update_or_create(
            unidad=unit,
            title="Evaluación inicial del embarazo",
            defaults={
                "description": "Recurso de demostración de la API.",
                "video_url": "",
                "trim_start": 0,
                "trim_end": None,
                "is_hidden": False,
                "is_draft": False,
                "creador": professor,
            },
        )
        assignment.enrolled_students.add(student)
        Popup.objects.update_or_create(
            recurso=resource,
            title="Pausa de aprendizaje",
            defaults={
                "message": "Revisa los puntos clave de este contenido.",
                "timestamp": 5,
                "pause_video": False,
                "dismiss_after": 8,
                "x": 72,
                "y": 58,
            },
        )
        Favorito.objects.get_or_create(usuario=student, recurso=resource)
        if not HistorialEntrada.objects.filter(
            usuario=student,
            recurso=resource,
        ).exists():
            HistorialEntrada.objects.create(usuario=student, recurso=resource)

        self.stdout.write(
            self.style.SUCCESS(
                "Datos de demostracion listos para "
                f"alumno {student.email} y profesor {professor.email}."
            )
        )

    def get_demo_user(
        self,
        *,
        email_variable,
        password_variable,
        default_email,
        role,
        first_name,
    ):
        email = os.environ.get(email_variable, default_email).strip()
        try:
            validate_email(email)
        except ValidationError as error:
            raise CommandError(f"{email_variable} no contiene un correo válido.") from error

        existing_user = User.objects.filter(email__iexact=email).first()
        if existing_user:
            if existing_user.role != role:
                raise CommandError(
                    f"La cuenta {email} ya existe con un rol diferente."
                )
            if not existing_user.is_active:
                raise CommandError(f"La cuenta {email} está desactivada.")
            return existing_user

        password = os.environ.get(password_variable)
        if not password:
            raise CommandError(
                f"Define {password_variable} en el entorno para crear {email}."
            )

        user = User(email=email, role=role, first_name=first_name)
        try:
            validate_password(password, user)
        except ValidationError as error:
            messages = " ".join(error.messages)
            raise CommandError(
                f"{password_variable} no cumple las reglas de contraseña: {messages}"
            ) from error

        user.set_password(password)
        user.save()
        return user
