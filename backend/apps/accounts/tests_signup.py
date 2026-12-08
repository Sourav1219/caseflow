"""Patient sign-up: who may sign up, the checks on each field, the login it makes and the rate limit."""
import datetime
from typing import Any

from django.core.cache import cache
from django.urls import reverse
from django.utils import timezone
from rest_framework import status

from apps.audit.models import AuditLog
from apps.core.testing import APITestBase
from apps.patients.models import Patient

from .models import User

SIGNUP = reverse("auth-signup")


def form(**extra: Any) -> dict[str, Any]:
    values: dict[str, Any] = {
        "first_name": "Kavya", "last_name": "Rao", "date_of_birth": "1994-06-02", "gender": "FEMALE",
        "phone": "+91 98450 12345", "email": "Kavya.Rao@example.com", "password": "Monsoon-Lantern-71",
        "accept_terms": True,
    }
    values.update(extra)
    return values


class SignupTests(APITestBase):
    def test_signup_creates_patient_and_login_and_signs_in(self) -> None:
        response = self.client.post(SIGNUP, form(), format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        patient = Patient.objects.get(phone="9845012345")  # stored as 10 digits
        self.assertEqual(response.data["patient_id"], patient.patient_id)
        self.assertEqual(response.data["role"], "PATIENT")
        self.assertFalse(response.data["must_change_password"])
        user = User.objects.get(username=patient.patient_id)
        self.assertEqual((patient.user, patient.created_by, user.email), (user, user, "kavya.rao@example.com"))
        self.assertTrue(user.check_password("Monsoon-Lantern-71"))
        self.assertIn("access", response.cookies)
        self.assertEqual(self.client.get(reverse("auth-me")).data["username"], patient.patient_id)
        entry = AuditLog.objects.get(action="CREATE", user=user)
        self.assertEqual(entry.details, {"event": "self_signup"})
        # Signs in again with the email.
        self.client.cookies.clear()
        login = self.client.post(reverse("auth-login"),
                                 {"username_or_email": "KAVYA.RAO@example.com", "password": "Monsoon-Lantern-71"})
        self.assertEqual(login.status_code, status.HTTP_200_OK)

    def test_every_rule(self) -> None:
        cases: list[tuple[dict[str, Any], str]] = [
            ({"first_name": "  "}, "first_name"),
            ({"first_name": "K4vya"}, "first_name"),
            ({"last_name": "Rao!"}, "last_name"),
            ({"date_of_birth": (timezone.localdate() + datetime.timedelta(days=1)).isoformat()}, "date_of_birth"),
            ({"date_of_birth": (timezone.localdate() - datetime.timedelta(days=365 * 10)).isoformat()},
             "date_of_birth"),
            ({"date_of_birth": "1890-01-01"}, "date_of_birth"),
            ({"gender": "X"}, "gender"),
            ({"phone": "12345"}, "phone"),
            ({"phone": "98765abc00"}, "phone"),
            ({"phone": self.patient.phone}, "phone"),  # already registered at the clinic
            ({"phone": f"+91 {self.patient.phone}"}, "phone"),  # the same number with the country code
            ({"email": "nope"}, "email"),
            ({"email": "DOC1@example.com"}, "email"),  # a staff account's email
            ({"email": ""}, "email"),
            ({"password": ""}, "password"),
            ({"password": "12345678"}, "password"),
            ({"password": "Kavya.Rao@example.com"}, "password"),  # the email itself
            ({"accept_terms": False}, "accept_terms"),
        ]
        for change, field in cases:
            with self.subTest(field=field, change=change):
                cache.clear()  # every attempt counts towards the sign-up limit
                response = self.client.post(SIGNUP, form(**change), format="json")
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertIn(field, response.data["errors"])
        self.assertFalse(Patient.objects.filter(first_name="Kavya").exists())

    def test_signup_is_throttled(self) -> None:
        for n in range(11):
            response = self.client.post(SIGNUP, form(phone=f"98450{n:05d}", email=f"k{n}@example.com"),
                                        format="json")
            self.client.cookies.clear()
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
