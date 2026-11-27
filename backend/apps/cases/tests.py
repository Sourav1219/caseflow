"""Vitals BMI tests."""
import datetime
from decimal import Decimal

from django.test import TestCase

from apps.accounts.models import User
from apps.patients.models import Patient

from .models import Visit, Vitals


class BmiTests(TestCase):
    def test_compute_bmi(self) -> None:
        self.assertEqual(Vitals.compute_bmi(70, 175), Decimal("22.9"))
        self.assertEqual(Vitals.compute_bmi(Decimal("82.5"), Decimal("168.0")), Decimal("29.2"))

    def test_missing_values_give_none(self) -> None:
        self.assertIsNone(Vitals.compute_bmi(70, None))
        self.assertIsNone(Vitals.compute_bmi(None, 175))

    def test_bmi_set_on_save_and_updated(self) -> None:
        doctor = User.objects.create_user("doc", password="x", role=User.Role.DOCTOR)
        patient = Patient.objects.create(
            first_name="Ravi", date_of_birth=datetime.date(1985, 1, 1), gender="MALE", phone="9811111111"
        )
        visit = Visit.objects.create(patient=patient, doctor=doctor)
        vitals = Vitals.objects.create(visit=visit, weight_kg=Decimal("70"), height_cm=Decimal("175"))
        vitals.refresh_from_db()
        self.assertEqual(vitals.bmi, Decimal("22.9"))

        vitals.weight_kg = Decimal("80")
        vitals.save()
        vitals.refresh_from_db()
        self.assertEqual(vitals.bmi, Decimal("26.1"))
