"""Token assignment and slot constraint tests."""
import datetime

from django.db import IntegrityError, transaction
from django.test import TestCase

from apps.accounts.models import User
from apps.patients.models import Patient

from .models import Appointment

TODAY = datetime.date(2026, 11, 30)


class AppointmentTokenTests(TestCase):
    def setUp(self) -> None:
        self.doctor = User.objects.create_user("doc", password="x", role=User.Role.DOCTOR)
        self.patients = [
            Patient.objects.create(
                first_name=f"P{i}", date_of_birth=datetime.date(1990, 1, 1), gender="MALE", phone=f"981000000{i}"
            )
            for i in range(4)
        ]

    def book(self, patient: Patient, hour: int, minute: int, **kwargs: object) -> Appointment:
        return Appointment.objects.create(
            patient=patient,
            doctor=self.doctor,
            date=TODAY,
            start_time=datetime.time(hour, minute),
            end_time=datetime.time(hour, minute + 15),
            **kwargs,
        )

    def test_requested_has_no_token(self) -> None:
        appt = self.book(self.patients[0], 10, 0, status=Appointment.Status.REQUESTED, source="PORTAL")
        self.assertIsNone(appt.token_number)

    def test_token_assigned_on_confirm_and_check_in(self) -> None:
        requested = self.book(self.patients[0], 10, 0, status=Appointment.Status.REQUESTED)
        checked_in = self.book(self.patients[1], 10, 15, status=Appointment.Status.CHECKED_IN)
        self.assertEqual(checked_in.token_number, 1)

        requested.status = Appointment.Status.CONFIRMED
        requested.save()
        self.assertEqual(requested.token_number, 2)

        # Moving on to later statuses keeps the same token.
        requested.status = Appointment.Status.CHECKED_IN
        requested.save()
        self.assertEqual(requested.token_number, 2)

    def test_booked_slot_is_unique_but_walk_in_and_cancelled_do_not_clash(self) -> None:
        self.book(self.patients[0], 10, 15, status=Appointment.Status.CONFIRMED)
        walk_in = self.book(self.patients[1], 10, 15, status=Appointment.Status.CHECKED_IN, source="WALK_IN")
        self.assertEqual(walk_in.token_number, 2)

        cancelled = self.book(self.patients[2], 10, 30, status=Appointment.Status.CONFIRMED)
        cancelled.status = Appointment.Status.CANCELLED
        cancelled.save()
        self.book(self.patients[3], 10, 30, status=Appointment.Status.CONFIRMED)  # slot freed

        with self.assertRaises(IntegrityError), transaction.atomic():
            self.book(self.patients[2], 10, 15, status=Appointment.Status.CONFIRMED, source="PHONE")
