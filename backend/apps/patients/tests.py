"""Patient ID generation tests."""
import datetime
from unittest import mock

from django.test import TestCase

from .models import Patient, PatientIdSequence


def make_patient(phone: str) -> Patient:
    return Patient.objects.create(
        first_name="Asha",
        last_name="Rao",
        date_of_birth=datetime.date(1990, 5, 17),
        gender=Patient.Gender.FEMALE,
        phone=phone,
    )


class PatientIdTests(TestCase):
    @mock.patch("apps.patients.models.current_year", return_value=2026)
    def test_format(self, _year: mock.Mock) -> None:
        patient = make_patient("9800000001")
        self.assertRegex(patient.patient_id, r"^PCT-\d{4}-\d{4}$")
        self.assertEqual(patient.patient_id, "PCT-2026-0001")

    @mock.patch("apps.patients.models.current_year", return_value=2026)
    def test_sequential_within_year(self, _year: mock.Mock) -> None:
        ids = [make_patient(f"980000000{i}").patient_id for i in range(1, 4)]
        self.assertEqual(ids, ["PCT-2026-0001", "PCT-2026-0002", "PCT-2026-0003"])

    def test_sequence_resets_each_year(self) -> None:
        with mock.patch("apps.patients.models.current_year", return_value=2026):
            make_patient("9800000001")
            last_2026 = make_patient("9800000002")
        with mock.patch("apps.patients.models.current_year", return_value=2027):
            first_2027 = make_patient("9800000003")
        self.assertEqual(last_2026.patient_id, "PCT-2026-0002")
        self.assertEqual(first_2027.patient_id, "PCT-2027-0001")
        self.assertEqual(PatientIdSequence.objects.get(year=2026).last_number, 2)

    @mock.patch("apps.patients.models.current_year", return_value=2026)
    def test_id_not_changed_on_resave(self, _year: mock.Mock) -> None:
        patient = make_patient("9800000001")
        patient.city = "Pune"
        patient.save()
        patient.refresh_from_db()
        self.assertEqual(patient.patient_id, "PCT-2026-0001")

    def test_age(self) -> None:
        patient = make_patient("9800000001")
        with mock.patch("apps.patients.models.timezone.localdate", return_value=datetime.date(2026, 5, 16)):
            self.assertEqual(patient.age, 35)
        with mock.patch("apps.patients.models.timezone.localdate", return_value=datetime.date(2026, 5, 17)):
            self.assertEqual(patient.age, 36)
