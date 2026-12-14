"""Modelos de asignaturas de la videoteca."""

from django.conf import settings
from django.db import models


class Asignatura(models.Model):
    """Asignatura educativa con un profesor propietario y alumnos inscritos."""

    title = models.CharField("título", max_length=200)
    description = models.TextField("descripción", blank=True)
    cover_url = models.URLField("URL de portada", blank=True)
    cover_file = models.FileField(
        "archivo de portada",
        upload_to="portadas/%Y/%m/",
        blank=True,
    )
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="asignaturas_creadas",
        verbose_name="profesor propietario",
    )
    assigned_professors = models.ManyToManyField(
        settings.AUTH_USER_MODEL,
        blank=True,
        related_name="asignaturas_asignadas",
        limit_choices_to={"role__in": ("profesor", "profesor_area")},
        verbose_name="profesores asignados",
    )
    enrolled_students = models.ManyToManyField(
        settings.AUTH_USER_MODEL,
        blank=True,
        related_name="asignaturas_inscritas",
        verbose_name="alumnos inscritos",
        limit_choices_to={"role": "alumno"},
    )
    published = models.BooleanField("publicada", default=True)
    created_at = models.DateTimeField("fecha de creación", auto_now_add=True)
    updated_at = models.DateTimeField("última actualización", auto_now=True)

    CATEGORIAS = [
        ("categoria-1", "01 FUNDAMENTOS DE ENFERMERÍA"),
        ("categoria-2", "02 OBSTETRICIA"),
        ("categoria-3", "03 GINECOLOGÍA"),
        ("categoria-4", "04 NEONATOLOGÍA"),
        ("categoria-5", "05 SALUD SEXUAL Y REPRODUCTIVA"),
        ("categoria-6", "06 ATENCIÓN PRIMARIA Y SALUD FAMILIAR"),
        ("categoria-7", "07 CIENCIAS BIOMÉDICAS Y FARMACOLOGÍA"),
        ("categoria-8", "08 GESTIÓN, INVESTIGACIÓN Y EJERCICIO PROFESIONAL"),
    ]

    categoria = models.CharField(
        max_length=20,
        choices=CATEGORIAS,
        default="categoria-1",
    )

    class Meta:
        db_table = "contenido_assignment"
        ordering = ("title",)
        verbose_name = "asignatura"
        verbose_name_plural = "asignaturas"

    def __str__(self):
        return self.title


class Unidad(models.Model):
    """Sección ordenadora de los contenidos educativos de una asignatura."""

    asignatura = models.ForeignKey(
        Asignatura,
        on_delete=models.CASCADE,
        db_column="assignment_id",
        related_name="unidades",
        verbose_name="asignatura",
    )
    name = models.CharField("nombre", max_length=200)
    created_at = models.DateTimeField("fecha de creación", auto_now_add=True)
    updated_at = models.DateTimeField("última actualización", auto_now=True)

    class Meta:
        db_table = "contenido_unit"
        ordering = ("name",)
        verbose_name = "unidad"
        verbose_name_plural = "unidades"

    def __str__(self):
        return f"{self.asignatura}: {self.name}"


class ComentarioAsignatura(models.Model):
    """Comentario o respuesta asociada directamente a una asignatura."""

    asignatura = models.ForeignKey(
        Asignatura,
        on_delete=models.CASCADE,
        related_name="comentarios",
        verbose_name="asignatura",
    )
    autor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="comentarios_asignatura",
        verbose_name="autor",
    )
    text = models.TextField("contenido del comentario")
    respuesta_a = models.ForeignKey(
        "self",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="respuestas",
        verbose_name="comentario respondido",
    )
    created_at = models.DateTimeField("fecha de creación", auto_now_add=True)

    class Meta:
        ordering = ("created_at",)
        verbose_name = "comentario de asignatura"
        verbose_name_plural = "comentarios de asignatura"

    def __str__(self):
        return f"Comentario de {self.autor} en {self.asignatura}"
