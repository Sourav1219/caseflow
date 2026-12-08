"""Rules for managing staff accounts (admin only)."""
from django.db.models import Exists, OuterRef, Q
from django.db.models.expressions import Combinable
from django.utils.crypto import get_random_string

from apps.appointments.models import Appointment
from apps.audit.models import AuditLog
from apps.cases.models import Visit

from .models import User

HAS_ACTIVITY_MESSAGE = (
    "This account has already been used (sign-ins, visits or appointments are on record), so it can't be "
    "deleted. Deactivate it instead: they can no longer sign in, and their history stays intact."
)


def temporary_staff_password() -> str:
    """A random 12-character password plus "@1" (meets the password rules); the user must change it."""
    return get_random_string(12, "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789") + "@1"


def has_activity() -> Combinable:
    """Annotation: the account signed in or did anything (audit rows), or has visits/appointments as a
    doctor. Such accounts are deactivated, never deleted, so the audit trail keeps who did what."""
    return (
        Exists(AuditLog.objects.filter(user=OuterRef("pk")))
        | Exists(Visit.objects.filter(doctor=OuterRef("pk")))
        | Exists(Appointment.objects.filter(Q(doctor=OuterRef("pk")) | Q(created_by=OuterRef("pk"))))
    )


def account_has_activity(user: User) -> bool:
    return User.objects.filter(pk=user.pk).annotate(active=has_activity()).values_list("active", flat=True)[0]
