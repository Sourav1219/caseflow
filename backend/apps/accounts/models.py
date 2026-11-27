"""Custom user model."""
from django.contrib.auth.models import AbstractUser
from django.db import models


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
