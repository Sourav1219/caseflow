"""Booking rules: free slots, the status transitions a booking may go through, walk-ins and today's queue.

Status side effects (draft visit at check-in, starting the consultation, discarding an empty draft) live
in apps.cases.services.apply_appointment_status and run after every change made here.
"""
import datetime
from typing import Any

from django.contrib.auth.models import AbstractBaseUser
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework import exceptions, serializers

from apps.cases import services as visit_services
from apps.cases.models import Visit, Vitals
from apps.cases.services import VITAL_FIELDS
from apps.clinic.models import ClinicSettings
from apps.core.permissions import DOCTOR
from apps.patients.models import Patient

from .models import Appointment, DoctorSchedule

S = Appointment.Status

# Where a booking may go next. CHECKED_IN may still end as CANCELLED / NO_SHOW: a patient can leave
# before being seen (an untouched draft visit is then discarded).
TRANSITIONS: dict[str, tuple[str, ...]] = {
    S.REQUESTED: (S.CONFIRMED, S.CANCELLED),
    S.CONFIRMED: (S.CHECKED_IN, S.CANCELLED, S.NO_SHOW),
    S.CHECKED_IN: (S.IN_CONSULTATION, S.CANCELLED, S.NO_SHOW),
    S.IN_CONSULTATION: (S.COMPLETED,),
    S.COMPLETED: (),
    S.CANCELLED: (),
    S.NO_SHOW: (),
}
# A booking can be created directly in these (portal requests, phone bookings, walk-ins).
CREATE_STATUSES = (S.REQUESTED, S.CONFIRMED, S.CHECKED_IN)
# Still on the books: holds its slot and counts as the patient's open appointment.
OPEN_STATUSES = (S.REQUESTED, S.CONFIRMED, S.CHECKED_IN, S.IN_CONSULTATION)

SLOT_TAKEN = "That slot was just taken. Please pick another time."


def add_minutes(time: datetime.time, minutes: int) -> datetime.time | None:
    """time + minutes, or None if that runs past midnight."""
    moment = datetime.datetime.combine(datetime.date.min, time) + datetime.timedelta(minutes=minutes)
    return moment.time() if moment.date() == datetime.date.min else None


def free_slots(doctor: AbstractBaseUser, date: datetime.date, now: datetime.datetime | None = None,
               exclude: int | None = None) -> list[dict[str, datetime.time]]:
    """The doctor's open slots that day: their schedule cut into the clinic's slot length, minus
    bookings that aren't cancelled (walk-ins don't hold a slot), minus times already past. `exclude`
    is a booking being moved, which doesn't block its own slot."""
    clinic = ClinicSettings.load()
    local_now = timezone.localtime(now or timezone.now())
    if date < local_now.date() or date.weekday() not in clinic.working_days:
        return []
    booked = list(
        Appointment.objects.filter(doctor=doctor, date=date)
        .exclude(status=S.CANCELLED)
        .exclude(source=Appointment.Source.WALK_IN)
        .exclude(pk=exclude)
        .values_list("start_time", "end_time")
    )
    slots: list[dict[str, datetime.time]] = []
    for shift in DoctorSchedule.objects.filter(doctor=doctor, weekday=date.weekday()).order_by("start_time"):
        # Within the shift and the opening hours both, even if a shift was left outside them.
        start: datetime.time | None = max(shift.start_time, clinic.open_time)
        last = min(shift.end_time, clinic.close_time)
        while start is not None:
            end = add_minutes(start, clinic.slot_minutes)
            if end is None or end > last:
                break
            past = date == local_now.date() and start <= local_now.time()
            taken = any(b_start < end and start < b_end for b_start, b_end in booked)
            if not past and not taken:
                slots.append({"start_time": start, "end_time": end})
            start = end
    return slots


def is_free(doctor: AbstractBaseUser, date: datetime.date, start: datetime.time, exclude: int | None = None
            ) -> bool:
    return any(slot["start_time"] == start for slot in free_slots(doctor, date, exclude=exclude))


def check_transition(appointment: Appointment, to: str, user: AbstractBaseUser) -> None:
    """400 if the map doesn't allow it; 403 if only the appointment's doctor may do it."""
    current = appointment.status
    if to == current:
        return
    if to not in TRANSITIONS.get(current, ()):
        allowed = ", ".join(S(value).label.lower() for value in TRANSITIONS.get(current, ())) or "nothing"
        raise serializers.ValidationError(
            {"to": [f"A {S(current).label.lower()} appointment can't become {S(to).label.lower()} "
                    f"(allowed: {allowed})."]}
        )
    today = timezone.localdate()
    if to == S.CHECKED_IN and appointment.date != today:
        raise serializers.ValidationError({"to": ["Patients can only be checked in on the day of the appointment."]})
    if to == S.NO_SHOW and appointment.date > today:
        raise serializers.ValidationError({"to": ["An appointment can't be a no-show before its day."]})
    if to in (S.IN_CONSULTATION, S.COMPLETED):
        if getattr(user, "role", None) != DOCTOR or appointment.doctor_id != user.pk:
            raise exceptions.PermissionDenied("Only the patient's doctor can do this.")
    if to == S.COMPLETED and Visit.objects.filter(appointment=appointment, status=Visit.Status.DRAFT).exists():
        raise serializers.ValidationError(
            {"to": ["Complete the visit instead: the appointment is completed with it."]}
        )


