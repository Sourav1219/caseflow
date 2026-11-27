"""Core app config."""
from django.apps import AppConfig


class CoreConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.core"

    def ready(self) -> None:
        """Register the drf-spectacular cookie-auth extension."""
        from . import schema  # noqa: F401
