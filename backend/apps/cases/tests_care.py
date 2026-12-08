"""Each doctor works with their own patients (cases/care.py). Dr 1 has a draft with Meera (from the
shared fixtures); Dr 2 starts with nobody."""
import datetime
from typing import Any

from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from rest_framework import status

from apps.appointments.models import Appointment
from apps.core.testing import APITestBase, make_patient
from apps.documents.models import PatientDocument
from apps.prescriptions.models import Prescription

from .models import Visit


class DoctorSeparationTests(APITestBase):
    def ids(self, url: str, **params: Any) -> list[int]:
        data = self.client.get(url, params).data
        rows = data["results"] if isinstance(data, dict) and "results" in data else data
        return [row["id"] for row in rows]

    def test_patients_are_the_doctors_own(self) -> None:
        mine = make_patient(phone="9876500101", first_name="Arjun", created_by=self.doctor2)
        booked = make_patient(phone="9876500102", first_name="Neha")
        cancelled = make_patient(phone="9876500103", first_name="Omkar")
        self.book(patient=booked, doctor=self.doctor2, start=datetime.time(11, 0))
        self.book(Appointment.Status.CANCELLED, patient=cancelled, doctor=self.doctor2, start=datetime.time(11, 15))
        self.auth(self.doctor2)
        self.assertEqual(sorted(self.ids(reverse("patient-list"))), sorted([mine.pk, booked.pk]))
        # Someone else's patient: the record and its history don't exist for this doctor.
        self.assertEqual(self.client.get(reverse("patient-detail", args=[self.patient.pk])).status_code, 404)
        self.assertEqual(self.client.get(reverse("patient-allergy-list", args=[self.patient.pk])).status_code, 404)
        self.assertEqual(self.client.get(reverse("patient-visit-list", args=[self.patient.pk])).status_code, 404)
        # The front desk serves the whole clinic.
        self.auth(self.receptionist)
        self.assertIn(cancelled.pk, self.ids(reverse("patient-list")))
        self.assertIn(self.patient.pk, self.ids(reverse("patient-list")))

    def test_bookings_and_queue_are_the_doctors_own(self) -> None:
        today = datetime.date.today()
        own = self.book(date=today)
        other = self.book(date=today, doctor=self.doctor2, start=datetime.time(10, 30))
        self.auth(self.doctor2)
        self.assertEqual(self.ids(reverse("appointment-list")), [other.pk])
        self.assertEqual(self.ids(reverse("appointment-list"), doctor=self.doctor.pk), [])
        self.assertEqual(self.client.get(reverse("appointment-detail", args=[own.pk])).status_code, 404)
        queue = self.client.get(reverse("queue-today"), {"doctor": self.doctor.pk}).data
        self.assertEqual([row["id"] for row in queue["booked"]], [other.pk])
        # A doctor books only into their own diary.
        body = {"patient": self.patient.pk, "date": (today + datetime.timedelta(days=1)).isoformat(),
                "start_time": "11:00", "end_time": "11:15", "status": "CONFIRMED", "source": "PHONE"}
        self.assertEqual(self.client.post(reverse("appointment-list"), {**body, "doctor": self.doctor.pk},
                                          format="json").status_code, status.HTTP_403_FORBIDDEN)
        self.auth(self.receptionist)
        self.assertEqual(sorted(self.ids(reverse("appointment-list"))), sorted([own.pk, other.pk]))

    def test_shared_chart_reads_completed_visits_but_never_drafts_or_edits(self) -> None:
        done = Visit.objects.create(patient=self.patient, doctor=self.doctor, status=Visit.Status.COMPLETED,
                                    completed_at=datetime.datetime.now(datetime.UTC))
        Prescription.objects.create(visit=done, created_by=self.doctor)
        draft_rx = Prescription.objects.create(visit=self.visit, created_by=self.doctor)
        self.book(doctor=self.doctor2, start=datetime.time(12, 0))  # Meera now sees Dr 2 as well
        self.auth(self.doctor2)
        self.assertEqual(self.client.get(reverse("patient-detail", args=[self.patient.pk])).status_code, 200)
        self.assertEqual(self.ids(reverse("visit-list")), [done.pk])  # not Dr 1's draft
        self.assertEqual(self.client.get(reverse("visit-detail", args=[self.visit.pk])).status_code, 404)
        self.assertEqual(self.client.get(reverse("visit-detail", args=[done.pk])).status_code, 200)
        self.assertEqual([row["id"] for row in self.client.get(
            reverse("patient-visit-list", args=[self.patient.pk])).data], [done.pk])
        refused = self.client.patch(reverse("visit-detail", args=[done.pk]), {"advice": "x"}, format="json")
        self.assertEqual(refused.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn("Only Dr.", refused.data["detail"])
        self.assertEqual(self.client.put(reverse("visit-vitals", args=[done.pk]), {"pulse": 80},
                                         format="json").status_code, 403)
        rx_ids = self.ids(reverse("prescription-list"))
        self.assertIn(done.prescription.pk, rx_ids)
        self.assertNotIn(draft_rx.pk, rx_ids)

    def test_prescriptions_only_on_own_visits(self) -> None:
        self.book(doctor=self.doctor2, start=datetime.time(12, 0))
        self.auth(self.doctor2)
        response = self.client.post(reverse("prescription-list"), {"visit": self.visit.pk, "items": []},
                                    format="json")
        self.assertIn(response.status_code, (400, 403))
        self.assertFalse(Prescription.objects.filter(visit=self.visit).exists())

    def test_documents_and_search(self) -> None:
        PatientDocument.objects.create(patient=self.patient, title="X-ray", uploaded_by=self.doctor,
                                       file=SimpleUploadedFile("x.pdf", b"%PDF-1.4"))
        self.auth(self.doctor2)
        self.assertEqual(self.ids(reverse("document-list")), [])
        found = self.client.get(reverse("search"), {"q": "Meera"}).data
        self.assertEqual((found["patients"], found["appointments"]), ([], []))
        self.auth(self.doctor)
        self.assertEqual(len(self.ids(reverse("document-list"))), 1)
        self.assertEqual([p["id"] for p in self.client.get(reverse("search"), {"q": "Meera"}).data["patients"]],
                         [self.patient.pk])
