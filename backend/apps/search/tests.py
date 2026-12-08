"""Global search: grouping, role rules, archived patients, minimum length."""
import datetime

from django.urls import reverse
from django.utils import timezone
from rest_framework import status

from apps.appointments.models import Appointment
from apps.cases.models import Diagnosis, Visit
from apps.core.testing import APITestBase, make_patient

URL = reverse("search")


class SearchTests(APITestBase):
    @classmethod
    def setUpTestData(cls) -> None:
        super().setUpTestData()
        visit = Visit.objects.create(patient=cls.patient, doctor=cls.doctor, status=Visit.Status.COMPLETED,
                                     completed_at=timezone.now())
        Diagnosis.objects.create(visit=visit, description="Migraine without aura")

    def search(self, q: str) -> dict:
        response = self.client.get(URL, {"q": q})
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        return response.data

    def test_groups_for_a_doctor(self) -> None:
        self.book(date=timezone.localdate() + datetime.timedelta(days=1))
        self.book(date=timezone.localdate() - datetime.timedelta(days=1), start=datetime.time(11, 0))  # past
        self.auth(self.doctor)
        data = self.search("meera")
        self.assertEqual([row["id"] for row in data["patients"]], [self.patient.pk])
        self.assertEqual(len(data["appointments"]), 1)
        self.assertEqual(self.search("migraine")["visits"][0]["diagnoses"], ["Migraine without aura"])
        self.assertEqual(self.search(self.patient.patient_id[-4:])["patients"][0]["id"], self.patient.pk)
        self.assertEqual(self.search("meera joshi")["patients"][0]["id"], self.patient.pk)  # every word

    def test_receptionist_and_admin_get_no_visits(self) -> None:
        for user in (self.receptionist, self.admin):
            self.auth(user)
            self.assertEqual(self.search("migraine")["visits"], [])
        self.assertNotIn("has_allergy", self.search("meera")["patients"][0])  # admin: no medical fields

    def test_limits_archived_and_validation(self) -> None:
        for index in range(7):
            make_patient(phone=f"98111{index:05d}", first_name="Ravi")
        hidden = make_patient(phone="9811199999", first_name="Ravi")
        hidden.archived_at = timezone.now()
        hidden.save()
        self.auth(self.receptionist)
        rows = self.search("ravi")["patients"]
        self.assertEqual(len(rows), 5)
        self.assertNotIn(hidden.pk, [row["id"] for row in rows])
        self.assertEqual(self.client.get(URL, {"q": "r"}).status_code, status.HTTP_400_BAD_REQUEST)
        self.auth(self.patient_user)
        self.assertEqual(self.client.get(URL, {"q": "ravi"}).status_code, status.HTTP_403_FORBIDDEN)

    def test_cancelled_appointments_are_not_listed(self) -> None:
        self.book(date=timezone.localdate(), status=Appointment.Status.CANCELLED)
        self.auth(self.receptionist)
        self.assertEqual(self.search("meera")["appointments"], [])
