"""Keeps appointments and their visits in step.

Called from the API views (not from model.save), so seed data and the Django admin stay predictable.
"""
from typing import Any

from django.contrib.auth.models import AbstractBaseUser
from django.db import transaction
from django.utils import timezone

from apps.appointments.models import Appointment
from apps.patients.models import Patient

from .models import Visit, Vitals

VITAL_FIELDS = ("bp_systolic", "bp_diastolic", "pulse", "temperature_c", "respiratory_rate", "spo2",
                "weight_kg", "height_cm")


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
def start_visit(patient: Patient, doctor: AbstractBaseUser) -> tuple[Visit, bool]:
    """The doctor's draft for this patient today (e.g. made at check-in), or a new one. Idempotent:
    the patient row is locked, so two quick clicks can't create two drafts. Returns (visit, created)."""
    Patient.objects.select_for_update().filter(pk=patient.pk).first()
    existing = (
        Visit.objects.filter(patient=patient, doctor=doctor, status=Visit.Status.DRAFT,
                             created_at__date=timezone.localdate())
        .order_by("-created_at")
        .first()
    )
    if existing:
        return start_consultation(existing), False
    previous = (
        Visit.objects.filter(patient=patient, status=Visit.Status.COMPLETED).order_by("-completed_at").first()
    )
    visit = Visit.objects.create(
        patient=patient,
        doctor=doctor,
        visit_type=Visit.VisitType.FOLLOW_UP if previous else Visit.VisitType.NEW,
        previous_visit=previous,
        status=Visit.Status.DRAFT,
    )
    return start_consultation(visit), True


def missing_for_completion(visit: Visit) -> list[dict[str, Any]]:
    """What still has to be recorded before the visit can be completed (empty list = ready).
    Each item: {"section": key, "step": wizard step number, "message": text}."""
    missing: list[dict[str, Any]] = []
    vitals = Vitals.objects.filter(visit=visit).first()
    if vitals is None or all(getattr(vitals, name) is None for name in VITAL_FIELDS):
        missing.append({"section": "vitals", "step": 1, "message": "Record at least one vital sign."})
    if not visit.chief_complaints.exists():
        missing.append({"section": "chief_complaints", "step": 2, "message": "Add at least one chief complaint."})
    if not visit.diagnoses.exists():
        missing.append({"section": "diagnoses", "step": 7, "message": "Add at least one diagnosis."})
    return missing


def steps_done(visit: Visit) -> list[int]:
    """Wizard steps (1-7) that already hold data; used by the Drafts list. Expects the one-to-one
    sections select_related and the lists prefetched."""

    def section(name: str) -> Any:
        try:
            return getattr(visit, name)
        except Exception:  # RelatedObjectDoesNotExist
            return None

    vitals = section("vitals")
    ros = section("review_of_systems")
    done = {
        1: vitals is not None and any(getattr(vitals, name) is not None for name in VITAL_FIELDS),
        2: bool(visit.chief_complaints.all()),
        3: section("present_illness") is not None,
        4: visit.history_reviewed_at is not None,
        5: ros is not None and any(entry.get("positives") or entry.get("negatives") for entry in ros.data.values()),
        6: section("examination") is not None,
        7: bool(visit.diagnoses.all()),
    }
    return [step for step, ok in done.items() if ok]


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
