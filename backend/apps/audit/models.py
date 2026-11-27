"""Append-only audit trail. Rows survive deletion of the user or patient they mention."""
from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.patients.models import Patient


class AuditLog(models.Model):
    """Who did what, to which record, when. Uses `timestamp` instead of created_at/updated_at,
    because log rows are never updated."""

    class Action(models.TextChoices):
        LOGIN = "LOGIN", "Login"
        LOGOUT = "LOGOUT", "Logout"
        VIEW = "VIEW", "View"
        CREATE = "CREATE", "Create"
        UPDATE = "UPDATE", "Update"
        DELETE = "DELETE", "Delete"
        EXPORT = "EXPORT", "Export"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="audit_logs"
    )
    action = models.CharField(max_length=10, choices=Action.choices)
    model_name = models.CharField(max_length=100, blank=True)
    object_id = models.CharField(max_length=64, blank=True)
    patient = models.ForeignKey(Patient, on_delete=models.SET_NULL, null=True, blank=True, related_name="audit_logs")
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.TextField(blank=True)
    details = models.JSONField(default=dict, blank=True)
    timestamp = models.DateTimeField(default=timezone.now, editable=False)

    class Meta:
        ordering = ["-timestamp"]
        indexes = [
            models.Index(fields=["patient", "timestamp"], name="audit_patient_time_idx"),
            models.Index(fields=["user", "timestamp"], name="audit_user_time_idx"),
        ]

    def __str__(self) -> str:
        who = self.user.username if self.user else "system"
        return f"{self.timestamp:%Y-%m-%d %H:%M} {who} {self.action} {self.model_name} {self.object_id}".strip()
