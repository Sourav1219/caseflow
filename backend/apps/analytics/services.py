"""Clinic analytics, computed with ORM aggregation only (a fixed number of queries, whatever the data).

Each overview also carries the previous period of the same length, so the dashboard can show changes.

Everything is counted in the clinic's time zone. A doctor's numbers cover only their own visits and
appointments; the admin's cover the whole clinic. Only aggregates leave this module (counts, top
lists), never a single patient's record.
"""
import datetime
from dataclasses import dataclass
from typing import Any

from django.contrib.auth import get_user_model
from django.db.models import (
    Avg, Count, DurationField, Exists, ExpressionWrapper, F, Max, Min, OuterRef, Q, QuerySet,
)
from django.db.models.functions import Lower, Trim, TruncDate
from django.utils import timezone

from apps.appointments.models import Appointment
from apps.cases.models import ChiefComplaint, Diagnosis, Visit
from apps.clinic.models import ClinicSettings
from apps.patients.filters import years_ago
from apps.patients.models import Patient

TOP = 10
# (label, youngest age, oldest age); None = no upper limit.
AGE_BANDS: list[tuple[str, int, int | None]] = [
    ("0–12", 0, 12),
    ("13–17", 13, 17),
    ("18–40", 18, 40),
    ("41–60", 41, 60),
    ("60+", 61, None),
]


@dataclass(frozen=True)
class Scope:
    """The period (inclusive, clinic dates) and, for a doctor, whose numbers."""

    start: datetime.date
    end: datetime.date
    doctor_id: int | None = None


def _visits(scope: Scope) -> QuerySet[Visit]:
    """Completed visits in the period (by completion date)."""
    visits = Visit.objects.filter(
        status=Visit.Status.COMPLETED, completed_at__date__gte=scope.start, completed_at__date__lte=scope.end
    )
    return visits.filter(doctor_id=scope.doctor_id) if scope.doctor_id else visits


def _rate(part: int, whole: int) -> float:
    return round(part / whole, 4) if whole else 0.0


def _top(queryset: QuerySet[Any], field: str) -> list[dict[str, Any]]:
    """The TOP most frequent values of `field`, case and spaces ignored (one query)."""
    rows = (
        queryset.annotate(key=Lower(Trim(field)))
        .exclude(key="")
        .values("key")
        # Max: with the database's natural collation, "Fever" sorts after "fever", so the capitalised
        # spelling is shown when both exist.
        .annotate(count=Count("id"), label=Max(Trim(field)))
        .order_by("-count", "key")[:TOP]
    )
    return [{"label": row["label"], "count": row["count"]} for row in rows]


LINK_COMPLAINTS = 6
LINK_DIAGNOSES = 6


def _links(visits: QuerySet[Visit]) -> list[dict[str, Any]]:
    """How often each chief complaint and each diagnosis were recorded on the same visit (one query).

    The strongest LINK_COMPLAINTS complaints and LINK_DIAGNOSES diagnoses keep their names; the rest
    are gathered into "other" (None) on their side. Case and spaces are ignored, as in _top. A visit
    with two complaints and one diagnosis counts once for each complaint. Counts only, no records.
    """
    rows = (
        Diagnosis.objects.filter(visit__in=visits)
        .annotate(d=Lower(Trim("description")), c=Lower(Trim("visit__chief_complaints__complaint")))
        .exclude(d="")
        .exclude(c__isnull=True)
        .exclude(c="")
        .values("c", "d")
        .annotate(
            count=Count("visit", distinct=True),
            c_label=Max(Trim("visit__chief_complaints__complaint")),
            d_label=Max(Trim("description")),
        )
    )
    pairs = list(rows)
    labels: dict[str, str] = {}
    c_totals: dict[str, int] = {}
    d_totals: dict[str, int] = {}
    for row in pairs:
        labels[f"c:{row['c']}"] = row["c_label"]
        labels[f"d:{row['d']}"] = row["d_label"]
        c_totals[row["c"]] = c_totals.get(row["c"], 0) + row["count"]
        d_totals[row["d"]] = d_totals.get(row["d"], 0) + row["count"]

    def strongest(totals: dict[str, int], keep: int) -> set[str]:
        return {key for key, _ in sorted(totals.items(), key=lambda item: (-item[1], item[0]))[:keep]}

    complaints = strongest(c_totals, LINK_COMPLAINTS)
    diagnoses = strongest(d_totals, LINK_DIAGNOSES)
    merged: dict[tuple[str | None, str | None], int] = {}
    for row in pairs:
        key = (
            labels[f"c:{row['c']}"] if row["c"] in complaints else None,
            labels[f"d:{row['d']}"] if row["d"] in diagnoses else None,
        )
        merged[key] = merged.get(key, 0) + row["count"]
    links = [{"complaint": c, "diagnosis": d, "count": n} for (c, d), n in merged.items()]
    return sorted(links, key=lambda link: (-link["count"], link["complaint"] or "~", link["diagnosis"] or "~"))


