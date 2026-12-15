"""Modelos para recursos audiovisuales, documentos y comentarios."""

from django.conf import settings
from django.db import models

from contenido.models import Unidad


class Recurso(models.Model):
    """Recurso educativo dentro de una unidad de una asignatura."""

    unidad = models.ForeignKey(
        Unidad,
        on_delete=models.CASCADE,
        related_name="recursos",
        verbose_name="unidad",
    )
    title = models.CharField("título", max_length=200)
    description = models.TextField("descripción", blank=True)
    video_file = models.FileField(
        "archivo de video",
        upload_to="videos/%Y/%m/",
        blank=True,
    )
    video_url = models.URLField("URL externa del video", blank=True)
    trim_start = models.FloatField("inicio de reproducción", default=0.0)
    trim_end = models.FloatField("fin de reproducción", blank=True, null=True)
    is_hidden = models.BooleanField("oculto a estudiantes", default=False)
    is_draft = models.BooleanField("borrador", default=True)
    created_at = models.DateTimeField("fecha de creación", auto_now_add=True)
    creador = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="recursos_creados",
        verbose_name="creador",
    )

    class Meta:
        ordering = ("-created_at",)
        verbose_name = "recurso"
        verbose_name_plural = "recursos"

    def __str__(self):
        return self.title


class Documento(models.Model):
    """Documento de apoyo cargado o enlazado desde un recurso."""

    recurso = models.ForeignKey(
        Recurso,
        on_delete=models.CASCADE,
        related_name="materials",
        verbose_name="recurso",
    )
    title = models.CharField("título", max_length=200)
    format = models.CharField("formato", max_length=50, default="Documento")
    description = models.TextField("descripción", blank=True)
    archivo = models.FileField(
        "archivo adjunto",
        upload_to="documentos/%Y/%m/",
        blank=True,
    )
    url = models.URLField("enlace externo", blank=True)
    created_at = models.DateTimeField("fecha de creación", auto_now_add=True)

    class Meta:
        ordering = ("title",)
        verbose_name = "documento o material"
        verbose_name_plural = "documentos y materiales"

    def __str__(self):
        return f"{self.title} ({self.format})"


class Popup(models.Model):
    """Aviso temporizado asociado a un recurso audiovisual."""

    recurso = models.ForeignKey(
        Recurso,
        on_delete=models.CASCADE,
        related_name="popups",
        verbose_name="recurso",
    )
    title = models.CharField("título", max_length=200)
    message = models.TextField("mensaje")
    timestamp = models.FloatField("segundo de aparición")
    pause_video = models.BooleanField("pausa el video", default=False)
    dismiss_after = models.PositiveSmallIntegerField(
        "cierre automático después de (segundos)",
        blank=True,
        null=True,
    )
    x = models.FloatField("posición horizontal", default=72)
    y = models.FloatField("posición vertical", default=58)
    image = models.FileField(
        "foto adjunta",
        upload_to="popups/%Y/%m/",
        blank=True,
    )
    material = models.ForeignKey(
        Documento,
        on_delete=models.CASCADE,
        related_name="popups",
        blank=True,
        null=True,
        verbose_name="material asociado",
    )

    class Meta:
        ordering = ("timestamp", "id")
        verbose_name = "pop-up"
        verbose_name_plural = "pop-ups"

    def __str__(self):
        return f"{self.title} ({self.timestamp}s)"


