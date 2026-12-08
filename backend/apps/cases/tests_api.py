"""Visit API tests: private notes, role limits, nested autosave, completed = read-only (409)."""
from typing import Any

from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIRequestFactory

from apps.audit.models import AuditLog
from apps.core.testing import APITestBase
from apps.prescriptions.models import Prescription

from .models import ChiefComplaint, Diagnosis, ReviewOfSystems, Visit, Vitals
from .serializers import VisitDetailSerializer


class PrivateNotesTests(APITestBase):
    def test_receptionist_cannot_read_visit_or_private_notes(self) -> None:
        self.auth(self.receptionist)
        response = self.client.get(reverse("visit-detail", args=[self.visit.pk]))
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertNotIn("Suspect anxiety", response.content.decode())

    def test_serializer_strips_private_notes_for_non_clinical_users(self) -> None:
        """Defence in depth: even if a future endpoint reuses the serializer, notes stay hidden."""
        request = APIRequestFactory().get("/")
        request.user = self.receptionist
        data = VisitDetailSerializer(self.visit, context={"request": request}).data
        self.assertNotIn("doctor_private_notes", data)
        request.user = self.doctor
        data = VisitDetailSerializer(self.visit, context={"request": request}).data
        self.assertEqual(data["doctor_private_notes"], "Suspect anxiety; do not share.")

    def test_doctor_sees_private_notes_admin_sees_no_visits(self) -> None:
        self.auth(self.doctor)
        response = self.client.get(reverse("visit-detail", args=[self.visit.pk]))
        self.assertEqual(response.data["doctor_private_notes"], "Suspect anxiety; do not share.")
        self.auth(self.admin)  # the admin runs the clinic but reads no medical records
        response = self.client.get(reverse("visit-detail", args=[self.visit.pk]))
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)


class VisitRoleTests(APITestBase):
    def test_receptionist_cannot_edit_diagnoses(self) -> None:
        self.auth(self.receptionist)
        response = self.client.patch(reverse("visit-detail", args=[self.visit.pk]),
                                     {"diagnoses": [{"description": "Viral fever"}]}, format="json")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertFalse(Diagnosis.objects.exists())

    def test_receptionist_records_vitals_only_through_vitals_endpoint(self) -> None:
        self.auth(self.receptionist)
        url = reverse("visit-vitals", args=[self.visit.pk])
        response = self.client.put(url, {"weight_kg": "70", "height_cm": "175", "bp_systolic": 120})
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["bmi"], "22.9")
        self.assertEqual(Vitals.objects.get(visit=self.visit).recorded_by, self.receptionist)
        self.assertNotIn("doctor_private_notes", response.data)

    def test_patient_user_gets_403_on_visits(self) -> None:
        self.auth(self.patient_user)
        self.assertEqual(self.client.get(reverse("visit-list")).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get(reverse("visit-detail", args=[self.visit.pk])).status_code, 403)
        self.assertEqual(self.client.get(reverse("visit-vitals", args=[self.visit.pk])).status_code, 403)

    def test_admin_is_read_only_on_visits(self) -> None:
        self.auth(self.admin)
        response = self.client.patch(reverse("visit-detail", args=[self.visit.pk]), {"advice": "Rest"})
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_only_the_visits_doctor_edits_it(self) -> None:
        url = reverse("visit-detail", args=[self.visit.pk])
        self.auth(self.doctor2)  # a colleague's draft is invisible to another doctor
        self.assertEqual(self.client.patch(url, {"advice": "Rest"}).status_code, status.HTTP_404_NOT_FOUND)
        self.auth(self.doctor)
        self.assertEqual(self.client.patch(url, {"advice": "Rest"}).status_code, status.HTTP_200_OK)


