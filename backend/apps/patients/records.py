"""Archiving, restoring and permanently deleting patient records (admin only).

Medical records must be kept (Indian rules ask for at least three years), so a patient with any visit
or uploaded document can only be archived. Permanent deletion is for records that never held medical
data, such as a duplicate registration.
"""
from typing import Any

from django.db import transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.accounts.tokens import blacklist_all_tokens
from apps.appointments.models import Appointment
from apps.cases.models import Visit
from apps.core.exceptions import Conflict
from apps.documents.models import PatientDocument

from .models import Patient

# Bookings that haven't started yet; archiving cancels the ones from today on.
UPCOMING_STATUSES = (Appointment.Status.REQUESTED, Appointment.Status.CONFIRMED)

HAS_RECORDS_MESSAGE = (
    "This patient has medical records (visits or documents), which must be kept. Archive the patient instead."
)


def has_medical_records(patient: Patient) -> bool:
    """Any visit (even a draft) or uploaded document."""
    return (
        Visit.objects.filter(patient=patient).exists()
        or PatientDocument.objects.filter(patient=patient).exists()
    )


@transaction.atomic
def archive_patient(patient: Patient, by: User) -> int:
    """Hide the record, switch off the portal login and cancel upcoming bookings. Returns how many
    bookings were cancelled."""
    if patient.is_archived:
        raise Conflict("This patient is already archived.")
    patient.archived_at = timezone.now()
    patient.archived_by = by
    patient.save(update_fields=["archived_at", "archived_by", "updated_at"])
    cancelled = Appointment.objects.filter(
        patient=patient, date__gte=timezone.localdate(), status__in=UPCOMING_STATUSES
    ).update(status=Appointment.Status.CANCELLED, updated_at=timezone.now())
    if patient.user is not None:
        patient.user.is_active = False
        patient.user.save(update_fields=["is_active"])
        blacklist_all_tokens(patient.user)
    return cancelled


@transaction.atomic
def restore_patient(patient: Patient) -> None:
    """Bring an archived record back and switch the portal login on again."""
    if not patient.is_archived:
        raise Conflict("This patient isn't archived.")
    patient.archived_at = None
    patient.archived_by = None
    patient.save(update_fields=["archived_at", "archived_by", "updated_at"])
    if patient.user is not None:
        patient.user.is_active = True
        patient.user.save(update_fields=["is_active"])


@transaction.atomic
def delete_patient(patient: Patient) -> dict[str, Any]:
    """Delete a record that holds no medical data, with its bookings and portal login. Returns what
    the audit log keeps about it (the patient ID only, no name)."""
    if has_medical_records(patient):
        raise Conflict(HAS_RECORDS_MESSAGE)
    summary = {"patient_id": patient.patient_id, "appointments": patient.appointments.count()}
    patient.appointments.all().delete()
    user = patient.user
    if patient.photo:
        patient.photo.delete(save=False)
    patient.delete()  # history rows (allergies, conditions ...) go with it
    if user is not None:
        user.delete()
    return summary
