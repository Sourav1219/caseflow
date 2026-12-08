"""Comparing two visits of one patient, and the patient's vitals over time."""
from decimal import Decimal
from typing import Any

from django.db.models import QuerySet
from django.db.models.functions import Coalesce

from apps.patients.models import Patient

from .models import Diagnosis, Visit, Vitals
from .services import active_complaints

# Usual adult ranges (the same ones the wizard flags). Used to say whether a change is for the better.
# BMI uses Asian cut-offs. Weight and height have no range of their own, so they are never judged.
NORMAL_RANGES: dict[str, tuple[Decimal, Decimal] | None] = {
    "bp_systolic": (Decimal(90), Decimal(129)),
    "bp_diastolic": (Decimal(60), Decimal(89)),
    "pulse": (Decimal(60), Decimal(100)),
    "temperature_c": (Decimal("35.0"), Decimal("37.4")),
    "respiratory_rate": (Decimal(10), Decimal(20)),
    "spo2": (Decimal(94), Decimal(100)),
    "weight_kg": None,
    "height_cm": None,
    "bmi": (Decimal("18.5"), Decimal("22.9")),
}

TREND_FIELDS = ("bp_systolic", "bp_diastolic", "pulse", "weight_kg", "bmi", "spo2")


def visit_date(visit: Visit) -> Any:
    """When the consultation happened (drafts made at check-in have no started_at yet)."""
    return visit.started_at or visit.created_at


def judge(field: str, before: Decimal, after: Decimal) -> str | None:
    """"better" / "worse" if the value moved toward / away from the usual range, "same" if unchanged,
    None if it can't be judged (no range, or both readings equally far from it)."""
    if before == after:
        return "same"
    bounds = NORMAL_RANGES[field]
    if bounds is None:
        return None
    low, high = bounds
    was, now = (max(low - value, value - high, Decimal(0)) for value in (before, after))
    if was == now:
        return None
    return "better" if now < was else "worse"


def vitals_diff(older: Visit, newer: Visit) -> list[dict[str, Any]]:
    """One row per vital recorded in either visit."""
    first = Vitals.objects.filter(visit=older).first()
    second = Vitals.objects.filter(visit=newer).first()
    rows = []
    for field in NORMAL_RANGES:
        before = getattr(first, field, None)
        after = getattr(second, field, None)
        if before is None and after is None:
            continue
        both = before is not None and after is not None
        rows.append({
            "field": field,
            "a": None if before is None else float(before),
            "b": None if after is None else float(after),
            "delta": float(Decimal(after) - Decimal(before)) if both else None,
            "trend": judge(field, Decimal(before), Decimal(after)) if both else None,
        })
    return rows


def complaints_diff(older: Visit, newer: Visit) -> dict[str, list[Any]]:
    """Complaints that appeared, went away or carried on between the two visits."""
    before = {text.casefold(): text for text in active_complaints(older)}
    after = {text.casefold(): text for text in active_complaints(newer)}
    progress = {row.complaint_text.strip().casefold(): row.status for row in newer.complaint_progress.all()}
    return {
        "new": [text for key, text in after.items() if key not in before],
        "resolved": [text for key, text in before.items() if key not in after],
        "persisting": [{"complaint": text, "status": progress.get(key)} for key, text in after.items()
                       if key in before],
    }


def same_diagnosis(one: Diagnosis, other: Diagnosis) -> bool:
    """The same ICD-10 code, or the same wording."""
    if one.icd10_code and other.icd10_code and one.icd10_code.upper() == other.icd10_code.upper():
        return True
    return one.description.strip().casefold() == other.description.strip().casefold()


def diagnoses_diff(older: Visit, newer: Visit) -> dict[str, list[Diagnosis]]:
    before = list(older.diagnoses.all())
    after = list(newer.diagnoses.all())
    return {
        "added": [item for item in after if not any(same_diagnosis(item, old) for old in before)],
        "removed": [item for item in before if not any(same_diagnosis(item, new) for new in after)],
        "unchanged": [item for item in after if any(same_diagnosis(item, old) for old in before)],
    }


def compare_visits(first: Visit, second: Visit) -> dict[str, Any]:
    """Both visits and the differences, always oldest (`a`) to newest (`b`)."""
    older, newer = sorted((first, second), key=lambda visit: (visit_date(visit), visit.pk))
    return {
        "a": older,
        "b": newer,
        "diff": {
            "vitals": vitals_diff(older, newer),
            "complaints": complaints_diff(older, newer),
            "diagnoses": diagnoses_diff(older, newer),
        },
    }


def vitals_history(patient: Patient, rows: QuerySet[Vitals] | None = None) -> list[dict[str, Any]]:
    """BP, pulse, weight, BMI and SpO2 of every visit that recorded any of them, oldest first.
    `rows`: the vitals the caller may see (a doctor: never a colleague's draft); default all."""
    rows = (
        (Vitals.objects.all() if rows is None else rows).filter(visit__patient=patient)
        .select_related("visit")
        .order_by(Coalesce("visit__started_at", "visit__created_at"), "visit_id")
    )
    return [
        {"visit": row.visit_id, "date": visit_date(row.visit),
         **{name: getattr(row, name) for name in TREND_FIELDS}}
        for row in rows
        if any(getattr(row, name) is not None for name in TREND_FIELDS)
    ]
