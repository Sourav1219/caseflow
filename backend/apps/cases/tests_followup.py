"""Visits and follow-ups (Phase 9): starting a follow-up, completing it, the visit timeline, the
compare diff and the vitals history."""
import datetime
from typing import Any

from django.urls import reverse
from django.utils import timezone
from rest_framework import status

from apps.core.testing import APITestBase, make_patient

from .models import ChiefComplaint, ComplaintProgress, Diagnosis, Visit, Vitals


class FollowUpBase(APITestBase):
    def setUp(self) -> None:
        super().setUp()
        # The fixture draft would be "today's draft"; move it out of the way.
        Visit.objects.filter(pk=self.visit.pk).delete()
        self.first = self.completed(
            days_ago=20, complaints=["Fever", "Cough"], diagnoses=[("Viral fever", "B34.9")],
            bp_systolic=150, bp_diastolic=95, pulse=104, spo2=95, weight_kg=60, height_cm=160,
        )

    def completed(self, days_ago: int, complaints: list[str], diagnoses: list[tuple[str, str]],
                  patient: Any = None, **vitals: Any) -> Visit:
        when = timezone.now() - datetime.timedelta(days=days_ago)
        visit = Visit.objects.create(patient=patient or self.patient, doctor=self.doctor, status="COMPLETED",
                                     started_at=when, completed_at=when)
        Visit.objects.filter(pk=visit.pk).update(created_at=when)
        for order, text in enumerate(complaints):
            ChiefComplaint.objects.create(visit=visit, complaint=text, order=order)
        for description, code in diagnoses:
            Diagnosis.objects.create(visit=visit, description=description, icd10_code=code)
        if vitals:
            Vitals.objects.create(visit=visit, **vitals)
        return visit

    def follow_up(self, patient_pk: int | None = None) -> Any:
        return self.client.post(reverse("patient-follow-up", args=[patient_pk or self.patient.pk]))


class StartFollowUpTests(FollowUpBase):
    def test_creates_a_linked_draft_with_each_complaint_marked_same(self) -> None:
        self.auth(self.doctor)
        response = self.follow_up()
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["visit_type"], "FOLLOW_UP")
        self.assertTrue(response.data["follow_up_form"])
        self.assertEqual(response.data["previous_visit"], self.first.pk)
        self.assertEqual([(row["complaint_text"], row["status"]) for row in response.data["complaint_progress"]],
                         [("Fever", "SAME"), ("Cough", "SAME")])
        self.assertEqual(response.data["chief_complaints"], [])
        again = self.follow_up()
        self.assertEqual(again.status_code, status.HTTP_200_OK)
        self.assertEqual(again.data["id"], response.data["id"])
        self.assertEqual(ComplaintProgress.objects.count(), 2)

    def test_follows_the_latest_visit_and_drops_resolved_complaints(self) -> None:
        second = self.completed(days_ago=5, complaints=["Headache"], diagnoses=[])
        ComplaintProgress.objects.create(visit=second, complaint_text="Fever", status="RESOLVED")
        ComplaintProgress.objects.create(visit=second, complaint_text="Cough", status="IMPROVED")
        self.auth(self.doctor)
        response = self.follow_up()
        self.assertEqual(response.data["previous_visit"], second.pk)
        self.assertEqual([row["complaint_text"] for row in response.data["complaint_progress"]],
                         ["Cough", "Headache"])

    def test_reuses_an_empty_check_in_draft(self) -> None:
        draft = Visit.objects.create(patient=self.patient, doctor=self.doctor)
        Vitals.objects.create(visit=draft, pulse=80)
        self.auth(self.doctor)
        response = self.follow_up()
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["id"], draft.pk)
        self.assertTrue(response.data["follow_up_form"])
        self.assertEqual(len(response.data["complaint_progress"]), 2)

    def test_leaves_a_case_already_being_written_alone(self) -> None:
        draft = Visit.objects.create(patient=self.patient, doctor=self.doctor)
        ChiefComplaint.objects.create(visit=draft, complaint="Rash")
        self.auth(self.doctor)
        response = self.follow_up()
        self.assertEqual(response.data["id"], draft.pk)
        self.assertFalse(response.data["follow_up_form"])
        self.assertEqual(response.data["complaint_progress"], [])

    def test_needs_a_completed_visit_and_a_doctor(self) -> None:
        self.auth(self.doctor)
        stranger = make_patient(phone="9876500077")
        self.assertEqual(self.follow_up(stranger.pk).status_code, status.HTTP_404_NOT_FOUND)  # not theirs
        self.book(patient=stranger, start=datetime.time(11, 0))
        self.assertEqual(self.follow_up(stranger.pk).status_code, status.HTTP_400_BAD_REQUEST)  # no visit yet
        for user in (self.receptionist, self.admin, self.patient_user):
            self.auth(user)
            self.assertEqual(self.follow_up().status_code, status.HTTP_403_FORBIDDEN)

    def test_completes_without_new_chief_complaints(self) -> None:
        self.auth(self.doctor)
        visit_id = self.follow_up().data["id"]
        detail = reverse("visit-detail", args=[visit_id])
        # The carried-over rows don't count until the doctor answers them.
        self.assertEqual([item["section"] for item in self.client.get(detail).data["missing_for_completion"]],
                         ["vitals", "complaint_progress", "diagnoses"])
        self.client.patch(detail, {
            "vitals": {"pulse": 80},
            "complaint_progress": [{"complaint_text": "Fever", "status": "RESOLVED"},
                                   {"complaint_text": "Cough", "status": "RESOLVED"}],
            "diagnoses": [{"description": "Recovered"}],
        }, format="json")
        response = self.client.post(reverse("visit-complete", args=[visit_id]))
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)

    def test_drafts_show_progress_only_once_something_changed(self) -> None:
        self.auth(self.doctor)
        visit_id = self.follow_up().data["id"]
        self.assertEqual(self.client.get(reverse("visit-drafts")).data[0]["steps_done"], [])
        self.client.patch(reverse("visit-detail", args=[visit_id]), {
            "complaint_progress": [{"complaint_text": "Fever", "status": "IMPROVED"}],
        }, format="json")
        self.assertEqual(self.client.get(reverse("visit-drafts")).data[0]["steps_done"], [2])


