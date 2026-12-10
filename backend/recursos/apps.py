from django.apps import AppConfig


class RecursosConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'recursos'

    def ready(self):
        from config.file_cleanup import register_file_cleanup
        from .models import Documento, Recurso

        register_file_cleanup(Recurso, "video_file")
        register_file_cleanup(Documento, "archivo")
