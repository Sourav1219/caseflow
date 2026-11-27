"""Shared fixtures for API tests."""
import datetime
from typing import Any

from django.core.cache import cache
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import AccessToken

from apps.accounts.models import DoctorProfile, User
from apps.appointments.models import Appointment
from apps.cases.models import Visit
from apps.patients.models import Patient

PASSWORD = "Str0ng-Pass!42"


def make_user(username: str, role: str, **extra: Any) -> User:
    return User.objects.create_user(
        username=username, password=PASSWORD, role=role, email=f"{username}@example.com",
        first_name=username.capitalize(), **extra,
    )


def make_patient(phone: str = "9876500001", **extra: Any) -> Patient:
    defaults: dict[str, Any] = {
        "first_name": "Meera", "last_name": "Joshi", "date_of_birth": datetime.date(1988, 3, 14),
        "gender": Patient.Gender.FEMALE, "phone": phone,
    }
    defaults.update(extra)
    return Patient.objects.create(**defaults)


class APITestBase(APITestCase):
    """Users for every role, one patient (with a portal login), a draft visit and an appointment."""

    admin: User
    doctor: User
    doctor2: User
    receptionist: User
    patient_user: User
    patient: Patient
    visit: Visit

    @classmethod
    def setUpTestData(cls) -> None:
        cls.admin = make_user("admin1", User.Role.ADMIN, is_staff=True)
        cls.doctor = make_user("doc1", User.Role.DOCTOR)
        cls.doctor2 = make_user("doc2", User.Role.DOCTOR)
        DoctorProfile.objects.create(user=cls.doctor, qualification="MBBS, MD", registration_number="REG-1")
        cls.receptionist = make_user("recep1", User.Role.RECEPTIONIST)
        cls.patient_user = make_user("pat1", User.Role.PATIENT)
        cls.patient = make_patient(user=cls.patient_user)
        cls.visit = Visit.objects.create(
            patient=cls.patient, doctor=cls.doctor, doctor_private_notes="Suspect anxiety; do not share.",
        )

    def setUp(self) -> None:
        cache.clear()  # login throttle counters live in the cache

    def auth(self, user: User) -> None:
        """Log in by setting the access cookie directly (the login endpoint itself is tested separately)."""
        self.client.cookies["access"] = str(AccessToken.for_user(user))

    def book(self, status: str = Appointment.Status.CONFIRMED, start: datetime.time = datetime.time(10, 0),
             **extra: Any) -> Appointment:
        values: dict[str, Any] = {
            "patient": self.patient, "doctor": self.doctor, "date": datetime.date(2026, 12, 1),
            "start_time": start, "end_time": (datetime.datetime.combine(datetime.date.today(), start)
                                              + datetime.timedelta(minutes=15)).time(),
            "status": status, "source": Appointment.Source.PHONE,
        }
        values.update(extra)
        return Appointment.objects.create(**values)