class NavigationTargetProperties:
    """Metadatos de navegación compartidos por favoritos e historial."""

    @property
    def type(self):
        if self.asignatura_id is not None:
            return "asignatura"
        if self.unidad_id is not None:
            return "unidad"
        return "recurso"

    @property
    def target_id(self):
        if self.asignatura_id is not None:
            return self.asignatura_id
        if self.unidad_id is not None:
            return self.unidad_id
        return self.recurso_id

    @property
    def assignment(self):
        if self.asignatura_id is not None:
            return self.asignatura
        if self.unidad_id is not None:
            return self.unidad.asignatura
        return self.recurso.unidad.asignatura

    @property
    def assignment_id(self):
        return self.assignment.pk

    @property
    def assignment_title(self):
        return self.assignment.title

    @property
    def title(self):
        if self.asignatura_id is not None:
            return self.asignatura.title
        if self.unidad_id is not None:
            return self.unidad.name
        return self.recurso.title

    @property
    def href(self):
        if self.asignatura_id is not None:
            return f"/profesor/asignaturas/{self.asignatura_id}"
        if self.unidad_id is not None:
            return (
                f"/profesor/asignaturas/{self.unidad.asignatura_id}"
                f"#unit-{self.unidad_id}"
            )
        return (
            f"/profesor/asignaturas/{self.recurso.unidad.asignatura_id}"
            f"/recursos/{self.recurso_id}"
        )

    @property
    def key(self):
        if self.asignatura_id is not None:
            return f"asignatura:{self.asignatura_id}"
        if self.unidad_id is not None:
            return f"unidad:{self.assignment_id}:{self.unidad_id}"
        return f"recurso:{self.assignment_id}:{self.recurso_id}"


class Favorito(NavigationTargetProperties, models.Model):
    """Referencia guardada por una persona a contenido educativo."""

    usuario = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="favoritos",
        verbose_name="usuario",
    )
    asignatura = models.ForeignKey(
        "contenido.Asignatura",
        on_delete=models.CASCADE,
        related_name="favoritos",
        blank=True,
        null=True,
        verbose_name="asignatura",
    )
    unidad = models.ForeignKey(
        "contenido.Unidad",
        on_delete=models.CASCADE,
        related_name="favoritos",
        blank=True,
        null=True,
        verbose_name="unidad",
    )
    recurso = models.ForeignKey(
        "recursos.Recurso",
        on_delete=models.CASCADE,
        related_name="favoritos",
        blank=True,
        null=True,
        verbose_name="recurso",
    )
    saved_at = models.DateTimeField("fecha guardado", auto_now_add=True)

    class Meta:
        ordering = ("-saved_at", "id")
        constraints = (
            models.UniqueConstraint(
                fields=("usuario", "asignatura"),
                name="uniq_fav_user_assignment",
            ),
            models.UniqueConstraint(
                fields=("usuario", "unidad"),
                name="uniq_fav_user_unit",
            ),
            models.UniqueConstraint(
                fields=("usuario", "recurso"),
                name="uniq_fav_user_resource",
            ),
        )
        verbose_name = "favorito"
        verbose_name_plural = "favoritos"

    def __str__(self):
        return f"{self.usuario}: {self.title}"


class HistorialEntrada(NavigationTargetProperties, models.Model):
    """Una visita de usuario a una asignatura, unidad o recurso."""

    usuario = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="entradas_historial",
        verbose_name="usuario",
    )
    asignatura = models.ForeignKey(
        "contenido.Asignatura",
        on_delete=models.CASCADE,
        related_name="visitas_historial",
        blank=True,
        null=True,
        verbose_name="asignatura",
    )
    unidad = models.ForeignKey(
        "contenido.Unidad",
        on_delete=models.CASCADE,
        related_name="visitas_historial",
        blank=True,
        null=True,
        verbose_name="unidad",
    )
    recurso = models.ForeignKey(
        "recursos.Recurso",
        on_delete=models.CASCADE,
        related_name="visitas_historial",
        blank=True,
        null=True,
        verbose_name="recurso",
    )
    visited_at = models.DateTimeField("fecha de visita", auto_now_add=True)

    class Meta:
        ordering = ("-visited_at", "-id")
        verbose_name = "entrada del historial"
        verbose_name_plural = "entradas del historial"

    def __str__(self):
        return f"{self.usuario}: {self.title}"


class Comentario(models.Model):
    """Comentario de un usuario sobre un recurso, con respuestas opcionales."""

    recurso = models.ForeignKey(
        Recurso,
        on_delete=models.CASCADE,
        related_name="comments",
        verbose_name="recurso",
    )
    autor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="comentarios",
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
        verbose_name = "comentario"
        verbose_name_plural = "comentarios"

    def __str__(self):
        return f"Comentario de {self.autor} en {self.recurso}"
