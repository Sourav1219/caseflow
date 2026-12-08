"""Drug catalogue, prescriptions and reusable prescription templates."""
from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models

from apps.cases.models import Visit
from apps.core.models import TimeStampedModel
from apps.core.validators import TEXT_MAX


class Drug(TimeStampedModel):
    class Form(models.TextChoices):
        TABLET = "TABLET", "Tablet"
        CAPSULE = "CAPSULE", "Capsule"
        SYRUP = "SYRUP", "Syrup"
        INJECTION = "INJECTION", "Injection"
        OINTMENT = "OINTMENT", "Ointment"
        DROPS = "DROPS", "Drops"
        OTHER = "OTHER", "Other"

    name = models.CharField(max_length=150)
    generic_name = models.CharField(max_length=150, blank=True)
    form = models.CharField(max_length=10, choices=Form.choices, default=Form.TABLET)
    strength = models.CharField(max_length=60, blank=True)

    class Meta:
        ordering = ["name", "strength"]
        constraints = [models.UniqueConstraint(fields=["name", "form", "strength"], name="uniq_drug")]
        indexes = [models.Index(fields=["generic_name"], name="drug_generic_idx")]

    def __str__(self) -> str:
        return f"{self.name} {self.strength} ({self.get_form_display()})".replace("  ", " ")


class Prescription(TimeStampedModel):
    visit = models.OneToOneField(Visit, on_delete=models.CASCADE, related_name="prescription")
    notes = models.TextField(blank=True, max_length=TEXT_MAX)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="prescriptions_created",
    )

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"Prescription for {self.visit}"


class PrescriptionItem(TimeStampedModel):
    """One medicine line. drug is optional; drug_name keeps the text even if the catalogue changes."""

    class Timing(models.TextChoices):
        BEFORE_FOOD = "BEFORE_FOOD", "Before food"
        AFTER_FOOD = "AFTER_FOOD", "After food"
        ANY = "ANY", "Any time"

    prescription = models.ForeignKey(Prescription, on_delete=models.CASCADE, related_name="items")
    drug = models.ForeignKey(Drug, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    drug_name = models.CharField(max_length=200, blank=True)
    dose = models.CharField(max_length=60, blank=True, help_text="e.g. 1 tablet, 5 ml")
    frequency = models.CharField(max_length=20, blank=True, help_text="morning-afternoon-night, e.g. 1-0-1")
    timing = models.CharField(max_length=12, choices=Timing.choices, default=Timing.AFTER_FOOD)
    duration_days = models.PositiveSmallIntegerField(null=True, blank=True)
    instructions = models.CharField(max_length=255, blank=True)
    order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["prescription", "order"]

    def clean(self) -> None:
        """Either a catalogue drug or a typed drug name is required."""
        if not self.drug_id and not self.drug_name.strip():
            raise ValidationError("Choose a drug or type a drug name.")

    def save(self, *args: object, **kwargs: object) -> None:
        """Copy the catalogue name into drug_name so the prescription text never changes later."""
        if self.drug_id and not self.drug_name:
            self.drug_name = str(self.drug)
        super().save(*args, **kwargs)  # type: ignore[arg-type]

    def __str__(self) -> str:
        return f"{self.drug_name} {self.frequency}".strip()


class PrescriptionTemplate(TimeStampedModel):
    """A doctor's saved set of items, e.g. "Viral fever adult". items mirrors PrescriptionItem fields."""

    doctor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="prescription_templates",
        limit_choices_to={"role": "DOCTOR"},
    )
    name = models.CharField(max_length=120)
    items = models.JSONField(default=list, blank=True)

    class Meta:
        ordering = ["doctor", "name"]
        constraints = [models.UniqueConstraint(fields=["doctor", "name"], name="uniq_template_per_doctor")]

    def clean(self) -> None:
        """items must be a list of objects with a drug_name."""
        if not isinstance(self.items, list) or any(
            not isinstance(i, dict) or not i.get("drug_name") for i in self.items
        ):
            raise ValidationError({"items": "Use a list of objects, each with at least drug_name."})

    def __str__(self) -> str:
        return f"{self.name} ({self.doctor})"
