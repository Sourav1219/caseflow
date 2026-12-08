"""Keeps appointments and their visits in step.

Called from the API views (not from model.save), so seed data and the Django admin stay predictable.
"""
from typing import Any

from django.contrib.auth.models import AbstractBaseUser
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers

from apps.appointments.models import Appointment
from apps.core.exceptions import Conflict
from apps.patients.models import Patient

from .models import ComplaintProgress, Visit, Vitals

VITAL_FIELDS = ("bp_systolic", "bp_diastolic", "pulse", "temperature_c", "respiratory_rate", "spo2",
                "weight_kg", "height_cm")


COMPLETED_MESSAGE = "This visit is completed and can no longer be edited."


def lock_visit(pk: int) -> Visit:
    """The visit, re-read with its row locked until the transaction ends (call inside one). Every
    write to a visit or its sections takes this lock first, so parallel saves run one after another.
    A visit completed in the meantime is refused (409)."""
    visit = Visit.objects.select_for_update().get(pk=pk)
    if visit.status == Visit.Status.COMPLETED:
        raise Conflict(COMPLETED_MESSAGE)
    return visit


def get_visit(appointment: Appointment) -> Visit | None:
    return Visit.objects.filter(appointment=appointment).first()


def ensure_draft_visit(appointment: Appointment) -> Visit:
    """Create the DRAFT visit for a checked-in appointment (once). started_at stays empty until the
    doctor actually starts, so waiting time isn't counted as consultation time. If the doctor already
    started a case for this patient today without the booking (Start case before check-in), that draft
    becomes the booking's visit instead of a second one."""
    existing = get_visit(appointment)
    if existing:
        return existing
    unlinked = (
        Visit.objects.filter(patient_id=appointment.patient_id, doctor_id=appointment.doctor_id,
                             status=Visit.Status.DRAFT, appointment__isnull=True,
                             created_at__date=appointment.date)
        .order_by("-created_at")
        .first()
    )
    if unlinked and appointment.date == timezone.localdate():
        unlinked.appointment = appointment
        unlinked.save(update_fields=["appointment", "updated_at"])
        if unlinked.started_at:  # the doctor is already seeing them: not waiting
            start_consultation(unlinked)
        return unlinked
    previous = latest_completed(appointment.patient_id)
    return Visit.objects.create(
        patient_id=appointment.patient_id,
        doctor_id=appointment.doctor_id,
        appointment=appointment,
        visit_type=Visit.VisitType.FOLLOW_UP if previous else Visit.VisitType.NEW,
        previous_visit=previous,
        status=Visit.Status.DRAFT,
        started_at=None,
    )


# Bookings a consultation can belong to: still on the books and not yet seen.
LINKABLE_STATUSES = (Appointment.Status.REQUESTED, Appointment.Status.CONFIRMED, Appointment.Status.CHECKED_IN,
                     Appointment.Status.IN_CONSULTATION)


def todays_booking(patient: Patient, doctor: AbstractBaseUser) -> Appointment | None:
    """The patient's open booking with this doctor today that has no visit yet (earliest first)."""
    return (
        Appointment.objects.filter(patient=patient, doctor=doctor, date=timezone.localdate(),
                                   status__in=LINKABLE_STATUSES, visit__isnull=True)
        .order_by("start_time", "pk")
        .first()
    )


def link_todays_booking(visit: Visit) -> None:
    """A case started from the profile while the patient has a booking with this doctor today: the
    visit belongs to that booking, so check-in doesn't make a second draft and completing the visit
    completes the booking. The patient is clearly here, so the arrival time is stamped if missing."""
    if visit.appointment_id is not None:
        return
    booking = todays_booking(visit.patient, visit.doctor)
    if booking is None:
        return
    visit.appointment = booking
    visit.save(update_fields=["appointment", "updated_at"])
    if booking.checked_in_at is None:
        booking.checked_in_at = timezone.now()
        Appointment.objects.filter(pk=booking.pk).update(checked_in_at=booking.checked_in_at)


def latest_completed(patient_id: int) -> Visit | None:
    return Visit.objects.filter(patient_id=patient_id, status=Visit.Status.COMPLETED).order_by("-completed_at").first()


def todays_draft(patient: Patient, doctor: AbstractBaseUser) -> Visit | None:
    """The doctor's draft for this patient created today (e.g. the one made at check-in)."""
    return (
        Visit.objects.filter(patient=patient, doctor=doctor, status=Visit.Status.DRAFT,
                             created_at__date=timezone.localdate())
        .order_by("-created_at")
        .first()
    )


