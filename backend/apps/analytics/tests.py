"""Analytics: correct numbers, doctor scoping, permissions, and a fixed query count."""
import datetime

from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.urls import reverse
from django.utils import timezone
from rest_framework import status

from apps.appointments.models import Appointment
from apps.cases.models import ChiefComplaint, Diagnosis, Visit
from apps.core.testing import APITestBase, make_patient
from apps.patients.models import Patient

URL = reverse("analytics-overview")


class AnalyticsTests(APITestBase):
    today = timezone.localdate()

    def completed(self, patient: Patient, doctor=None, days_ago: int = 0, follow_up: bool = False,
                  minutes: int = 20, complaints: tuple[str, ...] = (), diagnoses: tuple[str, ...] = ()) -> Visit:
        done = timezone.now() - datetime.timedelta(days=days_ago)
        visit = Visit.objects.create(
            patient=patient, doctor=doctor or self.doctor, status=Visit.Status.COMPLETED,
            visit_type=Visit.VisitType.FOLLOW_UP if follow_up else Visit.VisitType.NEW,
            started_at=done - datetime.timedelta(minutes=minutes), completed_at=done,
        )
        for text in complaints:
            ChiefComplaint.objects.create(visit=visit, complaint=text)
        for text in diagnoses:
            Diagnosis.objects.create(visit=visit, description=text)
        return visit

    def seed(self, count: int, offset: int = 0) -> None:
        """`count` patients, each with two visits (one per doctor), complaints and diagnoses."""
        for index in range(offset, offset + count):
            patient = make_patient(phone=f"98000{index:05d}", first_name=f"P{index}",
                                   date_of_birth=datetime.date(1960 + index % 60, 1, 1),
                                   gender="MALE" if index % 2 else "FEMALE")
            self.completed(patient, days_ago=index % 5, complaints=("Fever", "cough"), diagnoses=("Viral fever",))
            self.completed(patient, doctor=self.doctor2, days_ago=1, follow_up=True, complaints=("Fever ",))

    def overview(self, **params: str) -> dict:
        response = self.client.get(URL, params)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        return response.data

    def test_clinic_numbers(self) -> None:
        child = make_patient(phone="9800000101", date_of_birth=self.today.replace(year=self.today.year - 5))
        self.completed(child, minutes=10, complaints=("Fever", "Cough"), diagnoses=("Viral fever",))
        self.completed(child, days_ago=2, follow_up=True, minutes=30, complaints=("fever",))
        self.completed(self.patient, doctor=self.doctor2, days_ago=40)  # outside the 30 days
        self.book(date=self.today - datetime.timedelta(days=1), status=Appointment.Status.NO_SHOW)
        self.book(date=self.today - datetime.timedelta(days=1), status=Appointment.Status.COMPLETED,
                  start=datetime.time(11, 0))
        self.auth(self.admin)
        data = self.overview()
        totals = data["totals"]
        self.assertEqual((totals["visits"], totals["patients"]), (2, 1))
        self.assertEqual(totals["follow_up_rate"], 0.5)
        self.assertEqual(totals["no_show_rate"], 0.5)
        self.assertEqual(totals["avg_consultation_minutes"], 20.0)
        self.assertEqual(totals["new_patients"], Patient.objects.count())  # all created today
        self.assertEqual(len(data["per_day"]), 30)
        today_row = data["per_day"][-1]
        self.assertEqual((today_row["date"], today_row["visits"], today_row["new"]), (self.today.isoformat(), 1, 1))
        self.assertEqual(data["top_complaints"][0], {"label": "Fever", "count": 2})  # case ignored
        self.assertEqual(data["top_diagnoses"], [{"label": "Viral fever", "count": 1}])
        self.assertEqual(data["gender"], [{"gender": "FEMALE", "count": 1}])
        self.assertEqual(data["age_bands"][0], {"band": "0–12", "count": 1})
        self.assertEqual(data["age_gender"][0], {"band": "0–12", "counts": {"MALE": 0, "FEMALE": 1, "OTHER": 0}})
        self.assertEqual(sum(sum(row["counts"].values()) for row in data["age_gender"]), totals["patients"])
        self.assertEqual(data["clinic"]["slot_minutes"], 15)
        self.assertEqual(data["clinic"]["working_days"], sorted(data["clinic"]["working_days"]))
        self.assertEqual([row["visits"] for row in data["per_doctor"]], [2])
        self.assertEqual(totals["active_staff"], 3)

    def test_first_time_and_new_patients(self) -> None:
        """Patients seen split into first-time and returning; new patients (registrations) per day."""
        old = make_patient(phone="9800000201")
        self.completed(old, days_ago=40)
        self.completed(old, days_ago=3, follow_up=True)  # returning
        fresh = make_patient(phone="9800000202")
        self.completed(fresh, days_ago=1)  # first time
        Patient.objects.filter(pk=old.pk).update(created_at=timezone.now() - datetime.timedelta(days=60))
        Patient.objects.filter(pk=self.patient.pk).update(created_at=timezone.now() - datetime.timedelta(days=60))
        Patient.objects.filter(pk=fresh.pk).update(created_at=timezone.now() - datetime.timedelta(days=1))
        make_patient(phone="9800000203")  # registered today, not seen yet
        self.auth(self.admin)
        data = self.overview()
        totals = data["totals"]
        self.assertEqual((totals["patients"], totals["first_time_patients"], totals["new_patients"]), (2, 1, 2))
        self.assertEqual(sum(day["new_patients"] for day in data["per_day"]), 2)
        self.assertEqual(data["per_day"][-1]["new_patients"], 1)
        self.assertEqual(data["previous"]["first_time_patients"], 1)  # the visit 40 days ago
        self.auth(self.doctor)
        totals = self.overview()["totals"]
        self.assertEqual((totals["first_time_patients"], totals["new_patients"]), (1, 1))

    def test_complaint_links(self) -> None:
        """Complaint-to-diagnosis pairs on the same visit; weaker ones gathered into "other"."""
        for _ in range(3):
            self.completed(self.patient, complaints=("Fever",), diagnoses=("Viral fever",))
        self.completed(self.patient, complaints=("fever ", "Cough"), diagnoses=("Acute URTI",))
        self.completed(self.patient, complaints=("Cough",))  # no diagnosis: no link
        for i in range(6):  # six one-off complaints: the weakest go to "other"
            self.completed(self.patient, complaints=(f"Rare {i}",), diagnoses=(f"Dx {i}",))
        self.auth(self.admin)
        links = self.overview()["complaint_links"]
        pairs = {(link["complaint"], link["diagnosis"]): link["count"] for link in links}
        self.assertEqual(pairs[("Fever", "Viral fever")], 3)
        self.assertEqual(pairs[("Fever", "Acute URTI")], 1)
        self.assertEqual(pairs[("Cough", "Acute URTI")], 1)
        named = {link["complaint"] for link in links if link["complaint"]}
        self.assertEqual(len(named), 6)  # Fever, Cough and four of the rare ones
        self.assertIn(None, {link["complaint"] for link in links})
        self.assertEqual(sum(link["count"] for link in links), 3 + 2 + 6)
        self.auth(self.doctor2)
        self.assertEqual(self.overview()["complaint_links"], [])

    def test_doctor_sees_only_their_own(self) -> None:
        self.completed(self.patient, complaints=("Headache",))
        self.completed(make_patient(phone="9800000102"), doctor=self.doctor2, complaints=("Rash",))
        self.auth(self.doctor2)
        data = self.overview()
        self.assertEqual(data["scope"], "doctor")
        self.assertEqual(data["totals"]["visits"], 1)
        self.assertEqual(data["totals"]["new_patients"], 1)
        self.assertIsNone(data["totals"]["active_staff"])
        self.assertEqual(data["top_complaints"], [{"label": "Rash", "count": 1}])
        self.assertEqual([row["doctor"] for row in data["per_doctor"]], [self.doctor2.pk])

    def test_previous_period(self) -> None:
        """The previous period is the same length, just before; its visits only count there."""
        self.completed(self.patient, days_ago=3, complaints=("Cough",))
        self.completed(self.patient, days_ago=35, complaints=("Fever",))
        self.completed(self.patient, days_ago=40, follow_up=True, complaints=("Fever",))
        self.completed(self.patient, days_ago=70)  # before both periods
        self.auth(self.admin)
        data = self.overview()
        start = self.today - datetime.timedelta(days=29)
        self.assertEqual(data["previous_range"], {
            "from": (start - datetime.timedelta(days=30)).isoformat(),
            "to": (start - datetime.timedelta(days=1)).isoformat(),
        })
        self.assertEqual(data["totals"]["visits"], 1)
        self.assertEqual(data["previous"]["visits"], 2)
        self.assertEqual(data["previous"]["follow_up_rate"], 0.5)
        self.assertEqual(data["previous_top_complaints"], [{"label": "Fever", "count": 2}])
        week = self.overview(**{"from": "2026-11-10", "to": "2026-11-16"})
        self.assertEqual(week["previous_range"], {"from": "2026-11-03", "to": "2026-11-09"})

    def test_range_validation_and_permissions(self) -> None:
        self.auth(self.admin)
        self.assertEqual(self.client.get(URL, {"from": "2026-12-01", "to": "2026-11-01"}).status_code, 400)
        self.assertEqual(self.client.get(URL, {"from": "2024-01-01", "to": "2026-01-01"}).status_code, 400)
        data = self.overview(**{"from": "2026-11-01", "to": "2026-11-07"})
        self.assertEqual(len(data["per_day"]), 7)
        for user in (self.receptionist, self.patient_user):
            self.auth(user)
            self.assertEqual(self.client.get(URL).status_code, status.HTTP_403_FORBIDDEN)

    def test_query_count_does_not_grow_with_data(self) -> None:
        self.auth(self.admin)
        self.seed(2)
        self.overview()  # the first call creates the clinic settings row; measure steady state
        with CaptureQueriesContext(connection) as small:
            self.overview()
        self.seed(25, offset=100)
        with self.assertNumQueries(len(small.captured_queries)):
            data = self.overview()
        self.assertEqual(data["totals"]["visits"], 54)
        # 13 for the period, 5 for the previous period of the same length, 1 for clinic settings.
        self.assertLessEqual(len(small.captured_queries), 19)
