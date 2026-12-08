"""Patient portal logins: the username is the patient ID and the first password is temporary.

The temporary password exists in plain text only in the HTTP response that creates or resets it.
Django stores its hash, and the user has to choose their own password before using anything else.
"""
from django.db import transaction
from django.utils.crypto import get_random_string

from apps.accounts.models import User
from apps.accounts.tokens import blacklist_all_tokens
from apps.core.exceptions import Conflict

from .models import Patient

# No 0/O, 1/l/I: the password is read off a printed slip and typed by hand.
LETTERS = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ"
DIGITS = "23456789"
TEMP_PASSWORD_LENGTH = 10


def generate_temp_password() -> str:
    """A random 10-character password with at least one letter and one digit."""
    while True:
        password = get_random_string(TEMP_PASSWORD_LENGTH, LETTERS + DIGITS)
        if any(c in DIGITS for c in password) and any(c in LETTERS for c in password):
            return password


def login_email(patient: Patient, user: User) -> str:
    """The email the portal login signs in with: the patient's, unless another account already uses it
    (a relative's shared email, or a staff member's). Sign-in by email needs exactly one account per
    email, so the login is left without one then; the patient ID still works."""
    email = patient.email.strip().lower()
    if not email or User.objects.filter(email__iexact=email).exclude(pk=user.pk).exists():
        return ""
    return email


def sync_login(patient: Patient) -> None:
    """After an edit: the portal login carries the patient's current name and email."""
    user = patient.user
    if user is None:
        return
    values = {"first_name": patient.first_name, "last_name": patient.last_name,
              "email": login_email(patient, user)}
    changed = [name for name, value in values.items() if getattr(user, name) != value]
    for name in changed:
        setattr(user, name, values[name])
    if changed:
        user.save(update_fields=changed)


@transaction.atomic
def issue_portal_login(patient: Patient) -> str:
    """Give `patient` a portal login (or reset the existing one) and return the temporary password."""
    user = patient.user
    if user is None:
        user = User.objects.filter(username=patient.patient_id).first()
        # An unlinked patient account with this ID (left over from a deleted record) can be reused;
        # anything else holding the username must not be taken over.
        if user is not None and (user.role != User.Role.PATIENT or hasattr(user, "patient_profile")):
            raise Conflict(f"The username {patient.patient_id} is already used by another account.")
        user = user or User(username=patient.patient_id, role=User.Role.PATIENT)

    password = generate_temp_password()
    user.first_name = patient.first_name
    user.last_name = patient.last_name
    user.email = login_email(patient, user)
    user.must_change_password = True
    user.set_password(password)
    user.save()
    blacklist_all_tokens(user)  # sessions opened with an earlier password end here

    if patient.user_id != user.pk:
        patient.user = user
        patient.save(update_fields=["user", "updated_at"])
    return password
