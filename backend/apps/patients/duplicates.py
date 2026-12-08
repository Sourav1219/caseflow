"""Spotting a patient who is already registered, while the form is being typed."""
import datetime
import re

from django.db.models import Q, QuerySet

from .models import Patient

LIMIT = 5


def find_duplicates(
    phone: str = "", name: str = "", dob: datetime.date | None = None, exclude: int | None = None,
    queryset: QuerySet[Patient] | None = None, limit: int | None = LIMIT,
) -> list[Patient]:
    """Records with the same phone number (last 10 digits) or the same name.

    Each result gets a `reasons` list. Phone matches rank first, then name + birth date.
    A birth date alone never matches: too many people share one.
    """
    digits = re.sub(r"\D", "", phone)[-10:]
    words = name.split()
    query = Q()
    if len(digits) == 10:
        query |= Q(phone__endswith=digits)
    name_query = Q()
    if len("".join(words)) >= 3:
        # Every typed word has to start the first or last name ("asha ra" finds "Asha Rao").
        for word in words:
            name_query &= Q(first_name__istartswith=word) | Q(last_name__istartswith=word)
        query |= name_query
    if not query:
        return []

    # The caller passes what the user may look through (archived records only for the admin).
    candidates = (Patient.objects.all() if queryset is None else queryset).filter(query)
    if exclude:
        candidates = candidates.exclude(pk=exclude)

    matches: list[Patient] = []
    for patient in candidates.order_by("-created_at")[:50]:
        reasons = []
        if len(digits) == 10 and patient.phone.endswith(digits):
            reasons.append("phone")
        if name_query and all(
            patient.first_name.lower().startswith(w.lower()) or patient.last_name.lower().startswith(w.lower())
            for w in words
        ):
            reasons.append("name")
        if dob and patient.date_of_birth == dob:
            reasons.append("dob")
        patient.reasons = reasons  # type: ignore[attr-defined]
        matches.append(patient)

    matches.sort(key=lambda p: ("phone" not in p.reasons, "dob" not in p.reasons))
    return matches[:limit] if limit else matches
