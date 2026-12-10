import logging

from botocore.exceptions import BotoCoreError, ClientError
from django.db import transaction
from django.db.models.signals import post_delete, post_save, pre_save

logger = logging.getLogger(__name__)


def register_file_cleanup(model, field_name):
    field = model._meta.get_field(field_name)

    def remember_previous_file(sender, instance, **kwargs):
        if not instance.pk:
            instance._previous_file_name = ""
            return
        instance._previous_file_name = (
            sender._default_manager.filter(pk=instance.pk)
            .values_list(field_name, flat=True)
            .first()
            or ""
        )

    def delete_after_commit(file_name):
        if not file_name:
            return

        def delete_file():
            try:
                field.storage.delete(file_name)
            except (BotoCoreError, ClientError, OSError):
                logger.exception("No se pudo eliminar el archivo almacenado %s.", file_name)

        transaction.on_commit(delete_file)

    def delete_replaced_file(sender, instance, **kwargs):
        previous_name = getattr(instance, "_previous_file_name", "")
        current_name = getattr(getattr(instance, field_name), "name", "")
        if previous_name and previous_name != current_name:
            delete_after_commit(previous_name)

    def delete_removed_file(sender, instance, **kwargs):
        delete_after_commit(getattr(getattr(instance, field_name), "name", ""))

    signal_id = f"file-cleanup-{model._meta.label_lower}-{field_name}"
    pre_save.connect(
        remember_previous_file,
        sender=model,
        dispatch_uid=f"{signal_id}-remember",
        weak=False,
    )
    post_save.connect(
        delete_replaced_file,
        sender=model,
        dispatch_uid=f"{signal_id}-replace",
        weak=False,
    )
    post_delete.connect(
        delete_removed_file,
        sender=model,
        dispatch_uid=f"{signal_id}-delete",
        weak=False,
    )
