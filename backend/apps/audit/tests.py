"""Audit log API: admin only, read-only, filterable; the dashboard's activity summary."""
import datetime

from django.utils import timezone
from rest_framework import status

from apps.core.testing import APITestBase

from .models import AuditLog


class AuditLogApiTests(APITestBase):
    def test_filters_and_admin_only(self) -> None:
        AuditLog.objects.create(user=self.doctor, action=AuditLog.Action.VIEW, patient=self.patient)
        AuditLog.objects.create(user=self.receptionist, action=AuditLog.Action.LOGIN)
        url = "/api/audit-logs/"
        self.auth(self.admin)
        rows = self.client.get(url, {"username": "doc"}).data["results"]
        self.assertEqual([row["username"] for row in rows], ["doc1"])
        rows = self.client.get(url, {"patient_code": self.patient.patient_id[-4:], "action": "VIEW"}).data
        self.assertEqual(rows["count"], 1)
        self.assertEqual(self.client.delete(f"{url}{rows['results'][0]['id']}/").status_code, 405)
        self.auth(self.doctor)
        self.assertEqual(self.client.get(url).status_code, status.HTTP_403_FORBIDDEN)


class ActivitySummaryTests(APITestBase):
    """GET audit-logs/summary/: flagged entries apart, routine folded into counts per hour."""

    URL = "/api/audit-logs/summary/"

    def log(self, action: str, model: str, user=None, minutes_ago: int = 5, **details: object) -> AuditLog:
        entry = AuditLog.objects.create(user=user or self.doctor, action=action, model_name=model, details=details)
        AuditLog.objects.filter(pk=entry.pk).update(timestamp=timezone.now() - datetime.timedelta(minutes=minutes_ago))
        return entry

    def test_flagged_and_routine(self) -> None:
        AuditLog.objects.all().delete()
        A = AuditLog.Action
        self.log(A.LOGIN, "accounts.User")
        self.log(A.VIEW, "patients.Patient")
        self.log(A.VIEW, "cases.Visit")
        self.log(A.UPDATE, "cases.Visit")
        self.log(A.UPDATE, "accounts.User", event="password_changed")  # own password: routine
        self.log(A.UPDATE, "accounts.User", event="profile_updated")  # own details: routine
        deleted = self.log(A.DELETE, "patients.Patient", user=self.admin, minutes_ago=2, patient_id="PCT-2026-0001")
        self.log(A.EXPORT, "prescriptions.Prescription", minutes_ago=3)
        self.log(A.UPDATE, "accounts.User", user=self.admin, minutes_ago=4, event="password_reset")
        self.log(A.UPDATE, "accounts.User", user=self.admin, minutes_ago=6, fields=["is_active"])
        self.log(A.UPDATE, "clinic.ClinicSettings", user=self.admin, minutes_ago=7)
        self.log(A.UPDATE, "patients.Patient", user=self.admin, minutes_ago=8, event="archived")
        self.log(A.LOGIN, "accounts.User", minutes_ago=60 * 30)  # outside the 24 hours
        self.auth(self.admin)
        AuditLog.objects.filter(action=A.LOGIN, user=self.admin).delete()  # the test's own sign-in
        response = self.client.get(self.URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        data = response.data
        self.assertEqual(data["flagged_total"], 6)
        self.assertEqual(len(data["flagged"]), 5)
        first = data["flagged"][0]
        self.assertEqual((first["id"], first["username"], first["role"]), (deleted.pk, "admin1", "ADMIN"))
        self.assertEqual(data["totals"], {"people": 1, "sign_ins": 1, "opened": 2, "changes": 2})
        self.assertEqual(len(data["routine"]), 25)
        self.assertEqual(sum(h["sessions"] + h["opened"] + h["changes"] for h in data["routine"]), 6)
        self.assertEqual(self.client.get(self.URL, {"hours": 0}).status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(len(self.client.get(self.URL, {"hours": 48}).data["routine"]), 49)

    def test_admin_only(self) -> None:
        for user in (self.doctor, self.receptionist, self.patient_user):
            self.auth(user)
            self.assertEqual(self.client.get(self.URL).status_code, status.HTTP_403_FORBIDDEN)

    def test_list_names_and_flagged_filter(self) -> None:
        AuditLog.objects.all().delete()
        A = AuditLog.Action
        self.log(A.VIEW, "patients.Patient")
        self.log(A.UPDATE, "accounts.User", event="password_changed")
        deleted = self.log(A.DELETE, "patients.Patient", user=self.admin, patient_id="PCT-2026-0001")
        reset = self.log(A.UPDATE, "accounts.User", user=self.admin, event="password_reset")
        self.auth(self.admin)
        AuditLog.objects.filter(action=A.LOGIN).delete()
        rows = self.client.get("/api/audit-logs/").data["results"]
        viewed = next(row for row in rows if row["action"] == "VIEW")
        self.assertEqual(viewed["role"], "DOCTOR")
        self.assertEqual(viewed["name"], self.doctor.get_full_name() or self.doctor.username)
        flagged = self.client.get("/api/audit-logs/", {"flagged": "true"}).data["results"]
        self.assertEqual({row["id"] for row in flagged}, {deleted.pk, reset.pk})
        routine = self.client.get("/api/audit-logs/", {"flagged": "false"}).data["results"]
        self.assertEqual(len(routine), 2)
