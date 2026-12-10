from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("contenido", "0003_unidad"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.AddField(
            model_name="asignatura",
            name="assigned_professors",
            field=models.ManyToManyField(
                blank=True,
                limit_choices_to={"role__in": ("profesor", "profesor_area")},
                related_name="asignaturas_asignadas",
                to=settings.AUTH_USER_MODEL,
                verbose_name="profesores asignados",
            ),
        ),
    ]
