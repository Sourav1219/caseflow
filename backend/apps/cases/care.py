"""Each doctor works with their own patients. Enforced here for every doctor's request, never only in
the UI.

A doctor's patients ("under their care") are the ones they have a visit with, a booking with (other than
a cancelled one) or registered themselves. For those patients the chart is shared: earlier completed
visits by any doctor can be read (labelled with that doctor), so the history, allergies and past
prescriptions are there for whoever sees the patient next. Another doctor's unfinished visit is never
shown, and only the doctor who wrote a visit can change it.

Out of scope on purpose: receptionists serve the whole clinic (they book, check in and record vitals
for every doctor, without clinical notes), the admin sees no medical data at all, and patients reach
only their own records through `apps/portal`.
"""
from typing import Any

from django.db.models import Q, QuerySet
from rest_framework import exceptions
from rest_framework.request import Request

from apps.accounts.models import User
from apps.appointments.models import Appointment
from apps.core.permissions import DOCTOR, user_role
from apps.patients.models import Patient

from .models import Visit


def is_doctor(request: Request) -> bool:
    return user_role(request) == DOCTOR


def care_patient_ids(doctor: User) -> QuerySet[Patient]:
    """Ids of the patients under `doctor`'s care (a subquery: use with `__in`)."""
    seen = Visit.objects.filter(doctor=doctor).values("patient_id")
    booked = (
        Appointment.objects.filter(doctor=doctor)
        .exclude(status=Appointment.Status.CANCELLED)
        .values("patient_id")
    )
    return Patient.objects.filter(Q(pk__in=seen) | Q(pk__in=booked) | Q(created_by=doctor)).values("pk")


def scope_patients(queryset: QuerySet[Any], request: Request, field: str = "pk") -> QuerySet[Any]:
    """For a doctor, only rows whose patient (at `field`) is under their care; others unchanged."""
    if not is_doctor(request):
        return queryset
    return queryset.filter(**{f"{field}__in": care_patient_ids(request.user)})  # type: ignore[arg-type]


def scope_visits(queryset: QuerySet[Any], request: Request, prefix: str = "") -> QuerySet[Any]:
    """For a doctor: visits of their patients that are their own (any state) or completed by anyone.
    `prefix` reaches the visit from another model, e.g. "visit__" for prescriptions."""
    if not is_doctor(request):
        return queryset
    return queryset.filter(
        Q(**{f"{prefix}doctor": request.user}) | Q(**{f"{prefix}status": Visit.Status.COMPLETED}),
        **{f"{prefix}patient__in": care_patient_ids(request.user)},  # type: ignore[arg-type]
    )


def ensure_own_visit(visit: Visit, request: Request) -> None:
    """A doctor can read a colleague's completed visit but never change it."""
    if is_doctor(request) and visit.doctor_id != request.user.pk:
        name = visit.doctor.get_full_name() or visit.doctor.username
        raise exceptions.PermissionDenied(f"Only Dr. {name}, who wrote this visit, can change it.")