class TimelineTests(FollowUpBase):
    def test_completed_visits_newest_first_and_not_for_receptionists(self) -> None:
        second = self.completed(days_ago=2, complaints=["Headache"], diagnoses=[], pulse=70)
        Visit.objects.create(patient=self.patient, doctor=self.doctor)  # a draft is not listed
        url = reverse("patient-visit-list", args=[self.patient.pk])
        self.auth(self.doctor)
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual([row["id"] for row in response.data], [second.pk, self.first.pk])
        self.assertEqual(response.data[1]["complaints"], ["Fever", "Cough"])
        self.assertEqual(response.data[1]["vitals"]["bp_systolic"], 150)
        self.assertNotIn("doctor_private_notes", response.data[0])
        for user in (self.admin, self.receptionist, self.patient_user):
            self.auth(user)
            self.assertEqual(self.client.get(url).status_code, status.HTTP_403_FORBIDDEN)

    def test_vitals_history_is_oldest_first_for_staff(self) -> None:
        self.completed(days_ago=2, complaints=[], diagnoses=[], bp_systolic=124, weight_kg=59, height_cm=160)
        url = reverse("patient-vitals-history", args=[self.patient.pk])
        self.auth(self.receptionist)
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual([row["bp_systolic"] for row in response.data], [150, 124])
        self.assertEqual(response.data[1]["bmi"], 23.0)
        self.assertIsNone(response.data[1]["pulse"])
        self.auth(self.patient_user)
        self.assertEqual(self.client.get(url).status_code, status.HTTP_403_FORBIDDEN)


class CompareTests(FollowUpBase):
    def setUp(self) -> None:
        super().setUp()
        self.second = self.completed(
            days_ago=3, complaints=["Headache"], diagnoses=[("Tension headache", "G44.2")],
            bp_systolic=124, bp_diastolic=95, pulse=55, spo2=98, weight_kg=58, height_cm=160,
        )
        ComplaintProgress.objects.create(visit=self.second, complaint_text="fever", status="RESOLVED")
        ComplaintProgress.objects.create(visit=self.second, complaint_text="Cough", status="IMPROVED")

    def compare(self, a: int, b: int) -> Any:
        return self.client.get(reverse("visit-compare"), {"a": a, "b": b})

    def test_diff_runs_from_older_to_newer_whatever_the_order_asked(self) -> None:
        self.auth(self.doctor)
        response = self.compare(self.second.pk, self.first.pk)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual((response.data["a"]["id"], response.data["b"]["id"]), (self.first.pk, self.second.pk))
        diff = response.data["diff"]
        vitals = {row["field"]: row for row in diff["vitals"]}
        self.assertEqual((vitals["bp_systolic"]["delta"], vitals["bp_systolic"]["trend"]), (-26.0, "better"))
        self.assertEqual(vitals["bp_diastolic"]["trend"], "same")
        # 104 is 4 above the range, 55 is 5 below it.
        self.assertEqual(vitals["pulse"]["trend"], "worse")
        self.assertIsNone(vitals["spo2"]["trend"])  # both readings are normal
        self.assertIsNone(vitals["weight_kg"]["trend"])
        self.assertNotIn("temperature_c", vitals)
        self.assertEqual(diff["complaints"]["new"], ["Headache"])
        self.assertEqual(diff["complaints"]["resolved"], ["Fever"])
        self.assertEqual(diff["complaints"]["persisting"], [{"complaint": "Cough", "status": "IMPROVED"}])
        self.assertEqual([item["description"] for item in diff["diagnoses"]["added"]], ["Tension headache"])
        self.assertEqual([item["description"] for item in diff["diagnoses"]["removed"]], ["Viral fever"])
        self.assertEqual(diff["diagnoses"]["unchanged"], [])

    def test_rejects_other_patients_same_visit_and_receptionists(self) -> None:
        other = self.completed(days_ago=1, complaints=[], diagnoses=[], patient=make_patient(phone="9876500088"))
        self.auth(self.doctor)
        response = self.compare(self.first.pk, other.pk)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("b", response.data["errors"])
        self.assertEqual(self.compare(self.first.pk, self.first.pk).status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.client.get(reverse("visit-compare")).status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.compare(self.first.pk, 999999).status_code, status.HTTP_404_NOT_FOUND)
        self.auth(self.receptionist)
        self.assertEqual(self.compare(self.first.pk, self.second.pk).status_code, status.HTTP_403_FORBIDDEN)
