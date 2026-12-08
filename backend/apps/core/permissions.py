"""Role-based permissions. The frontend only hides UI; these checks are the real gate."""
from typing import Any

from rest_framework.permissions import SAFE_METHODS, BasePermission
from rest_framework.request import Request
from rest_framework.views import APIView

ADMIN = "ADMIN"
DOCTOR = "DOCTOR"
RECEPTIONIST = "RECEPTIONIST"
PATIENT = "PATIENT"

STAFF_ROLES = (ADMIN, DOCTOR, RECEPTIONIST)
# Medical records (visits, notes, history, prescriptions): doctors only. The admin runs the clinic
# (accounts, patient details, appointments, settings, audit) but never reads medical data.
CLINICAL_ROLES = (DOCTOR,)
# Staff who look after the patient in person: vitals, the allergy alert and uploaded reports.
CARE_TEAM = (DOCTOR, RECEPTIONIST)


def user_role(request: Request) -> str | None:
    """Role of the logged-in user, or None for anonymous requests."""
    user = request.user
    if not user or not user.is_authenticated:
        return None
    return getattr(user, "role", None)


def is_clinical(request: Request) -> bool:
    """Only doctors may see clinical-only fields such as doctor_private_notes."""
    return user_role(request) in CLINICAL_ROLES


def is_admin(request: Request | None) -> bool:
    """The clinic admin, who must not be shown medical fields (allergies, blood group, visit dates)."""
    return request is not None and user_role(request) == ADMIN


class HasRole(BasePermission):
    """Allow users whose role is in `roles`."""

    roles: tuple[str, ...] = ()

    def has_permission(self, request: Request, view: APIView) -> bool:
        return user_role(request) in self.roles


class IsAdmin(HasRole):
    roles = (ADMIN,)


class IsDoctor(HasRole):
    roles = (DOCTOR,)


class IsReceptionist(HasRole):
    roles = (RECEPTIONIST,)


class IsPatient(HasRole):
    roles = (PATIENT,)


class IsStaff(HasRole):
    """Admin, doctor or receptionist."""

    roles = STAFF_ROLES


class IsClinical(HasRole):
    """Doctors (the roles that may read medical records)."""

    roles = CLINICAL_ROLES


def role_access(read: tuple[str, ...], write: tuple[str, ...]) -> type[BasePermission]:
    """Permission class: `read` roles may use safe methods, `write` roles may also change data.

    Example: role_access(read=STAFF_ROLES, write=(DOCTOR, RECEPTIONIST)).
    """

    class RoleAccess(BasePermission):
        def has_permission(self, request: Request, view: APIView) -> bool:
            allowed = read if request.method in SAFE_METHODS else write
            return user_role(request) in allowed

    RoleAccess.__name__ = f"RoleAccess(read={'/'.join(read)}, write={'/'.join(write) or '-'})"
    return RoleAccess


def resolve_patient(obj: Any) -> Any:
    """Find the Patient a record belongs to (the record itself, obj.patient, or obj.visit.patient...)."""
    from apps.patients.models import Patient

    for path in ("", "patient", "visit.patient", "prescription.visit.patient"):
        current = obj
        for attr in filter(None, path.split(".")):
            current = getattr(current, attr, None)
            if current is None:
                break
        if isinstance(current, Patient):
            return current
    return None


class IsOwnPatientRecord(BasePermission):
    """Object-level: a PATIENT user may only touch records of their own Patient row.

    Other roles pass through; their role permissions decide.
    """

    def has_object_permission(self, request: Request, view: APIView, obj: Any) -> bool:
        if user_role(request) != PATIENT:
            return True
        patient = resolve_patient(obj)
        return patient is not None and patient.user_id == request.user.pk
