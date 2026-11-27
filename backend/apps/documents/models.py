"""Files attached to a patient (lab reports, scans, old prescriptions)."""
from django.conf import settings
from django.db import models

from apps.cases.models import Visit
from apps.core.models import TimeStampedModel
from apps.patients.models import Patient


def document_path(instance: "PatientDocument", filename: str) -> str:
    """Store each patient's documents in their own folder."""
    return f"patients/{instance.patient.patient_id}/documents/{filename}"


class PatientDocument(TimeStampedModel):
    class Category(models.TextChoices):
        LAB = "LAB", "Lab report"
        IMAGING = "IMAGING", "Imaging"
        PRESCRIPTION = "PRESCRIPTION", "Prescription"
        OTHER = "OTHER", "Other"

    patient = models.ForeignKey(Patient, on_delete=models.PROTECT, related_name="documents")
    visit = models.ForeignKey(Visit, on_delete=models.SET_NULL, null=True, blank=True, related_name="documents")
    file = models.FileField(upload_to=document_path)
    title = models.CharField(max_length=150)
    category = models.CharField(max_length=15, choices=Category.choices, default=Category.OTHER)
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="documents_uploaded",
    )
    uploaded_by_patient = models.BooleanField(default=False)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.title} ({self.patient.patient_id})"
