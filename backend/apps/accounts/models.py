"""Custom user model and doctor profile."""
from django.contrib.auth.models import AbstractUser
from django.core.exceptions import ValidationError
from django.db import models

from apps.core.models import TimeStampedModel


class User(AbstractUser):
    """Application user with a clinic role."""

    class Role(models.TextChoices):
        ADMIN = "ADMIN", "Admin"
        DOCTOR = "DOCTOR", "Doctor"
        RECEPTIONIST = "RECEPTIONIST", "Receptionist"
        PATIENT = "PATIENT", "Patient"

    role: "models.CharField[str, str]" = models.CharField(
        max_length=20, choices=Role.choices, default=Role.PATIENT
    )
    phone = models.CharField(max_length=20, blank=True)
    must_change_password = models.BooleanField(default=False)

    def save(self, *args: object, **kwargs: object) -> None:
        """Superusers are always admins."""
        if self.is_superuser:
            self.role = self.Role.ADMIN
        super().save(*args, **kwargs)  # type: ignore[arg-type]

    def __str__(self) -> str:
        return f"{self.username} ({self.role})"


class DoctorProfile(TimeStampedModel):
    """Professional details shown on prescriptions for a DOCTOR user."""

    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name="doctor_profile",
        limit_choices_to={"role": User.Role.DOCTOR},
    )
    qualification = models.CharField(max_length=200, help_text="e.g. MBBS, MD (General Medicine)")
    specialization = models.CharField(max_length=120, blank=True)
    registration_number = models.CharField(max_length=50, unique=True)
    signature = models.ImageField(upload_to="doctors/signatures/", blank=True)

    class Meta:
        ordering = ["user__first_name", "user__last_name"]

    def clean(self) -> None:
        """Only DOCTOR users can have a doctor profile."""
        if self.user_id and self.user.role != User.Role.DOCTOR:
            raise ValidationError({"user": "Doctor profiles can only belong to users with role DOCTOR."})

    def __str__(self) -> str:
        return f"Dr. {self.user.get_full_name() or self.user.username}"
