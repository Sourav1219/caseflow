"""The admin dashboard's activity summary: what is worth a look, and the routine folded into counts.

Worth a look ("attention"): anything deleted or downloaded, any change to a staff account (except
someone changing their own password or details), changes to the clinic settings, and archiving a
patient or resetting their portal password (the rules are ATTENTION below; the dashboard's wording for
each is in frontend `lib/audit/activity.ts`). Everything else is routine: sign-ins and sign-outs, opened records
(VIEW), and everyday changes. A fixed number of queries whatever the size of the log.
"""
import datetime
from typing import Any

from django.db.models import Count, Q, QuerySet, TextField, Value
from django.db.models.fields.json import KT
from django.db.models.functions import Coalesce, TruncHour
from django.utils import timezone

from .models import AuditLog

A = AuditLog.Action
FLAGGED_SHOWN = 5

ATTENTION = (
    Q(action__in=[A.DELETE, A.EXPORT])
    | (
        Q(model_name="accounts.User", action__in=[A.CREATE, A.UPDATE])
        & ~Q(event__in=["password_changed", "profile_updated"])
    )
    | Q(model_name="clinic.ClinicSettings", action__in=[A.CREATE, A.UPDATE])
    | Q(model_name="patients.Patient", event__in=["archived", "portal_password_reset"])
)
SESSION = Q(action__in=[A.LOGIN, A.LOGOUT]) | Q(event="password_changed")
OPENED = Q(action=A.VIEW)


def with_event(entries: QuerySet[AuditLog]) -> QuerySet[AuditLog]:
    """Annotate `event`: details.event as text, "" when absent. ATTENTION and SESSION need it (a missing
    key would otherwise be SQL NULL and, negated, drop rows out of both the flagged and routine counts)."""
    return entries.annotate(event=Coalesce(KT("details__event"), Value(""), output_field=TextField()))


def _person(entry: AuditLog) -> dict[str, Any]:
    user = entry.user
    if user is None:
        return {"user": None, "username": None, "name": None, "role": None, "last_name": None}
    return {
        "user": user.pk,
        "username": user.username,
        "name": user.get_full_name() or user.username,
        "last_name": user.last_name or None,
        "role": user.role,
    }


def activity_summary(hours: int = 24) -> dict[str, Any]:
    """The last `hours` hours: up to five flagged entries (newest first) with their total, routine
    entries per hour, and totals. Uses the clinic's time zone for the hours."""
    now = timezone.now()
    # Round in clinic time (IST is UTC+5:30), so each bucket is a clinic hour.
    start = (timezone.localtime(now) - datetime.timedelta(hours=hours)).replace(minute=0, second=0, microsecond=0)
    entries = with_event(AuditLog.objects.filter(timestamp__gte=start))

    flagged_rows = entries.filter(ATTENTION)
    flagged = [
        {
            "id": entry.pk,
            "timestamp": entry.timestamp,
            "action": entry.action,
            "model_name": entry.model_name,
            "details": entry.details,
            "patient_code": entry.patient.patient_id if entry.patient else None,
            **_person(entry),
        }
        for entry in flagged_rows.select_related("user", "patient").order_by("-timestamp")[:FLAGGED_SHOWN]
    ]

    routine = entries.exclude(ATTENTION)
    per_hour = {
        row["hour"]: row
        for row in routine.annotate(hour=TruncHour("timestamp"))
        .values("hour")
        .annotate(
            sessions=Count("id", filter=SESSION),
            opened=Count("id", filter=OPENED & ~SESSION),
            changes=Count("id", filter=~OPENED & ~SESSION),
        )
    }
    totals = routine.aggregate(
        people=Count("user", distinct=True),
        sign_ins=Count("id", filter=Q(action=A.LOGIN)),
        opened=Count("id", filter=OPENED & ~SESSION),
        changes=Count("id", filter=~OPENED & ~SESSION),
    )

    buckets = []
    for i in range(hours + 1):
        hour = start + datetime.timedelta(hours=i)
        row = per_hour.get(hour, {})
        buckets.append({
            "hour": hour,
            "sessions": row.get("sessions", 0),
            "opened": row.get("opened", 0),
            "changes": row.get("changes", 0),
        })

    return {
        "from": start,
        "to": now,
        "hours": hours,
        "flagged": flagged,
        "flagged_total": flagged_rows.count(),
        "routine": buckets,
        "totals": totals,
    }
