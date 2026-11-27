"""Clinic settings serializer (runs the model's clean())."""
from typing import Any

from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .models import ClinicSettings


class ClinicSettingsSerializer(serializers.ModelSerializer[ClinicSettings]):
    """The single clinic settings row."""

    class Meta:
        model = ClinicSettings
        fields = ["name", "tagline", "address", "phone", "email", "logo", "working_days", "open_time",
                  "close_time", "slot_minutes", "updated_at"]
        read_only_fields = ["updated_at"]

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        probe = ClinicSettings(**{
            f.name: getattr(self.instance, f.name) for f in ClinicSettings._meta.concrete_fields
        }) if self.instance else ClinicSettings()
        for key, value in attrs.items():
            setattr(probe, key, value)
        try:
            probe.clean()
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.message_dict) from exc
        return attrs
