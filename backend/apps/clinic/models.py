"""Clinic-wide settings (a single row)."""
import datetime

from django.core.exceptions import ValidationError
from django.db import models

from apps.core.models import TimeStampedModel
from apps.core.validators import ADDRESS_MAX


# Appointment lengths the settings page offers (minutes).
SLOT_CHOICES = (5, 10, 15, 20, 30, 45, 60)


def default_working_days() -> list[int]:
    """Monday to Saturday (Python weekday numbers: 0 = Monday ... 6 = Sunday)."""
    return [0, 1, 2, 3, 4, 5]


class ClinicSettings(TimeStampedModel):
    """Singleton: there is always at most one row, with pk=1. Use ClinicSettings.load()."""

    name = models.CharField(max_length=150, default="CaseFlow Clinic")
    tagline = models.CharField(max_length=200, blank=True)
    address = models.TextField(blank=True, max_length=ADDRESS_MAX)
    phone = models.CharField(max_length=20, blank=True)
    email = models.EmailField(blank=True)
    logo = models.ImageField(upload_to="clinic/", blank=True)
    working_days = models.JSONField(
        default=default_working_days, help_text="Weekday numbers, 0 = Monday ... 6 = Sunday."
    )
    open_time = models.TimeField(default=datetime.time(9, 0))
    close_time = models.TimeField(default=datetime.time(20, 0))
    slot_minutes = models.PositiveSmallIntegerField(default=15)

    class Meta:
        verbose_name = "clinic settings"
        verbose_name_plural = "clinic settings"
        constraints = [models.CheckConstraint(condition=models.Q(pk=1), name="clinic_settings_singleton")]

    def save(self, *args: object, **kwargs: object) -> None:
        """Always write to row 1, so a second instance overwrites instead of adding a row."""
        self.pk = 1
        if self._state.adding:
            # A fresh instance replacing the existing row keeps that row's original created_at.
            existing = type(self).objects.filter(pk=1).values_list("created_at", flat=True).first()
            if existing is not None:
                self.created_at = existing
                self._state.adding = False
        super().save(*args, **kwargs)  # type: ignore[arg-type]

    def delete(self, *args: object, **kwargs: object) -> tuple[int, dict[str, int]]:
        """Clinic settings can be edited but never deleted."""
        raise ValidationError("Clinic settings cannot be deleted.")

    @classmethod
    def load(cls) -> "ClinicSettings":
        """Return the settings row, creating it with defaults if missing."""
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj

    def clean(self) -> None:
        """Validate working days, hours and slot length."""
        days = self.working_days
        if not isinstance(days, list) or any(not isinstance(d, int) or not 0 <= d <= 6 for d in days):
            raise ValidationError({"working_days": "Use a list of weekday numbers from 0 (Mon) to 6 (Sun)."})
        if not days:
            raise ValidationError({"working_days": "Choose at least one opening day."})
        if len(set(days)) != len(days):
            raise ValidationError({"working_days": "Each day can be listed once."})
        if self.open_time and self.close_time and self.open_time >= self.close_time:
            raise ValidationError({"close_time": "Closing time must be after opening time."})
        if self.slot_minutes not in SLOT_CHOICES:
            choices = ", ".join(str(m) for m in SLOT_CHOICES)
            raise ValidationError({"slot_minutes": f"Choose one of {choices} minutes."})

    def __str__(self) -> str:
        return self.name
