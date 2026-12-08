"""The clinic admin: manages patient records and staff accounts, but never sees medical data."""
import datetime

from django.urls import reverse
from django.utils import timezone
from rest_framework import status

from apps.accounts.models import User
from apps.appointments.models import Appointment
from apps.audit.models import AuditLog
from apps.cases.models import Vitals
from apps.core.testing import APITestBase, make_patient, make_user

from .models import Allergy, Patient


class AdminPrivacyTests(APITestBase):
    @classmethod
    def setUpTestData(cls) -> None:
        super().setUpTestData()
        Allergy.objects.create(patient=cls.patient, substance="Penicillin", severity="SEVERE")
        Vitals.objects.create(visit=cls.visit, bp_systolic=150, bp_diastolic=95)
        Patient.objects.filter(pk=cls.patient.pk).update(blood_group="O+")

    def test_admin_sees_demographics_without_medical_fields(self) -> None:
        self.auth(self.admin)
        detail = self.client.get(reverse("patient-detail", args=[self.patient.pk])).data
        self.assertEqual(detail["phone"], self.patient.phone)
        for field in ("allergies", "blood_group"):
            self.assertNotIn(field, detail)
        row = self.client.get(reverse("patient-list")).data["results"][0]
        for field in ("has_allergy", "last_visit", "blood_group"):
            self.assertNotIn(field, row)
        self.auth(self.doctor)  # nothing changes for the care team
        detail = self.client.get(reverse("patient-detail", args=[self.patient.pk])).data
        self.assertEqual(detail["allergies"][0]["substance"], "Penicillin")
        self.assertIsNone(detail["can_delete"])

    def test_admin_is_refused_every_medical_endpoint(self) -> None:
        self.auth(self.admin)
        pk = self.patient.pk
        for url in (
            reverse("patient-visit-list", args=[pk]),
            reverse("patient-vitals-history", args=[pk]),
            reverse("patient-last-vitals", args=[pk]),
            reverse("patient-allergy-list", args=[pk]),
            reverse("patient-condition-list", args=[pk]),
            reverse("patient-social-history", args=[pk]),
            reverse("visit-list"),
            reverse("visit-detail", args=[self.visit.pk]),
            reverse("visit-vitals", args=[self.visit.pk]),
            reverse("prescription-list"),
            reverse("document-list"),
        ):
            with self.subTest(url=url):
                self.assertEqual(self.client.get(url).status_code, status.HTTP_403_FORBIDDEN)

    def test_admin_cannot_set_medical_fields_or_sort_by_visit_date(self) -> None:
        self.auth(self.admin)
        url = reverse("patient-detail", args=[self.patient.pk])
        self.assertEqual(self.client.patch(url, {"blood_group": "AB-", "city": "Goa"}).status_code, 200)
        self.patient.refresh_from_db()
        self.assertEqual((self.patient.blood_group, self.patient.city), ("O+", "Goa"))
        response = self.client.get(reverse("patient-list"), {"ordering": "-last_visit", "blood_group": "AB-"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 1)  # the blood group filter is ignored for the admin


class ArchiveTests(APITestBase):
    def archive(self, patient: Patient | None = None) -> object:
        self.auth(self.admin)
        return self.client.post(reverse("patient-archive", args=[(patient or self.patient).pk]))

    def test_archive_hides_the_record_blocks_portal_and_cancels_bookings(self) -> None:
        today = timezone.localdate()
        upcoming = self.book(date=today + datetime.timedelta(days=3))
        past = self.book(date=today - datetime.timedelta(days=3), start=datetime.time(11, 0),
                         status=Appointment.Status.COMPLETED)
        response = self.archive()
        self.assertEqual(response.status_code, status.HTTP_200_OK)  # type: ignore[attr-defined]
        self.assertIsNotNone(response.data["archived_at"])  # type: ignore[attr-defined]
        upcoming.refresh_from_db()
        past.refresh_from_db()
        self.assertEqual(upcoming.status, Appointment.Status.CANCELLED)
        self.assertEqual(past.status, Appointment.Status.COMPLETED)
        self.patient_user.refresh_from_db()
        self.assertFalse(self.patient_user.is_active)
        log = AuditLog.objects.filter(patient=self.patient, action=AuditLog.Action.UPDATE).latest("timestamp")
        self.assertEqual(log.details["event"], "archived")

        self.auth(self.doctor)
        self.assertEqual(self.client.get(reverse("patient-list")).data["count"], 0)
        self.assertEqual(self.client.get(reverse("patient-detail", args=[self.patient.pk])).status_code, 404)
        self.assertEqual(self.client.get(reverse("visit-detail", args=[self.visit.pk])).status_code, 404)
        self.auth(self.receptionist)
        booking = {"patient": self.patient.pk, "doctor": self.doctor.pk, "date": str(today),
                   "start_time": "10:00", "source": "PHONE"}
        self.assertEqual(self.client.post(reverse("appointment-list"), booking).status_code, 400)

        self.auth(self.admin)
        self.assertEqual(self.client.get(reverse("patient-list")).data["count"], 0)
        archived = self.client.get(reverse("patient-list"), {"archived": "true"}).data
        self.assertEqual([row["id"] for row in archived["results"]], [self.patient.pk])
        self.assertEqual(self.archive().status_code, status.HTTP_409_CONFLICT)  # type: ignore[attr-defined]

    def test_restore_brings_it_back(self) -> None:
        self.archive()
        response = self.client.post(reverse("patient-restore", args=[self.patient.pk]))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIsNone(response.data["archived_at"])
        self.patient_user.refresh_from_db()
        self.assertTrue(self.patient_user.is_active)
        self.auth(self.doctor)
        self.assertEqual(self.client.get(reverse("patient-detail", args=[self.patient.pk])).status_code, 200)

    def test_only_the_admin_archives(self) -> None:
        for user in (self.doctor, self.receptionist):
            self.auth(user)
            self.assertEqual(self.client.post(reverse("patient-archive", args=[self.patient.pk])).status_code, 403)


class DeleteTests(APITestBase):
    def test_patient_with_medical_records_can_only_be_archived(self) -> None:
        self.auth(self.admin)
        url = reverse("patient-detail", args=[self.patient.pk])
        self.assertFalse(self.client.get(url).data["can_delete"])
        response = self.client.delete(url)
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertIn("Archive", response.data["detail"])
        self.assertTrue(Patient.objects.filter(pk=self.patient.pk).exists())

    def test_duplicate_without_records_is_deleted_with_bookings_and_login(self) -> None:
        login = make_user("pat9", User.Role.PATIENT)
        duplicate = make_patient(phone="9876500099", user=login)
        Allergy.objects.create(patient=duplicate, substance="Dust")
        self.book(patient=duplicate)
        self.auth(self.admin)
        url = reverse("patient-detail", args=[duplicate.pk])
        self.assertTrue(self.client.get(url).data["can_delete"])
        self.assertEqual(self.client.delete(url).status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Patient.objects.filter(pk=duplicate.pk).exists())
        self.assertFalse(User.objects.filter(pk=login.pk).exists())
        self.assertFalse(Appointment.objects.filter(patient_id=duplicate.pk).exists())
        log = AuditLog.objects.get(action=AuditLog.Action.DELETE, model_name="patients.Patient")
        self.assertEqual(log.details, {"patient_id": duplicate.patient_id, "appointments": 1})


class StaffManagementTests(APITestBase):
    def test_reset_password_issues_a_temporary_one(self) -> None:
        self.auth(self.admin)
        response = self.client.post(reverse("staff-reset-password", args=[self.receptionist.pk]))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response["Cache-Control"], "no-store")
        self.receptionist.refresh_from_db()
        self.assertTrue(self.receptionist.must_change_password)
        self.assertTrue(self.receptionist.check_password(response.data["temporary_password"]))

    def test_unused_account_deleted_used_one_refused(self) -> None:
        unused = make_user("new_recep", User.Role.RECEPTIONIST)
        self.auth(self.admin)
        rows = {row["username"]: row for row in self.client.get(reverse("staff-list")).data["results"]}
        self.assertTrue(rows["new_recep"]["can_delete"])
        self.assertFalse(rows["doc1"]["can_delete"])  # has a visit
        self.assertEqual(self.client.delete(reverse("staff-detail", args=[unused.pk])).status_code, 204)
        self.assertFalse(User.objects.filter(pk=unused.pk).exists())
        response = self.client.delete(reverse("staff-detail", args=[self.doctor.pk]))
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        AuditLog.objects.create(user=self.receptionist, action=AuditLog.Action.LOGIN)
        response = self.client.delete(reverse("staff-detail", args=[self.receptionist.pk]))
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)

    def test_only_the_admin_manages_staff(self) -> None:
        self.auth(self.doctor)
        self.assertEqual(self.client.post(reverse("staff-reset-password", args=[self.receptionist.pk])).status_code,
                         403)
        self.assertEqual(self.client.delete(reverse("staff-detail", args=[self.receptionist.pk])).status_code, 403)
