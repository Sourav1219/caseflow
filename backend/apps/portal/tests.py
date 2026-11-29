"""Patient portal: a patient reaches only their own record (another patient's is a 404, so its
existence isn't revealed), private notes never appear, and bookings follow the clinic's rules."""
import datetime
import shutil
import tempfile
from typing import Any

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework import status

from apps.appointments.models import Appointment, DoctorSchedule
from apps.cases.models import Diagnosis, Examination, Visit
from apps.clinic.models import ClinicSettings
from apps.core.testing import APITestBase, make_patient, make_user
from apps.documents.models import PatientDocument
from apps.prescriptions.models import Prescription, PrescriptionItem

PDF = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n"
SECRET = "Suspect anxiety; do not share."
TEMP_MEDIA = tempfile.mkdtemp()


@override_settings(MEDIA_ROOT=TEMP_MEDIA)
class PortalTests(APITestBase):
    @classmethod
    def tearDownClass(cls) -> None:
        super().tearDownClass()
        shutil.rmtree(TEMP_MEDIA, ignore_errors=True)

    def setUp(self) -> None:
        super().setUp()
        self.mine = self.completed_visit(self.patient)
        self.other_user = make_user("pat2", "PATIENT")
        self.other = make_patient(phone="9876500066", first_name="Asha", user=self.other_user)
        self.theirs = self.completed_visit(self.other)
        self.their_doc = PatientDocument.objects.create(
            patient=self.other, title="Their report", file=SimpleUploadedFile("their.pdf", PDF))
        self.auth(self.patient_user)

    def completed_visit(self, patient: Any) -> Visit:
        visit = Visit.objects.create(patient=patient, doctor=self.doctor, status="COMPLETED",
                                     completed_at=timezone.now(), doctor_private_notes=SECRET, advice="Rest")
        Diagnosis.objects.create(visit=visit, description="Viral fever")
        Examination.objects.create(visit=visit, general_examination="Afebrile", body_map=[{"view": "front", "x": 0.5,
                                   "y": 0.5, "label": "Left knee"}], systemic_examination={"cns": "Normal reflexes"})
        prescription = Prescription.objects.create(visit=visit, created_by=self.doctor)
        PrescriptionItem.objects.create(prescription=prescription, drug_name="Paracetamol 650 mg")
        return visit

    def test_another_patients_records_are_404_not_403(self) -> None:
        their_rx = Prescription.objects.get(visit=self.theirs)
        for url in (
            reverse("portal-visit-detail", args=[self.theirs.pk]),
            reverse("portal-visit-detail", args=[self.visit.pk]),  # my own draft: not shown either
            reverse("prescription-pdf", args=[their_rx.pk]),
            reverse("portal-document-download", args=[self.their_doc.pk]),
            reverse("portal-document-thumbnail", args=[self.their_doc.pk]),
        ):
            self.assertEqual(self.client.get(url).status_code, status.HTTP_404_NOT_FOUND, url)
        delete = self.client.delete(reverse("portal-document-detail", args=[self.their_doc.pk]))
        self.assertEqual(delete.status_code, status.HTTP_404_NOT_FOUND)
        cancel = self.client.post(reverse("portal-appointment-cancel", args=[
            self.book(Appointment.Status.CONFIRMED, patient=self.other).pk]))
        self.assertEqual(cancel.status_code, status.HTTP_404_NOT_FOUND)
        own_rx = Prescription.objects.get(visit=self.mine)
        self.assertEqual(self.client.get(reverse("prescription-pdf", args=[own_rx.pk])).status_code, 200)

    def test_lists_hold_only_my_records_and_never_private_notes(self) -> None:
        for name in ("portal-visit-list", "portal-prescription-list", "portal-document-list",
                     "portal-appointment-list"):
            response = self.client.get(reverse(name))
            self.assertEqual(response.status_code, status.HTTP_200_OK, name)
            body = response.content.decode()
            self.assertNotIn("Asha", body)
            self.assertNotIn("Their report", body)
            self.assertNotIn(SECRET, body)
        visits = self.client.get(reverse("portal-visit-list")).data
        self.assertEqual([v["id"] for v in visits], [self.mine.pk])
        detail = self.client.get(reverse("portal-visit-detail", args=[self.mine.pk]))
        body = detail.content.decode()
        for hidden in (SECRET, "doctor_private_notes", "Left knee", "Normal reflexes", "review_of_systems"):
            self.assertNotIn(hidden, body)
        self.assertEqual(detail.data["examination_summary"], "Afebrile")
        self.assertEqual(detail.data["medicines"][0]["drug_name"], "Paracetamol 650 mg")

    def test_profile_edits_only_contact_fields(self) -> None:
        url = reverse("portal-me")
        response = self.client.patch(url, {"first_name": "Hacker", "date_of_birth": "2000-01-01",
                                           "address": "12 MG Road", "emergency_contact_name": "Ravi"})
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.patient.refresh_from_db()
        self.assertEqual((self.patient.first_name, self.patient.address), ("Meera", "12 MG Road"))
        self.assertEqual(self.patient.date_of_birth, datetime.date(1988, 3, 14))
        taken = self.client.patch(url, {"phone": self.other.phone})
        self.assertEqual(taken.status_code, status.HTTP_400_BAD_REQUEST)

    def test_documents_upload_own_and_delete_only_own(self) -> None:
        staff_doc = PatientDocument.objects.create(patient=self.patient, title="CBC from the clinic",
                                                   file=SimpleUploadedFile("cbc.pdf", PDF))
        upload = self.client.post(reverse("portal-document-list"), {
            "title": "Old report", "category": "LAB", "file": SimpleUploadedFile("old.pdf", PDF),
            "patient": self.other.pk}, format="multipart")
        self.assertEqual(upload.status_code, status.HTTP_201_CREATED, upload.data)
        mine = PatientDocument.objects.get(pk=upload.data["id"])
        self.assertEqual((mine.patient, mine.uploaded_by_patient), (self.patient, True))  # patient field ignored
        titles = [d["title"] for d in self.client.get(reverse("portal-document-list")).data]
        self.assertEqual(sorted(titles), ["CBC from the clinic", "Old report"])
        self.assertEqual(self.client.delete(reverse("portal-document-detail", args=[staff_doc.pk])).status_code,
                         status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.delete(reverse("portal-document-detail", args=[mine.pk])).status_code,
                         status.HTTP_204_NO_CONTENT)

    def test_request_and_cancel_an_appointment(self) -> None:
        clinic = ClinicSettings.load()
        clinic.working_days = list(range(7))
        clinic.save()
        day = timezone.localdate() + datetime.timedelta(days=3)
        DoctorSchedule.objects.create(doctor=self.doctor, weekday=day.weekday(), start_time=datetime.time(10, 0),
                                      end_time=datetime.time(11, 0))
        slots = self.client.get(reverse("portal-slots"), {"doctor": self.doctor.pk, "date": day}).data
        self.assertEqual(slots[0]["start_time"], "10:00:00")
        doctors = self.client.get(reverse("portal-doctors")).data
        self.assertIn(day.weekday(), next(d for d in doctors if d["id"] == self.doctor.pk)["working_days"])
        url = reverse("portal-appointment-list")
        body = {"doctor": self.doctor.pk, "date": day.isoformat(), "start_time": "10:00", "reason": "Cough"}
        created = self.client.post(url, body)
        self.assertEqual(created.status_code, status.HTTP_201_CREATED, created.data)
        self.assertEqual((created.data["status"], created.data["source"]), ("REQUESTED", "PORTAL"))
        self.assertEqual(self.client.post(url, {**body, "start_time": "10:15"}).status_code, 400)  # same day
        self.auth(self.other_user)
        self.assertEqual(self.client.post(url, body).status_code, 400)  # slot taken
        self.assertEqual(self.client.post(url, {**body, "start_time": "10:07"}).status_code, 400)  # not a slot
        self.auth(self.patient_user)
        cancel = self.client.post(reverse("portal-appointment-cancel", args=[created.data["id"]]))
        self.assertEqual(cancel.data["status"], "CANCELLED")
        appt = Appointment.objects.get(pk=created.data["id"])
        appt.status = Appointment.Status.CHECKED_IN
        appt.save()
        self.assertEqual(self.client.post(reverse("portal-appointment-cancel", args=[appt.pk])).status_code, 400)

    def test_staff_cannot_use_the_portal(self) -> None:
        self.auth(self.doctor)
        self.assertEqual(self.client.get(reverse("portal-visit-list")).status_code, status.HTTP_403_FORBIDDEN)