def _newcomers(scope: Scope) -> dict[datetime.date, int]:
    """New patients per clinic date (one query). Clinic: patients registered that day. Doctor: patients
    whose first completed visit with this doctor was that day."""
    if scope.doctor_id:
        firsts = (
            Visit.objects.filter(doctor_id=scope.doctor_id, status=Visit.Status.COMPLETED)
            .values("patient")
            .annotate(first=Min("completed_at__date"))
            .filter(first__gte=scope.start, first__lte=scope.end)
            .values_list("first", flat=True)
        )
        days: dict[datetime.date, int] = {}
        for day in firsts:
            days[day] = days.get(day, 0) + 1
        return days
    rows = (
        Patient.objects.filter(created_at__date__gte=scope.start, created_at__date__lte=scope.end)
        .annotate(day=TruncDate("created_at"))
        .values("day")
        .annotate(count=Count("id"))
    )
    return {row["day"]: row["count"] for row in rows}


def _totals(scope: Scope, visits: QuerySet[Visit], newcomers: dict[datetime.date, int]) -> dict[str, Any]:
    duration = ExpressionWrapper(F("completed_at") - F("started_at"), output_field=DurationField())
    # Seen before the period (by this doctor, for a doctor): those patients are returning, not first-time.
    earlier = Visit.objects.filter(
        patient=OuterRef("patient"), status=Visit.Status.COMPLETED, completed_at__date__lt=scope.start
    )
    if scope.doctor_id:
        earlier = earlier.filter(doctor_id=scope.doctor_id)
    summary = visits.aggregate(
        visits=Count("id"),
        follow_ups=Count("id", filter=Q(visit_type=Visit.VisitType.FOLLOW_UP)),
        patients=Count("patient", distinct=True),
        first_time=Count("patient", distinct=True, filter=~Exists(earlier)),
        consult=Avg(duration, filter=Q(started_at__isnull=False, completed_at__gt=F("started_at"))),
    )
    consult: datetime.timedelta | None = summary["consult"]
    new_patients = sum(newcomers.values())

    appointments = Appointment.objects.filter(
        date__gte=scope.start, date__lte=min(scope.end, timezone.localdate())
    )
    if scope.doctor_id:
        appointments = appointments.filter(doctor_id=scope.doctor_id)
    outcome = appointments.aggregate(
        no_shows=Count("id", filter=Q(status=Appointment.Status.NO_SHOW)),
        attended=Count("id", filter=Q(status=Appointment.Status.COMPLETED)),
    )
    return {
        "patients": summary["patients"],
        "new_patients": new_patients,
        "first_time_patients": summary["first_time"],
        "visits": summary["visits"],
        "follow_up_rate": _rate(summary["follow_ups"], summary["visits"]),
        "no_show_rate": _rate(outcome["no_shows"], outcome["no_shows"] + outcome["attended"]),
        "avg_consultation_minutes": round(consult.total_seconds() / 60, 1) if consult else None,
    }


def _per_day(scope: Scope, visits: QuerySet[Visit], newcomers: dict[datetime.date, int]) -> list[dict[str, Any]]:
    """One row per day of the period, zero-filled: visits, of which new and follow-up, and new patients
    (see _newcomers)."""
    rows = {
        row["day"]: row
        for row in visits.annotate(day=TruncDate("completed_at"))
        .values("day")
        .annotate(
            visits=Count("id"),
            new=Count("id", filter=Q(visit_type=Visit.VisitType.NEW)),
            follow_up=Count("id", filter=Q(visit_type=Visit.VisitType.FOLLOW_UP)),
        )
    }
    days = []
    day = scope.start
    while day <= scope.end:
        row = rows.get(day, {})
        days.append({
            "date": day.isoformat(),
            "visits": row.get("visits", 0),
            "new": row.get("new", 0),
            "follow_up": row.get("follow_up", 0),
            "new_patients": newcomers.get(day, 0),
        })
        day += datetime.timedelta(days=1)
    return days


GENDERS = ("MALE", "FEMALE", "OTHER")


