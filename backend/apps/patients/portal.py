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
    user.email = patient.email
    user.must_change_password = True
    user.set_password(password)
    user.save()
    blacklist_all_tokens(user)  # sessions opened with an earlier password end here

    if patient.user_id != user.pk:
        patient.user = user
        patient.save(update_fields=["user", "updated_at"])
    return password
