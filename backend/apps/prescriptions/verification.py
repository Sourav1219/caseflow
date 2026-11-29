"""The signed token behind the QR code on a printed prescription.

The token only carries the prescription's id, signed with SECRET_KEY, so it can't be guessed or
altered. It has no timestamp: the same prescription always gets the same QR code.
"""
from typing import Any

from django.conf import settings
from django.core import signing
from django.utils import timezone

from apps.cases.models import Visit
from apps.clinic.models import ClinicSettings

from .models import Prescription

SALT = "caseflow.prescription"


def make_token(prescription: Prescription) -> str:
    return signing.Signer(salt=SALT).sign_object({"rx": prescription.pk})


def verify_url(prescription: Prescription) -> str:
    return f"{settings.FRONTEND_URL.rstrip('/')}/verify/{make_token(prescription)}"


def doctor_name(prescription: Prescription) -> str:
    doctor = prescription.visit.doctor
    return f"Dr. {doctor.get_full_name() or doctor.username}"


def issued_on(prescription: Prescription) -> Any:
    """The consultation's date in clinic time."""
    visit = prescription.visit
    return timezone.localtime(visit.completed_at or visit.started_at or visit.created_at).date()


def check_token(token: str) -> dict[str, Any]:
    """What anyone scanning the code may learn. No medical details, ever. A bad token, a deleted
    prescription or a visit that isn't completed are all just "not valid"."""
    try:
        data = signing.Signer(salt=SALT).unsign_object(token)
        prescription = Prescription.objects.select_related("visit__patient", "visit__doctor").get(
            pk=int(data["rx"]), visit__status=Visit.Status.COMPLETED
        )
    except (signing.BadSignature, Prescription.DoesNotExist, KeyError, TypeError, ValueError):
        return {"valid": False}
    patient = prescription.visit.patient
    initials = " ".join(f"{name[0].upper()}." for name in (patient.first_name, patient.last_name) if name)
    return {
        "valid": True,
        "clinic": ClinicSettings.load().name,
        "date": issued_on(prescription),
        "patient_initials": initials,
        "doctor_name": doctor_name(prescription),
    }
