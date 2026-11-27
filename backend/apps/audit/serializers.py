"""Audit log serializer (read-only)."""
from rest_framework import serializers

from .models import AuditLog


class AuditLogSerializer(serializers.ModelSerializer[AuditLog]):
    """One audit row with readable user and patient labels."""

    username = serializers.CharField(source="user.username", read_only=True, default=None)
    patient_code = serializers.CharField(source="patient.patient_id", read_only=True, default=None)

    class Meta:
        model = AuditLog
        fields = ["id", "timestamp", "user", "username", "action", "model_name", "object_id", "patient",
                  "patient_code", "ip_address", "user_agent", "details"]
        read_only_fields = fields
