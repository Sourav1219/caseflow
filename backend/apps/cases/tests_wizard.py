"""Case wizard API (Phase 8): start is idempotent, complete checks the required parts and locks the
visit, the doctor's drafts list, and step 4 writing the patient's history."""
import datetime
from typing import Any

from django.urls import reverse
from django.utils import timezone
from rest_framework import status

from apps.core.testing import APITestBase, make_patient
from apps.patients.models import FamilyHistory, Medication, PastMedicalCondition, SocialHistory

from .models import ChiefComplaint, Diagnosis, Visit, Vitals


class StartVisitTests(APITestBase):
    def start(self, patient_pk: int | None = None) -> Any:
        return self.client.post(reverse("patient-start-visit", args=[patient_pk or self.patient.pk]))

    def test_start_creates_a_draft_once_then_returns_it(self) -> None:
        self.auth(self.doctor2)
        # Not their patient yet: no booking, visit or registration with Dr 2 (cases/care.py).
        self.assertEqual(self.start().status_code, status.HTTP_404_NOT_FOUND)
        self.book(doctor=self.doctor2)
        first = self.start()
        self.assertEqual(first.status_code, status.HTTP_201_CREATED, first.data)
        self.assertEqual(first.data["status"], "DRAFT")
        self.assertEqual(first.data["doctor"], self.doctor2.pk)
        self.assertIsNotNone(first.data["started_at"])
        again = self.start()
        self.assertEqual(again.status_code, status.HTTP_200_OK)
        self.assertEqual(again.data["id"], first.data["id"])
        self.assertEqual(Visit.objects.filter(doctor=self.doctor2).count(), 1)

    def test_start_returns_todays_draft_made_at_check_in(self) -> None:
        self.auth(self.doctor)  # setUpTestData made a draft for self.doctor today
        response = self.start()
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["id"], self.visit.pk)

    def test_old_drafts_and_completed_visits_are_not_reused(self) -> None:
        Visit.objects.filter(pk=self.visit.pk).update(created_at=timezone.now() - datetime.timedelta(days=2))
        self.auth(self.doctor)
        response = self.start()
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertNotEqual(response.data["id"], self.visit.pk)

    def test_follow_up_when_patient_was_seen_before(self) -> None:
        Visit.objects.filter(pk=self.visit.pk).update(status=Visit.Status.COMPLETED, completed_at=timezone.now())
        self.auth(self.doctor)
        response = self.start()
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["visit_type"], "FOLLOW_UP")
        self.assertEqual(response.data["previous_visit"], self.visit.pk)

    def test_only_doctors_can_start(self) -> None:
        for user in (self.receptionist, self.admin, self.patient_user):
            self.auth(user)
            self.assertEqual(self.start().status_code, status.HTTP_403_FORBIDDEN)


class CompleteValidationTests(APITestBase):
    def setUp(self) -> None:
        super().setUp()
        self.auth(self.doctor)
        self.url = reverse("visit-complete", args=[self.visit.pk])

    def test_empty_visit_lists_every_missing_part(self) -> None:
        response = self.client.post(self.url)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual([item["section"] for item in response.data["missing"]],
                         ["vitals", "chief_complaints", "diagnoses"])
        self.assertIn("vitals", response.data["errors"])
        self.visit.refresh_from_db()
        self.assertEqual(self.visit.status, Visit.Status.DRAFT)

    def test_empty_vitals_row_does_not_count(self) -> None:
        Vitals.objects.create(visit=self.visit)
        ChiefComplaint.objects.create(visit=self.visit, complaint="Cough")
        Diagnosis.objects.create(visit=self.visit, description="URTI")
        response = self.client.post(self.url)
        self.assertEqual([item["section"] for item in response.data["missing"]], ["vitals"])

    def test_detail_shows_missing_items_live(self) -> None:
        detail = reverse("visit-detail", args=[self.visit.pk])
        self.assertEqual(len(self.client.get(detail).data["missing_for_completion"]), 3)
        self.client.patch(detail, {"vitals": {"spo2": 97}, "chief_complaints": [{"complaint": "Fever"}]},
                          format="json")
        missing = self.client.get(detail).data["missing_for_completion"]
        self.assertEqual(missing, [{"section": "diagnoses", "step": 7, "message": "Add at least one diagnosis."}])

    def test_complete_then_everything_is_locked(self) -> None:
        detail = reverse("visit-detail", args=[self.visit.pk])
        self.client.patch(detail, {"vitals": {"pulse": 88}, "chief_complaints": [{"complaint": "Fever"}],
                                   "diagnoses": [{"description": "Viral fever"}]}, format="json")
        response = self.client.post(self.url)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data["status"], "COMPLETED")
        self.assertIsNotNone(response.data["completed_at"])
        self.assertEqual(response.data["missing_for_completion"], [])
        self.assertEqual(self.client.patch(detail, {"advice": "Rest"}).status_code, status.HTTP_409_CONFLICT)
        history = reverse("visit-history", args=[self.visit.pk])
        self.assertEqual(self.client.put(history, {"unchanged": True}, format="json").status_code,
                         status.HTTP_409_CONFLICT)
        self.assertEqual(self.client.post(self.url).status_code, status.HTTP_409_CONFLICT)


