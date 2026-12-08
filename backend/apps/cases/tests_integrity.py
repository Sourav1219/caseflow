"""Visits stay whole: parallel saves, a case started before check-in, who may create a visit, follow-up
completion, and bookings that were cancelled while the doctor wrote."""
import datetime

from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from django.utils import timezone
from rest_framework import status

from apps.appointments.models import Appointment
from apps.core.testing import APITestBase, make_patient

from .models import ChiefComplaint, Visit
from .serializers import VisitDetailSerializer

FILLED = {"vitals": {"pulse": 80}, "chief_complaints": [{"complaint": "Fever"}],
          "diagnoses": [{"description": "Viral fever"}]}


class ParallelSaveTests(APITestBase):
    def test_a_save_that_started_earlier_does_not_put_back_old_values(self) -> None:
        """The plan step saves diagnoses and plan separately; both can be in flight at once."""
        self.auth(self.doctor)
        stale = Visit.objects.get(pk=self.visit.pk)  # the diagnoses save read the visit first...
        self.client.patch(reverse("visit-detail", args=[self.visit.pk]),
                          {"advice": "Drink fluids", "investigations_advised": "CBC"}, format="json")
        late = VisitDetailSerializer(stale, data={"diagnoses": [{"description": "Viral fever"}]}, partial=True)
        late.is_valid(raise_exception=True)
        late.save()  # ...and finished after the plan save
        visit = Visit.objects.get(pk=self.visit.pk)
        self.assertEqual((visit.advice, visit.investigations_advised), ("Drink fluids", "CBC"))
        self.assertEqual([d.description for d in visit.diagnoses.all()], ["Viral fever"])

    def test_a_save_after_completion_is_refused(self) -> None:
        stale = Visit.objects.get(pk=self.visit.pk)
        Visit.objects.filter(pk=self.visit.pk).update(status=Visit.Status.COMPLETED)
        late = VisitDetailSerializer(stale, data={"advice": "Late"}, partial=True)
        late.is_valid(raise_exception=True)
        with self.assertRaises(Exception) as caught:
            late.save()
        self.assertEqual(getattr(caught.exception, "status_code", None), status.HTTP_409_CONFLICT)


class StartBeforeCheckInTests(APITestBase):
    def setUp(self) -> None:
        super().setUp()
        Visit.objects.filter(pk=self.visit.pk).delete()
        self.appt = self.book(date=timezone.localdate(), start=datetime.time(23, 30))

    def start_case(self) -> int:
        self.auth(self.doctor)
        response = self.client.post(reverse("patient-start-visit", args=[self.patient.pk]))
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        return int(response.data["id"])

    def test_start_case_takes_over_todays_booking(self) -> None:
        visit_id = self.start_case()
        self.appt.refresh_from_db()
        self.assertEqual(Visit.objects.get(pk=visit_id).appointment_id, self.appt.pk)
        self.assertEqual(self.appt.status, Appointment.Status.IN_CONSULTATION)
        self.assertIsNotNone(self.appt.checked_in_at)
        self.client.patch(reverse("visit-detail", args=[visit_id]), FILLED, format="json")
        self.assertEqual(self.client.post(reverse("visit-complete", args=[visit_id])).status_code, 200)
        self.appt.refresh_from_db()
        self.assertEqual(self.appt.status, Appointment.Status.COMPLETED)

    def test_walk_in_after_start_case_reuses_the_draft(self) -> None:
        self.appt.status = Appointment.Status.CANCELLED  # no booking today: the doctor starts anyway
        self.appt.save()
        self.patient.created_by = self.doctor  # still one of Dr 1's patients
        self.patient.save(update_fields=["created_by"])
        visit_id = self.start_case()
        self.auth(self.receptionist)
        walk_in = self.client.post(reverse("appointment-walk-in"),
                                   {"patient": self.patient.pk, "doctor": self.doctor.pk, "reason": "Fever"})
        self.assertEqual(walk_in.data["visit_id"], visit_id)
        self.assertEqual(walk_in.data["status"], Appointment.Status.IN_CONSULTATION)  # already being seen
        self.assertEqual(Visit.objects.filter(patient=self.patient, status=Visit.Status.DRAFT).count(), 1)


