"""Audit log serializer (read-only)."""
from typing import Any

from rest_framework import serializers

from .mixins import scrub
from .models import AuditLog


class AuditLogSerializer(serializers.ModelSerializer[AuditLog]):
    """One audit row with readable user and patient labels (the user's name and role, so the page can
    say "Dr. Mehta opened a patient record" rather than "dr_mehta VIEW patients.Patient")."""

    username = serializers.CharField(source="user.username", read_only=True, default=None)
    name = serializers.SerializerMethodField()
    last_name = serializers.CharField(source="user.last_name", read_only=True, default=None)
    role = serializers.CharField(source="user.role", read_only=True, default=None)
    patient_code = serializers.CharField(source="patient.patient_id", read_only=True, default=None)

    class Meta:
        model = AuditLog
        fields = ["id", "timestamp", "user", "username", "name", "last_name", "role", "action", "model_name",
                  "object_id", "patient", "patient_code", "ip_address", "user_agent", "details"]
        read_only_fields = fields

    def to_representation(self, instance: AuditLog) -> dict[str, Any]:
        """Scrubbed again on the way out, so entries written before a rule was added stay clean."""
        data = super().to_representation(instance)
        data["details"] = scrub(data["details"])
        return data

    def get_name(self, entry: AuditLog) -> str | None:
        """The user's full name (their username when they have none); null for system entries."""
        return (entry.user.get_full_name() or entry.user.username) if entry.user else None


class ActivityQuerySerializer(serializers.Serializer[Any]):
    hours = serializers.IntegerField(required=False, default=24, min_value=1, max_value=168)


class FlaggedEntrySerializer(serializers.Serializer[Any]):
    """One entry worth a look, with who did it (names only, no contact details)."""

    id = serializers.IntegerField()
    timestamp = serializers.DateTimeField()
    action = serializers.CharField()
    model_name = serializers.CharField()
    details = serializers.JSONField()
    patient_code = serializers.CharField(allow_null=True)
    user = serializers.IntegerField(allow_null=True)
    username = serializers.CharField(allow_null=True)
    name = serializers.CharField(allow_null=True)
    last_name = serializers.CharField(allow_null=True)
    role = serializers.CharField(allow_null=True)


class RoutineHourSerializer(serializers.Serializer[Any]):
    hour = serializers.DateTimeField()
    sessions = serializers.IntegerField(help_text="Sign-ins and sign-outs")
    opened = serializers.IntegerField(help_text="Records opened")
    changes = serializers.IntegerField(help_text="Everyday changes")


class RoutineTotalsSerializer(serializers.Serializer[Any]):
    people = serializers.IntegerField()
    sign_ins = serializers.IntegerField()
    opened = serializers.IntegerField()
    changes = serializers.IntegerField()


class ActivitySummarySerializer(serializers.Serializer[Any]):
    """Schema of GET /api/audit-logs/summary/ (built by summary.activity_summary)."""

    to = serializers.DateTimeField()
    hours = serializers.IntegerField()
    flagged = FlaggedEntrySerializer(many=True)
    flagged_total = serializers.IntegerField()
    routine = RoutineHourSerializer(many=True)
    totals = RoutineTotalsSerializer()

    def get_fields(self) -> dict[str, serializers.Field[Any, Any, Any, Any]]:
        fields = super().get_fields()
        fields["from"] = serializers.DateTimeField()  # "from" is a Python keyword
        return fields