class DraftsTests(APITestBase):
    def test_doctor_sees_only_own_drafts_with_progress(self) -> None:
        other = make_patient(phone="9876500099")
        mine = Visit.objects.create(patient=other, doctor=self.doctor)
        ChiefComplaint.objects.create(visit=mine, complaint="Headache")
        Vitals.objects.create(visit=mine, pulse=72)
        Visit.objects.create(patient=other, doctor=self.doctor2)
        Visit.objects.create(patient=other, doctor=self.doctor, status=Visit.Status.COMPLETED)
        self.auth(self.doctor)
        response = self.client.get(reverse("visit-drafts"))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual({row["id"] for row in response.data}, {mine.pk, self.visit.pk})
        row = next(row for row in response.data if row["id"] == mine.pk)
        self.assertEqual(row["complaints"], ["Headache"])
        self.assertEqual(row["steps_done"], [1, 2])

    def test_drafts_are_doctor_only(self) -> None:
        self.auth(self.admin)
        self.assertEqual(self.client.get(reverse("visit-drafts")).status_code, status.HTTP_403_FORBIDDEN)


class HistoryStepTests(APITestBase):
    def setUp(self) -> None:
        super().setUp()
        self.auth(self.doctor)
        self.url = reverse("visit-history", args=[self.visit.pk])
        self.kept = PastMedicalCondition.objects.create(patient=self.patient, condition="Asthma")
        self.dropped = PastMedicalCondition.objects.create(patient=self.patient, condition="Typo")

    def test_put_writes_patient_history_and_snapshots_the_visit(self) -> None:
        body = {
            "conditions": [{"id": self.kept.pk, "condition": "Asthma", "status": "RESOLVED"},
                           {"condition": "Hypertension", "diagnosed_year": 2020}],
            "family_history": [{"relation": "FATHER", "condition": "Diabetes"}],
            "medications": [{"name": "Amlodipine", "dose": "5 mg", "frequency": "OD"}],
            "social_history": {"smoking_status": "FORMER", "alcohol": "OCCASIONAL"},
        }
        response = self.client.put(self.url, body, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        conditions = PastMedicalCondition.objects.filter(patient=self.patient)
        self.assertEqual(sorted(conditions.values_list("condition", flat=True)), ["Asthma", "Hypertension"])
        self.assertEqual(conditions.get(pk=self.kept.pk).status, "RESOLVED")  # same row, updated
        self.assertTrue(FamilyHistory.objects.filter(patient=self.patient, relation="FATHER").exists())
        self.assertTrue(Medication.objects.filter(patient=self.patient, name="Amlodipine").exists())
        self.assertEqual(SocialHistory.objects.get(patient=self.patient).smoking_status, "FORMER")
        self.visit.refresh_from_db()
        self.assertIsNotNone(self.visit.history_reviewed_at)
        self.assertEqual(len(self.visit.history_snapshot["conditions"]), 2)
        self.assertIsNotNone(response.data["reviewed_at"])

    def test_next_visit_sees_the_saved_history(self) -> None:
        self.client.put(self.url, {"medications": [{"name": "Metformin"}]}, format="json")
        Visit.objects.filter(pk=self.visit.pk).update(status=Visit.Status.COMPLETED)
        later = Visit.objects.create(patient=self.patient, doctor=self.doctor)
        response = self.client.get(reverse("visit-history", args=[later.pk]))
        self.assertEqual([m["name"] for m in response.data["medications"]], ["Metformin"])
        self.assertIsNone(response.data["reviewed_at"])

    def test_unchanged_only_stamps_the_review(self) -> None:
        response = self.client.put(self.url, {"unchanged": True}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(PastMedicalCondition.objects.filter(patient=self.patient).count(), 2)
        self.visit.refresh_from_db()
        self.assertIsNotNone(self.visit.history_reviewed_at)

    def test_ids_of_other_patients_are_rejected(self) -> None:
        stranger = PastMedicalCondition.objects.create(patient=make_patient(phone="9876500077"), condition="Gout")
        response = self.client.put(self.url, {"conditions": [{"id": stranger.pk, "condition": "Gout"}]},
                                   format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertTrue(PastMedicalCondition.objects.filter(pk=self.dropped.pk).exists())  # nothing half-saved

    def test_receptionist_cannot_read_or_write_history(self) -> None:
        self.auth(self.receptionist)
        self.assertEqual(self.client.get(self.url).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.put(self.url, {"unchanged": True}, format="json").status_code, 403)
