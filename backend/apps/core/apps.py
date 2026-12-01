from django.apps import AppConfig


class CoreConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.core"
    label = "core"

    def ready(self):
        # Toute modification d'un contenu public périme le cache des pages publiques.
        from django.apps import apps
        from django.db.models.signals import m2m_changed, post_delete, post_save

        from .cache import bump_content_version
        for label in ("catalog", "blog", "trainings", "core"):
            for model in apps.get_app_config(label).get_models():
                if model.__name__ in ("AuditLog", "StoredFile"):
                    continue
                post_save.connect(bump_content_version, sender=model, dispatch_uid=f"cv-save-{label}-{model.__name__}")
                post_delete.connect(bump_content_version, sender=model, dispatch_uid=f"cv-del-{label}-{model.__name__}")
        m2m_changed.connect(bump_content_version, dispatch_uid="cv-m2m")
