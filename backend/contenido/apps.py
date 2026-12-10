from django.apps import AppConfig


class ContenidoConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'contenido'

    def ready(self):
        from config.file_cleanup import register_file_cleanup
        from .models import Asignatura

        register_file_cleanup(Asignatura, "cover_file")