def _people(visits: QuerySet[Visit]) -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]]]:
    """Gender split, age bands, and age bands split by gender, of the distinct patients seen (each
    counted once). The band and band-by-gender counts come from one aggregate query."""
    patients = Patient.objects.filter(pk__in=visits.values("patient"))
    genders = [
        {"gender": row["gender"], "count": row["count"]}
        for row in patients.values("gender").annotate(count=Count("id")).order_by("-count", "gender")
    ]
    bands: dict[str, Q] = {}
    for label, youngest, oldest in AGE_BANDS:
        # Age >= youngest means born on or before `youngest` years ago; age <= oldest means born after
        # the day they would have turned oldest + 1.
        condition = Q(date_of_birth__lte=years_ago(youngest))
        if oldest is not None:
            condition &= Q(date_of_birth__gt=years_ago(oldest + 1))
        bands[label] = condition
    counts = patients.aggregate(**{
        f"band_{i}_{gender}": Count("id", filter=q & Q(gender=gender))
        for i, q in enumerate(bands.values())
        for gender in GENDERS
    })
    age_gender = [
        {"band": label, "counts": {gender: counts[f"band_{i}_{gender}"] for gender in GENDERS}}
        for i, label in enumerate(bands)
    ]
    ages = [{"band": row["band"], "count": sum(row["counts"].values())} for row in age_gender]
    return genders, ages, age_gender


def _per_doctor(visits: QuerySet[Visit]) -> list[dict[str, Any]]:
    duration = ExpressionWrapper(F("completed_at") - F("started_at"), output_field=DurationField())
    rows = (
        visits.values("doctor", "doctor__first_name", "doctor__last_name", "doctor__username")
        .annotate(
            visits=Count("id"),
            follow_ups=Count("id", filter=Q(visit_type=Visit.VisitType.FOLLOW_UP)),
            patients=Count("patient", distinct=True),
            consult=Avg(duration, filter=Q(started_at__isnull=False, completed_at__gt=F("started_at"))),
        )
        .order_by("-visits", "doctor__first_name")
    )
    doctors = []
    for row in rows:
        name = f"{row['doctor__first_name']} {row['doctor__last_name']}".strip() or row["doctor__username"]
        consult: datetime.timedelta | None = row["consult"]
        doctors.append({
            "doctor": row["doctor"],
            "name": f"Dr. {name}",
            "visits": row["visits"],
            "patients": row["patients"],
            "follow_up_rate": _rate(row["follow_ups"], row["visits"]),
            "avg_consultation_minutes": round(consult.total_seconds() / 60, 1) if consult else None,
        })
    return doctors


def previous_scope(scope: Scope) -> Scope:
    """The period of the same length just before `scope` (for "vs previous" comparisons)."""
    length = scope.end - scope.start
    end = scope.start - datetime.timedelta(days=1)
    return Scope(end - length, end, scope.doctor_id)


def overview(scope: Scope) -> dict[str, Any]:
    """Everything the analytics dashboard shows, for one period, with the previous period of the same
    length for comparison, and the clinic's working days and slot length (for the visits dial and the
    consultation-vs-slot figure)."""
    visits = _visits(scope)
    genders, ages, age_gender = _people(visits)
    today = timezone.localdate()
    newcomers = _newcomers(scope)
    totals = _totals(scope, visits, newcomers)
    totals["visits_today"] = _visits(Scope(today, today, scope.doctor_id)).count()
    totals["active_staff"] = None if scope.doctor_id else active_staff_count()
    before = previous_scope(scope)
    before_visits = _visits(before)
    clinic = ClinicSettings.load()
    return {
        "range": {"from": scope.start.isoformat(), "to": scope.end.isoformat()},
        "previous_range": {"from": before.start.isoformat(), "to": before.end.isoformat()},
        "scope": "doctor" if scope.doctor_id else "clinic",
        "totals": totals,
        "previous": _totals(before, before_visits, _newcomers(before)),
        "per_day": _per_day(scope, visits, newcomers),
        "top_complaints": _top(ChiefComplaint.objects.filter(visit__in=visits), "complaint"),
        "top_diagnoses": _top(Diagnosis.objects.filter(visit__in=visits), "description"),
        "previous_top_complaints": _top(ChiefComplaint.objects.filter(visit__in=before_visits), "complaint"),
        "previous_top_diagnoses": _top(Diagnosis.objects.filter(visit__in=before_visits), "description"),
        "complaint_links": _links(visits),
        "gender": genders,
        "age_bands": ages,
        "age_gender": age_gender,
        "per_doctor": _per_doctor(visits),
        "clinic": {"working_days": sorted(clinic.working_days), "slot_minutes": clinic.slot_minutes},
    }


def active_staff_count() -> int:
    return get_user_model().objects.filter(role__in=["DOCTOR", "RECEPTIONIST"], is_active=True).count()