class NestedAutosaveTests(APITestBase):
    def setUp(self) -> None:
        super().setUp()
        self.auth(self.doctor)
        self.url = reverse("visit-detail", args=[self.visit.pk])

    def patch(self, body: dict[str, object]) -> Any:
        return self.client.patch(self.url, body, format="json")

    def test_partial_sections_are_saved_independently(self) -> None:
        response = self.patch({
            "chief_complaints": [{"complaint": "Fever", "duration_value": 3, "duration_unit": "DAYS"},
                                 {"complaint": "Cough"}],
            "present_illness": {"onset": "Sudden", "severity": 6},
            "vitals": {"weight_kg": "80", "height_cm": "175"},
        })
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual([c["complaint"] for c in response.data["chief_complaints"]], ["Fever", "Cough"])
        self.assertEqual(response.data["chief_complaints"][1]["order"], 1)
        self.assertEqual(response.data["present_illness"]["severity"], 6)
        self.assertEqual(response.data["vitals"]["bmi"], "26.1")

        # A second autosave with only one field leaves the other sections untouched.
        response = self.patch({"present_illness": {"character": "Throbbing"}})
        self.assertEqual(response.data["present_illness"]["onset"], "Sudden")
        self.assertEqual(response.data["present_illness"]["character"], "Throbbing")
        self.assertEqual(len(response.data["chief_complaints"]), 2)

    def test_list_sections_are_replaced(self) -> None:
        self.patch({"diagnoses": [{"description": "Viral fever", "icd10_code": "B34.9"}, {"description": "URTI"}]})
        self.patch({"diagnoses": [{"description": "Dengue fever", "kind": "FINAL"}]})
        self.assertEqual(list(Diagnosis.objects.values_list("description", flat=True)), ["Dengue fever"])

    def test_review_of_systems_merges_per_system(self) -> None:
        self.patch({"review_of_systems": {"data": {"respiratory": {"positives": ["cough"], "negatives": []}}}})
        self.patch({"review_of_systems": {"data": {"cardiovascular": {"negatives": ["chest pain"]}}}})
        data = ReviewOfSystems.objects.get(visit=self.visit).data
        self.assertEqual(data["respiratory"]["positives"], ["cough"])
        self.assertEqual(data["cardiovascular"]["negatives"], ["chest pain"])

    def test_nested_validation_errors_use_dotted_paths(self) -> None:
        response = self.patch({
            "chief_complaints": [{"complaint": "Fever"}, {"duration_value": 2}],
            "present_illness": {"severity": 14},
            "review_of_systems": {"data": {"kidneys": {}}},
        })
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        errors = response.data["errors"]
        self.assertIn("chief_complaints.1.complaint", errors)
        self.assertIn("present_illness.severity", errors)
        self.assertIn("review_of_systems.data", errors)
        self.assertFalse(ChiefComplaint.objects.exists())  # nothing half-saved


class CompletedVisitTests(APITestBase):
    def setUp(self) -> None:
        super().setUp()
        self.auth(self.doctor)
        self.prescription = Prescription.objects.create(visit=self.visit, created_by=self.doctor)
        # The required parts (Phase 8): vitals, a chief complaint and a diagnosis.
        Vitals.objects.create(visit=self.visit, pulse=80)
        ChiefComplaint.objects.create(visit=self.visit, complaint="Fever")
        Diagnosis.objects.create(visit=self.visit, description="Viral fever")
        response = self.client.post(reverse("visit-complete", args=[self.visit.pk]))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["status"], "COMPLETED")
        self.assertIsNotNone(response.data["completed_at"])

    def test_completed_visit_cannot_be_edited(self) -> None:
        response = self.client.patch(reverse("visit-detail", args=[self.visit.pk]), {"advice": "Changed"})
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(response.data, {"detail": "This visit is completed and can no longer be edited.", "errors": {}})
        self.visit.refresh_from_db()
        self.assertEqual(self.visit.advice, "")

    def test_completed_visit_blocks_vitals_delete_and_prescription_edits(self) -> None:
        self.auth(self.receptionist)
        self.assertEqual(self.client.put(reverse("visit-vitals", args=[self.visit.pk]), {"pulse": 80}).status_code,
                         status.HTTP_409_CONFLICT)
        self.auth(self.doctor)
        self.assertEqual(self.client.delete(reverse("visit-detail", args=[self.visit.pk])).status_code, 409)
        url = reverse("prescription-detail", args=[self.prescription.pk])
        self.assertEqual(self.client.patch(url, {"notes": "x"}).status_code, status.HTTP_409_CONFLICT)
        again = self.client.post(reverse("visit-complete", args=[self.visit.pk]))
        self.assertEqual(again.status_code, status.HTTP_409_CONFLICT)

    def test_completed_visit_is_still_readable(self) -> None:
        response = self.client.get(reverse("visit-detail", args=[self.visit.pk]))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["prescription_id"], self.prescription.pk)


class VisitStartTests(APITestBase):
    def test_doctor_opening_a_waiting_draft_starts_it_admin_does_not(self) -> None:
        self.assertIsNone(self.visit.started_at)
        self.auth(self.admin)
        self.client.get(reverse("visit-detail", args=[self.visit.pk]))
        self.visit.refresh_from_db()
        self.assertIsNone(self.visit.started_at)
        self.auth(self.doctor)
        response = self.client.get(reverse("visit-detail", args=[self.visit.pk]))
        self.assertIsNotNone(response.data["started_at"])
        self.visit.refresh_from_db()
        first_start = self.visit.started_at
        self.client.get(reverse("visit-detail", args=[self.visit.pk]))
        self.visit.refresh_from_db()
        self.assertEqual(self.visit.started_at, first_start)  # only the first open counts
        self.assertTrue(AuditLog.objects.filter(action="VIEW", model_name="cases.Visit").exists())

    def test_doctor_creating_a_visit_starts_it_and_sets_doctor(self) -> None:
        self.patient.created_by = self.doctor2  # one of Dr 2's own patients
        self.patient.save(update_fields=["created_by"])
        self.auth(self.doctor2)
        response = self.client.post(reverse("visit-list"), {"patient": self.patient.pk, "visit_type": "NEW"})
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        visit = Visit.objects.get(pk=response.data["id"])
        self.assertEqual(visit.doctor, self.doctor2)
        self.assertIsNotNone(visit.started_at)
