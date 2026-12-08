"""Patient API tests: role access, nested history, social history, audit logging."""
from django.urls import reverse
from rest_framework import status

from apps.audit.models import AuditLog
from apps.core.testing import APITestBase

from .models import Allergy, PastMedicalCondition, SocialHistory

NEW_PATIENT = {"first_name": "Arjun", "last_name": "Nair", "date_of_birth": "1979-07-02", "gender": "MALE",
               "phone": "9123456780", "city": "Pune"}


class PatientAccessTests(APITestBase):
    def test_patient_user_gets_403_on_patients(self) -> None:
        self.auth(self.patient_user)
        self.assertEqual(self.client.get(reverse("patient-list")).status_code, status.HTTP_403_FORBIDDEN)
        detail = self.client.get(reverse("patient-detail", args=[self.patient.pk]))
        self.assertEqual(detail.status_code, status.HTTP_403_FORBIDDEN)  # not even their own record here

    def test_anonymous_gets_401(self) -> None:
        self.assertEqual(self.client.get(reverse("patient-list")).status_code, status.HTTP_401_UNAUTHORIZED)

    def test_receptionist_creates_patient_with_generated_id(self) -> None:
        self.auth(self.receptionist)
        response = self.client.post(reverse("patient-list"), NEW_PATIENT)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertRegex(response.data["patient_id"], r"^PCT-\d{4}-\d{4}$")
        self.assertEqual(response.data["created_by"], self.receptionist.pk)

    def test_admin_creates_and_edits_demographics(self) -> None:
        self.auth(self.admin)
        self.assertEqual(self.client.get(reverse("patient-list")).status_code, status.HTTP_200_OK)
        self.assertEqual(self.client.post(reverse("patient-list"), NEW_PATIENT).status_code, 201)
        url = reverse("patient-detail", args=[self.patient.pk])
        self.assertEqual(self.client.patch(url, {"city": "Goa"}).status_code, 200)

    def test_only_admin_deletes(self) -> None:
        url = reverse("patient-detail", args=[self.patient.pk])
        for user in (self.doctor, self.receptionist):
            self.auth(user)
            self.assertEqual(self.client.delete(url).status_code, status.HTTP_403_FORBIDDEN)

    def test_search_filter_and_pagination(self) -> None:
        self.auth(self.receptionist)
        self.client.post(reverse("patient-list"), NEW_PATIENT)
        by_name = self.client.get(reverse("patient-list"), {"search": "arjun"})
        self.assertEqual(by_name.data["count"], 1)
        by_phone = self.client.get(reverse("patient-list"), {"search": "98765"})
        self.assertEqual(by_phone.data["results"][0]["patient_id"], self.patient.patient_id)
        by_gender = self.client.get(reverse("patient-list"), {"gender": "FEMALE"})
        self.assertEqual(by_gender.data["count"], 1)
        self.assertIn("next", by_gender.data)

    def test_duplicate_phone_is_a_field_error(self) -> None:
        self.auth(self.receptionist)
        response = self.client.post(reverse("patient-list"), {**NEW_PATIENT, "phone": self.patient.phone})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("phone", response.data["errors"])
        self.assertEqual(response.data["detail"], "Please correct the errors below.")


class PatientHistoryTests(APITestBase):
    def url(self, name: str) -> str:
        return reverse(f"patient-{name}-list", args=[self.patient.pk])

    def test_receptionist_reads_allergies_but_not_other_history(self) -> None:
        Allergy.objects.create(patient=self.patient, substance="Penicillin", severity="SEVERE")
        self.auth(self.receptionist)
        response = self.client.get(self.url("allergy"))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data[0]["substance"], "Penicillin")
        for name in ("condition", "surgery", "family-history", "medication", "immunization"):
            self.assertEqual(self.client.get(self.url(name)).status_code, 403, name)
        social = reverse("patient-social-history", args=[self.patient.pk])
        self.assertEqual(self.client.get(social).status_code, 403)

    def test_receptionist_cannot_write_allergies(self) -> None:
        self.auth(self.receptionist)
        response = self.client.post(self.url("allergy"), {"substance": "Dust"})
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_doctor_writes_history_scoped_to_patient(self) -> None:
        self.auth(self.doctor)
        response = self.client.post(self.url("condition"), {"condition": "Hypertension", "diagnosed_year": 2019})
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(PastMedicalCondition.objects.get().patient, self.patient)
        missing = reverse("patient-condition-list", args=[999999])
        self.assertEqual(self.client.get(missing).status_code, status.HTTP_404_NOT_FOUND)

    def test_social_history_get_defaults_then_put_upserts(self) -> None:
        self.auth(self.doctor)
        url = reverse("patient-social-history", args=[self.patient.pk])
        first = self.client.get(url)
        self.assertIsNone(first.data["id"])
        saved = self.client.put(url, {"smoking_status": "CURRENT", "cigarettes_per_day": 5, "alcohol": "NEVER"})
        self.assertEqual(saved.status_code, status.HTTP_200_OK, saved.data)
        self.assertEqual(SocialHistory.objects.get(patient=self.patient).cigarettes_per_day, 5)
        bad = self.client.patch(url, {"smoking_status": "NEVER"})  # still has cigarettes_per_day=5
        self.assertEqual(bad.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("cigarettes_per_day", bad.data["errors"])


class PatientAuditTests(APITestBase):
    def test_retrieve_writes_view_row_with_patient_ip_and_user_agent(self) -> None:
        self.auth(self.doctor)
        self.client.get(reverse("patient-detail", args=[self.patient.pk]),
                        HTTP_X_FORWARDED_FOR="198.51.100.23", HTTP_USER_AGENT="VivaBrowser/1.0")
        row = AuditLog.objects.get(action="VIEW")
        self.assertEqual(row.user, self.doctor)
        self.assertEqual(row.patient, self.patient)
        self.assertEqual(row.model_name, "patients.Patient")
        self.assertEqual(row.object_id, str(self.patient.pk))
        self.assertEqual(row.ip_address, "198.51.100.23")
        self.assertEqual(row.user_agent, "VivaBrowser/1.0")

    def test_list_is_not_logged_but_update_logs_field_names_only(self) -> None:
        self.auth(self.receptionist)
        self.client.get(reverse("patient-list"))
        self.assertFalse(AuditLog.objects.filter(action="VIEW").exists())
        self.client.patch(reverse("patient-detail", args=[self.patient.pk]), {"city": "Kolhapur"})
        row = AuditLog.objects.get(action="UPDATE")
        self.assertEqual(row.details, {"fields": ["city"]})
        self.assertNotIn("Kolhapur", str(row.details))
