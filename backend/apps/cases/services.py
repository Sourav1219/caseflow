"""Keeps appointments and their visits in step.

Called from the API views (not from model.save), so seed data and the Django admin stay predictable.
"""
from django.db import transaction
from django.utils import timezone

from apps.appointments.models import Appointment

from .models import Visit


def get_visit(appointment: Appointment) -> Visit | None:
    return Visit.objects.filter(appointment=appointment).first()


def ensure_draft_visit(appointment: Appointment) -> Visit:
    """Create the DRAFT visit for a checked-in appointment (once). started_at stays empty until the
    doctor actually starts, so waiting time isn't counted as consultation time."""
    existing = get_visit(appointment)
    if existing:
        return existing
    previous = (
        Visit.objects.filter(patient_id=appointment.patient_id, status=Visit.Status.COMPLETED)
        .order_by("-completed_at")
        .first()
    )
    return Visit.objects.create(
        patient_id=appointment.patient_id,
        doctor_id=appointment.doctor_id,
        appointment=appointment,
        visit_type=Visit.VisitType.FOLLOW_UP if previous else Visit.VisitType.NEW,
        previous_visit=previous,
        status=Visit.Status.DRAFT,
        started_at=None,
    )


def start_consultation(visit: Visit) -> Visit:
    """Stamp started_at the first time the consultation begins; move the appointment along."""
    if visit.status != Visit.Status.DRAFT:
        return visit
    if visit.started_at is None:
        visit.started_at = timezone.now()
        visit.save(update_fields=["started_at", "updated_at"])
    appointment = visit.appointment
    if appointment and appointment.status in (
        Appointment.Status.REQUESTED, Appointment.Status.CONFIRMED, Appointment.Status.CHECKED_IN
    ):
        appointment.status = Appointment.Status.IN_CONSULTATION
        appointment.save()
    return visit


def discard_empty_draft(appointment: Appointment) -> bool:
    """Delete the appointment's draft visit if nothing but vitals was recorded. Returns True if deleted."""
    visit = get_visit(appointment)
    if visit and visit.status == Visit.Status.DRAFT and not visit.has_clinical_data():
        visit.delete()
        return True
    return False


@transaction.atomic
def apply_appointment_status(appointment: Appointment, previous_status: str | None) -> None:
    """Side effects of an appointment's status change (call after saving the appointment)."""
    status = appointment.status
    if status == previous_status:
        return
    if status == Appointment.Status.CHECKED_IN:
        ensure_draft_visit(appointment)
    elif status == Appointment.Status.IN_CONSULTATION:
        start_consultation(ensure_draft_visit(appointment))
    elif status in (Appointment.Status.CANCELLED, Appointment.Status.NO_SHOW):
        discard_empty_draft(appointment)


@transaction.atomic
def complete_visit(visit: Visit) -> Visit:
    """Mark the visit COMPLETED (read-only from now on) and complete its appointment."""
    now = timezone.now()
    visit.status = Visit.Status.COMPLETED
    visit.started_at = visit.started_at or now
    visit.completed_at = now
    visit.save(update_fields=["status", "started_at", "completed_at", "updated_at"])
    if visit.appointment and visit.appointment.status != Appointment.Status.COMPLETED:
        visit.appointment.status = Appointment.Status.COMPLETED
        visit.appointment.save()
    return visit
