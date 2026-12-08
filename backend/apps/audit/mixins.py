"""Writing audit rows from views. Field values are never stored, only field names."""
from typing import Any

from django.db.models import Model
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.serializers import BaseSerializer

from apps.core.permissions import resolve_patient
from apps.core.utils import client_ip

from .models import AuditLog

# "private": doctor_private_notes never appears in the log, not even as a field name (audit P-06).
SENSITIVE_WORDS = ("password", "token", "secret", "access", "refresh", "csrf", "private")


def is_sensitive(key: str) -> bool:
    lowered = key.lower()
    return any(word in lowered for word in SENSITIVE_WORDS)


def scrub(value: Any) -> Any:
    """Remove sensitive keys (anything mentioning password/token/...) from details, recursively."""
    if isinstance(value, dict):
        return {k: scrub(v) for k, v in value.items() if not is_sensitive(str(k))}
    if isinstance(value, list):
        return [scrub(v) for v in value if not (isinstance(v, str) and is_sensitive(v))]
    return value


def log_action(
    request: Request,
    action: str,
    *,
    instance: Model | None = None,
    patient: Any = None,
    user: Any = None,
    details: dict[str, Any] | None = None,
) -> AuditLog:
    """Create one AuditLog row for the current request."""
    actor = user if user is not None else (request.user if request.user.is_authenticated else None)
    return AuditLog.objects.create(
        user=actor,
        action=action,
        model_name=instance._meta.label if instance is not None else "",
        object_id=str(instance.pk) if instance is not None and instance.pk is not None else "",
        patient=patient,
        ip_address=client_ip(request),
        user_agent=request.META.get("HTTP_USER_AGENT", "")[:500],
        details=scrub(details or {}),
    )


class AuditedViewSetMixin:
    """Logs CREATE/UPDATE/DELETE on writes, and VIEW on retrieve when `audit_view` is True.

    Views override get_create_kwargs() to pass extra values to serializer.save() on create.
    """

    audit_view: bool = False
    request: Request

    def get_audit_patient(self, obj: Model) -> Any:
        return resolve_patient(obj)

    def get_create_kwargs(self) -> dict[str, Any]:
        return {}

    def get_update_kwargs(self) -> dict[str, Any]:
        return {}

    def retrieve(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        instance = self.get_object()  # type: ignore[attr-defined]
        self.on_retrieve(instance)
        serializer = self.get_serializer(instance)  # type: ignore[attr-defined]
        if self.audit_view:
            log_action(request, AuditLog.Action.VIEW, instance=instance, patient=self.get_audit_patient(instance))
        return Response(serializer.data)

    def on_retrieve(self, instance: Model) -> None:
        """Hook for side effects when a record is opened (e.g. starting a draft visit)."""

    def perform_create(self, serializer: BaseSerializer[Any]) -> None:
        instance = serializer.save(**self.get_create_kwargs())
        log_action(self.request, AuditLog.Action.CREATE, instance=instance, patient=self.get_audit_patient(instance))

    def perform_update(self, serializer: BaseSerializer[Any]) -> None:
        adding = serializer.instance is None or serializer.instance._state.adding
        changed = sorted(k for k in getattr(serializer, "validated_data", {}) if not is_sensitive(k))
        instance = serializer.save(**self.get_update_kwargs())
        action = AuditLog.Action.CREATE if adding else AuditLog.Action.UPDATE
        log_action(self.request, action, instance=instance, patient=self.get_audit_patient(instance),
                   details={"fields": changed})

    def perform_destroy(self, instance: Model) -> None:
        # Log first: after deletion the row (and possibly the patient link) no longer exists.
        log_action(self.request, AuditLog.Action.DELETE, instance=instance, patient=self.get_audit_patient(instance))
        instance.delete()
