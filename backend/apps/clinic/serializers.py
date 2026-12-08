"""Clinic settings serializer (runs the model's clean())."""
import calendar
from typing import Any

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Q
from django.urls import reverse
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.core import validators

from .models import ClinicSettings


MAX_LOGO_SIDE = 2000  # pixels; drawn about 2 cm wide on the prescription letterhead


class ClinicSettingsSerializer(serializers.ModelSerializer[ClinicSettings]):
    """The single clinic settings row. `logo` is upload-only (multipart; an empty value removes it);
    the image is read from `logo_url`, never from a /media/ address."""

    logo = serializers.ImageField(write_only=True, required=False, allow_null=True, allow_empty_file=False)
    logo_url = serializers.SerializerMethodField()

    class Meta:
        model = ClinicSettings
        fields = ["name", "tagline", "address", "phone", "email", "logo", "logo_url", "working_days",
                  "open_time", "close_time", "slot_minutes", "updated_at"]
        read_only_fields = ["updated_at"]
        extra_kwargs = {"phone": {"max_length": 30}}

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_logo_url(self, settings: ClinicSettings) -> str | None:
        if not settings.logo:
            return None
        version = int(settings.updated_at.timestamp()) if settings.updated_at else 0
        return f"{reverse('clinic-logo')}?v={version}"

    def validate_phone(self, value: str) -> str:
        """A mobile or a landline with its STD code (apps/core/validators.py)."""
        return validators.clinic_phone(value)

    def validate_email(self, value: str) -> str:
        return validators.email_address(value)

    def validate_logo(self, value: Any) -> Any:
        if value and value.size > 2 * 1024 * 1024:
            raise serializers.ValidationError("The logo can be at most 2 MB.")
        image = getattr(value, "image", None)  # set by Django's image check (Pillow, header only)
        if image is not None and max(image.size) > MAX_LOGO_SIDE:
            raise serializers.ValidationError(
                f"The logo can be at most {MAX_LOGO_SIDE} pixels on its longer side (it is printed small).")
        return value or ""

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
        if "open_time" in attrs or "close_time" in attrs:
            self.check_shifts_fit(probe, "close_time" if "close_time" in attrs else "open_time")
        return attrs

    @staticmethod
    def check_shifts_fit(probe: ClinicSettings, field: str) -> None:
        """New hours can't leave a doctor's shift outside them: their slots would stay bookable after
        closing (audit VAL-01). Says whose shift, so the admin knows what to change first."""
        from apps.appointments.models import DoctorSchedule  # appointments depends on clinic

        outside = (DoctorSchedule.objects.filter(weekday__in=probe.working_days)
                   .filter(Q(start_time__lt=probe.open_time) | Q(end_time__gt=probe.close_time))
                   .select_related("doctor").order_by("weekday", "start_time"))
        clashes = [f"Dr. {s.doctor.get_full_name() or s.doctor.username} on {calendar.day_name[s.weekday]} "
                   f"({s.start_time:%H:%M}-{s.end_time:%H:%M})" for s in outside[:3]]
        if clashes:
            more = outside.count() - len(clashes)
            listed = ", ".join(clashes) + (f" and {more} more" if more > 0 else "")
            raise serializers.ValidationError({field: (
                f"These shifts fall outside the new hours: {listed}. Change them on the Staff page first.")})