def active_complaints(visit: Visit) -> list[str]:
    """What the patient still complains of as of this visit: earlier complaints that aren't marked
    resolved, then the complaints raised in this visit (no repeats, ignoring case). For a first visit
    this is simply its chief complaints. Prefetch complaint_progress and chief_complaints for lists."""
    texts = [row.complaint_text for row in visit.complaint_progress.all()
             if row.status != ComplaintProgress.Status.RESOLVED]
    texts += [row.complaint for row in visit.chief_complaints.all()]
    unique: dict[str, str] = {}
    for text in texts:
        unique.setdefault(text.strip().casefold(), text.strip())
    return list(unique.values())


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
        if appointment.checked_in_at is None:
            appointment.checked_in_at = timezone.now()
            Appointment.objects.filter(pk=appointment.pk).update(checked_in_at=appointment.checked_in_at)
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
    existing = todays_draft(patient, doctor)
    if existing:
        link_todays_booking(existing)
        return start_consultation(existing), False
    previous = latest_completed(patient.pk)
    visit = Visit.objects.create(
        patient=patient,
        doctor=doctor,
        visit_type=Visit.VisitType.FOLLOW_UP if previous else Visit.VisitType.NEW,
        previous_visit=previous,
        status=Visit.Status.DRAFT,
    )
    link_todays_booking(visit)
    return start_consultation(visit), True


@transaction.atomic
def start_follow_up(patient: Patient, doctor: AbstractBaseUser) -> tuple[Visit, bool]:
    """A draft FOLLOW_UP of the latest completed visit, with one ComplaintProgress row (SAME) for each
    complaint still active then. Idempotent like start_visit: today's draft is reused, and turned into a
    follow-up only if nothing but vitals was recorded in it (otherwise it is resumed unchanged).
    Returns (visit, created)."""
    Patient.objects.select_for_update().filter(pk=patient.pk).first()
    previous = latest_completed(patient.pk)
    if previous is None:
        raise serializers.ValidationError("This patient has no completed visit to follow up.")
    visit = todays_draft(patient, doctor)
    if visit and (visit.follow_up_form or visit.has_clinical_data()):
        link_todays_booking(visit)
        return start_consultation(visit), False
    created = visit is None
    if visit is None:
        visit = Visit(patient=patient, doctor=doctor, status=Visit.Status.DRAFT)
    visit.visit_type = Visit.VisitType.FOLLOW_UP
    visit.previous_visit = previous
    visit.follow_up_form = True
    visit.save()
    for text in active_complaints(previous):
        ComplaintProgress.objects.create(visit=visit, complaint_text=text, status=ComplaintProgress.Status.SAME)
    link_todays_booking(visit)
    return start_consultation(visit), created


def missing_for_completion(visit: Visit) -> list[dict[str, Any]]:
    """What still has to be recorded before the visit can be completed (empty list = ready).
    Each item: {"section": key, "step": wizard step number, "message": text}."""
    missing: list[dict[str, Any]] = []
    vitals = Vitals.objects.filter(visit=visit).first()
    if vitals is None or all(getattr(vitals, name) is None for name in VITAL_FIELDS):
        missing.append({"section": "vitals", "step": 1, "message": "Record at least one vital sign."})
    if visit.follow_up_form:
        # The rows carried over from the last visit exist from the start, so they count only once the
        # doctor has answered them (Same included).
        progress = visit.progress_reviewed_at is not None and visit.complaint_progress.exists()
        if not (progress or visit.chief_complaints.exists()):
            missing.append({"section": "complaint_progress", "step": 2,
                            "message": "Record how the patient is doing, or add a new complaint."})
    elif not visit.chief_complaints.exists():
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
    complaints_done = bool(visit.chief_complaints.all())
    if visit.follow_up_form:
        # The carried-over rows exist from the start, so they count once the doctor has answered them.
        complaints_done = complaints_done or (
            visit.progress_reviewed_at is not None and bool(visit.complaint_progress.all())
        )
    done = {
        1: vitals is not None and any(getattr(vitals, name) is not None for name in VITAL_FIELDS),
        2: complaints_done,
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
    # Only a booking still in progress follows; one cancelled or marked no-show at the desk stays so.
    if visit.appointment and visit.appointment.status in LINKABLE_STATUSES:
        visit.appointment.status = Appointment.Status.COMPLETED
        visit.appointment.save()
    return visit
