"""Permission classes, error format, clinic settings and audit log API tests."""
from types import SimpleNamespace

from django.urls import reverse
from rest_framework import status

from apps.accounts.models import User
from apps.audit.models import AuditLog
from apps.cases.models import Visit
from apps.core.testing import APITestBase, make_patient, make_user

from .exceptions import flatten_errors
from .permissions import IsClinical, IsOwnPatientRecord, IsStaff, role_access


def fake_request(user: User, method: str = "GET") -> SimpleNamespace:
    return SimpleNamespace(user=user, method=method)


class PermissionClassTests(APITestBase):
    def test_role_groups(self) -> None:
        view = SimpleNamespace()
        self.assertTrue(IsStaff().has_permission(fake_request(self.receptionist), view))  # type: ignore[arg-type]
        self.assertFalse(IsStaff().has_permission(fake_request(self.patient_user), view))  # type: ignore[arg-type]
        self.assertTrue(IsClinical().has_permission(fake_request(self.doctor), view))  # type: ignore[arg-type]
        self.assertFalse(IsClinical().has_permission(fake_request(self.admin), view))  # type: ignore[arg-type]
        self.assertFalse(IsClinical().has_permission(fake_request(self.receptionist), view))  # type: ignore[arg-type]
        perm = role_access(read=("DOCTOR", "ADMIN"), write=("DOCTOR",))()
        self.assertTrue(perm.has_permission(fake_request(self.admin, "GET"), view))  # type: ignore[arg-type]
        self.assertFalse(perm.has_permission(fake_request(self.admin, "POST"), view))  # type: ignore[arg-type]

    def test_is_own_patient_record(self) -> None:
        perm = IsOwnPatientRecord()
        other_user = make_user("pat2", User.Role.PATIENT)
        other_patient = make_patient(phone="9876500002", user=other_user)
        own_visit = self.visit
        other_visit = Visit.objects.create(patient=other_patient, doctor=self.doctor)
        req = fake_request(self.patient_user)
        self.assertTrue(perm.has_object_permission(req, None, self.patient))  # type: ignore[arg-type]
        self.assertTrue(perm.has_object_permission(req, None, own_visit))  # type: ignore[arg-type]
        self.assertFalse(perm.has_object_permission(req, None, other_patient))  # type: ignore[arg-type]
        self.assertFalse(perm.has_object_permission(req, None, other_visit))  # type: ignore[arg-type]
        # Staff are not restricted by this class (their role permissions decide).
        self.assertTrue(perm.has_object_permission(fake_request(self.doctor), None, other_visit))  # type: ignore[arg-type]


class ErrorFormatTests(APITestBase):
    def test_flatten_nested_errors(self) -> None:
        nested = {"name": ["Required."], "items": [{}, {"dose": ["Bad."]}], "non_field_errors": ["Oops."]}
        self.assertEqual(flatten_errors(nested), {
            "name": ["Required."], "items.1.dose": ["Bad."], "non_field_errors": ["Oops."],
        })

    def test_404_has_standard_shape(self) -> None:
        self.auth(self.doctor)
        missing = self.client.get(reverse("patient-detail", args=[999999]))
        self.assertEqual(missing.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(set(missing.data), {"detail", "errors"})
        self.assertEqual(missing.data["errors"], {})

    def test_403_has_standard_shape(self) -> None:
        self.auth(self.patient_user)
        response = self.client.get(reverse("visit-list"))
        self.assertEqual(set(response.data), {"detail", "errors"})


class ClinicSettingsApiTests(APITestBase):
    def test_everyone_logged_in_reads_only_admin_writes(self) -> None:
        url = reverse("clinic-settings")
        self.auth(self.patient_user)
        self.assertEqual(self.client.get(url).status_code, status.HTTP_200_OK)
        self.assertEqual(self.client.patch(url, {"name": "X"}).status_code, status.HTTP_403_FORBIDDEN)
        self.auth(self.admin)
        response = self.client.patch(url, {"name": "Sunrise Clinic", "slot_minutes": 20})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["slot_minutes"], 20)
        bad = self.client.patch(url, {"open_time": "21:00", "close_time": "09:00"})
        self.assertIn("close_time", bad.data["errors"])


class AuditLogApiTests(APITestBase):
    def test_admin_only_and_filters(self) -> None:
        self.auth(self.doctor)
        self.client.get(reverse("patient-detail", args=[self.patient.pk]))
        self.assertEqual(self.client.get(reverse("audit-log-list")).status_code, status.HTTP_403_FORBIDDEN)
        self.auth(self.admin)
        response = self.client.get(reverse("audit-log-list"), {"action": "VIEW", "patient": self.patient.pk})
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["username"], "doc1")
        self.assertEqual(self.client.delete(reverse("audit-log-detail",
                                                    args=[AuditLog.objects.first().pk])).status_code, 405)


class SchemaTests(APITestBase):
    def test_swagger_and_schema_are_served_in_development(self) -> None:
        self.assertEqual(self.client.get(reverse("schema")).status_code, status.HTTP_200_OK)
        self.assertEqual(self.client.get(reverse("swagger-ui")).status_code, status.HTTP_200_OK)