@transaction.atomic
def transition(appointment: Appointment, to: str, user: AbstractBaseUser) -> Appointment:
    """Move the booking on and run the side effects (check-in time and draft visit, starting the
    consultation, discarding an empty draft). Tokens are assigned by Appointment.save()."""
    check_transition(appointment, to, user)
    previous = appointment.status
    if to == previous:
        return appointment
    appointment.status = to
    appointment.save()
    visit_services.apply_appointment_status(appointment, previous)
    return appointment


def walk_in(patient: Patient, doctor: AbstractBaseUser, reason: str, user: AbstractBaseUser) -> Appointment:
    """A patient who arrived without booking: checked in now, with the next token."""
    now = timezone.localtime()
    already = Appointment.objects.filter(
        patient=patient, doctor=doctor, date=now.date(), status__in=(S.CHECKED_IN, S.IN_CONSULTATION)
    ).first()
    if already:
        raise serializers.ValidationError(
            {"patient": [f"Already in today's queue with this doctor (token {already.token_number})."]}
        )
    start = now.time().replace(second=0, microsecond=0)
    minutes = ClinicSettings.load().slot_minutes
    end = add_minutes(start, minutes) or datetime.time(23, 59, 59)
    with transaction.atomic():
        appointment = Appointment.objects.create(
            patient=patient, doctor=doctor, date=now.date(), start_time=min(start, datetime.time(23, 59)),
            end_time=end, status=S.CHECKED_IN, source=Appointment.Source.WALK_IN, reason=reason, created_by=user,
        )
        visit_services.apply_appointment_status(appointment, None)
    return appointment


def create_safely(**values: Any) -> Appointment:
    """Create a booking; two people taking the same slot at the same moment get a readable 400."""
    try:
        with transaction.atomic():
            appointment = Appointment.objects.create(**values)
            visit_services.apply_appointment_status(appointment, None)
    except IntegrityError as exc:
        raise serializers.ValidationError({"start_time": [SLOT_TAKEN]}) from exc
    return appointment


QUEUE_GROUPS = {
    "booked": (S.CONFIRMED,),
    "waiting": (S.CHECKED_IN,),
    "in_consultation": (S.IN_CONSULTATION,),
    "done": (S.COMPLETED,),
}


def todays_queue(doctor_id: int | None) -> dict[str, Any]:
    """Today's appointments grouped for the queue board, with how long each patient waited."""
    now = timezone.now()
    today = timezone.localdate()
    rows = Appointment.objects.filter(date=today, patient__archived_at__isnull=True).select_related(
        "patient", "doctor", "visit")  # an archived patient leaves the queue
    if doctor_id:
        rows = rows.filter(doctor_id=doctor_id)
    vitals_done = appointments_with_vitals(rows)

    def entry(appt: Appointment) -> dict[str, Any]:
        visit = getattr(appt, "visit", None)
        since = appt.checked_in_at or timezone.make_aware(datetime.datetime.combine(appt.date, appt.start_time))
        seen = visit.started_at if visit and appt.status != S.CHECKED_IN else None
        wait = None
        if appt.status != S.CONFIRMED:
            wait = max(0, int(((seen or now) - since).total_seconds() // 60))
        return {
            "id": appt.pk, "token_number": appt.token_number, "status": appt.status, "source": appt.source,
            "patient": appt.patient_id, "patient_name": appt.patient.full_name,
            "patient_code": appt.patient.patient_id, "doctor": appt.doctor_id,
            "doctor_name": appt.doctor.get_full_name() or appt.doctor.username, "start_time": appt.start_time,
            "reason": appt.reason, "visit_id": visit.pk if visit else None,
            "vitals_done": appt.pk in vitals_done, "checked_in_at": appt.checked_in_at,
            "waiting_since": since if appt.status != S.CONFIRMED else None,
            "consultation_started_at": seen, "completed_at": visit.completed_at if visit else None,
            "wait_minutes": wait,
        }

    order = {
        "booked": lambda a: (a.start_time, a.pk),
        "waiting": lambda a: (a.token_number or 0, a.checked_in_at or now),
        "in_consultation": lambda a: (a.token_number or 0,),
        "done": lambda a: (-(a.token_number or 0),),
    }
    result: dict[str, Any] = {"date": today, "now": now}
    for group, statuses in QUEUE_GROUPS.items():
        members = sorted((a for a in rows if a.status in statuses), key=order[group])
        result[group] = [entry(a) for a in members]
    result["counts"] = {
        **{group: len(result[group]) for group in QUEUE_GROUPS},
        "requested": sum(1 for a in rows if a.status == S.REQUESTED),
        "no_show": sum(1 for a in rows if a.status == S.NO_SHOW),
        "cancelled": sum(1 for a in rows if a.status == S.CANCELLED),
    }
    return result


def appointments_with_vitals(rows: Any) -> set[int]:
    """Appointments whose visit has at least one vital recorded."""
    done: set[int] = set()
    for vitals in Vitals.objects.filter(visit__appointment__in=rows).select_related("visit"):
        if any(getattr(vitals, name) is not None for name in VITAL_FIELDS):
            done.add(vitals.visit.appointment_id)
    return done