class CreateVisitScopeTests(APITestBase):
    def test_creating_a_visit_is_no_way_into_another_doctors_patient(self) -> None:
        self.auth(self.doctor2)
        response = self.client.post(reverse("visit-list"), {"patient": self.patient.pk}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.client.get(reverse("patient-detail", args=[self.patient.pk])).status_code, 404)
        archived = make_patient(phone="9876500333", created_by=self.doctor2, archived_at=timezone.now())
        response = self.client.post(reverse("visit-list"), {"patient": archived.pk}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class FollowUpCompletionTests(APITestBase):
    def setUp(self) -> None:
        super().setUp()
        Visit.objects.filter(pk=self.visit.pk).delete()
        done = Visit.objects.create(patient=self.patient, doctor=self.doctor, status=Visit.Status.COMPLETED,
                                    completed_at=timezone.now())
        ChiefComplaint.objects.create(visit=done, complaint="Cough")
        self.auth(self.doctor)
        self.visit_id = self.client.post(reverse("patient-follow-up", args=[self.patient.pk])).data["id"]
        self.detail = reverse("visit-detail", args=[self.visit_id])
        self.client.patch(self.detail, {"vitals": {"pulse": 80}, "diagnoses": [{"description": "Better"}]},
                          format="json")

    def test_untouched_progress_is_not_enough(self) -> None:
        response = self.client.post(reverse("visit-complete", args=[self.visit_id]))
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual([item["section"] for item in response.data["missing"]], ["complaint_progress"])
        self.assertNotIn(2, self.client.get(reverse("visit-drafts")).data[0]["steps_done"])

    def test_answering_same_counts(self) -> None:
        self.client.patch(self.detail, {"complaint_progress": [{"complaint_text": "Cough", "status": "SAME"}]},
                          format="json")
        self.assertIn(2, self.client.get(reverse("visit-drafts")).data[0]["steps_done"])
        self.assertEqual(self.client.post(reverse("visit-complete", args=[self.visit_id])).status_code, 200)


class CancelledBookingTests(APITestBase):
    def test_completing_the_visit_leaves_a_cancelled_booking_cancelled(self) -> None:
        Visit.objects.filter(pk=self.visit.pk).delete()
        appt = self.book(date=timezone.localdate(), start=datetime.time(23, 15))
        self.auth(self.receptionist)
        self.client.post(reverse("appointment-transition", args=[appt.pk]), {"to": "CHECKED_IN"})
        visit_id = Visit.objects.get(appointment=appt).pk
        self.auth(self.doctor)
        self.client.patch(reverse("visit-detail", args=[visit_id]), FILLED, format="json")
        self.auth(self.receptionist)
        self.client.post(reverse("appointment-transition", args=[appt.pk]), {"to": "CANCELLED"})
        self.auth(self.doctor)
        self.assertEqual(self.client.post(reverse("visit-complete", args=[visit_id])).status_code, 200)
        appt.refresh_from_db()
        self.assertEqual(appt.status, Appointment.Status.CANCELLED)


class DocumentUploadScopeTests(APITestBase):
    def upload(self, patient_pk: int) -> int:
        file = SimpleUploadedFile("report.pdf", b"%PDF-1.4\n%test\n", content_type="application/pdf")
        return self.client.post("/api/documents/", {"patient": patient_pk, "title": "CBC", "category": "LAB",
                                                    "file": file}, format="multipart").status_code

    def test_only_patients_you_can_open(self) -> None:
        self.auth(self.doctor2)
        self.assertEqual(self.upload(self.patient.pk), status.HTTP_400_BAD_REQUEST)
        self.auth(self.doctor)
        self.assertEqual(self.upload(self.patient.pk), status.HTTP_201_CREATED)
        self.auth(self.receptionist)  # the front desk files reports for every patient...
        self.assertEqual(self.upload(self.patient.pk), status.HTTP_201_CREATED)
        archived = make_patient(phone="9876500444", archived_at=timezone.now())
        self.assertEqual(self.upload(archived.pk), status.HTTP_400_BAD_REQUEST)  # ...but not archived ones
