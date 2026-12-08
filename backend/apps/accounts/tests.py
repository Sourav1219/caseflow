"""Auth API tests: cookies, refresh rotation, logout, CSRF, throttling, password change, staff."""
from typing import Any

from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient

from apps.audit.models import AuditLog
from apps.core.testing import PASSWORD, APITestBase

from .models import User

LOGIN = reverse("auth-login")
ME = reverse("auth-me")
LOGOUT = reverse("auth-logout")
REFRESH = reverse("auth-refresh")


class LoginCookieTests(APITestBase):
    def login(self, identifier: str = "doc1", password: str = PASSWORD) -> Any:
        return self.client.post(LOGIN, {"username_or_email": identifier, "password": password})

    def test_login_sets_httponly_cookies_and_returns_me(self) -> None:
        response = self.login()
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        for name in ("access", "refresh"):
            cookie = response.cookies[name]
            self.assertTrue(cookie.value)
            self.assertTrue(cookie["httponly"])
            self.assertEqual(cookie["samesite"], "Lax")
            self.assertEqual(cookie["path"], "/")
        self.assertEqual(response.cookies["access"]["max-age"], 15 * 60)
        self.assertEqual(response.cookies["refresh"]["max-age"], 7 * 24 * 3600)
        self.assertEqual(response.data["role"], "DOCTOR")
        self.assertEqual(response.data["doctor_profile"]["registration_number"], "REG-1")
        self.assertNotIn("access", response.data)  # tokens never appear in the JSON body
        self.assertTrue(AuditLog.objects.filter(user=self.doctor, action="LOGIN").exists())

    def test_login_by_email_case_insensitive(self) -> None:
        response = self.login("DOC1@example.com")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["username"], "doc1")

    def test_wrong_password_401_with_standard_error_shape(self) -> None:
        response = self.login(password="nope")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(response.data, {"detail": "Invalid username/email or password.", "errors": {}})
        self.assertNotIn("access", response.cookies)

    def test_inactive_user_cannot_log_in(self) -> None:
        User.objects.filter(pk=self.doctor2.pk).update(is_active=False)
        self.assertEqual(self.login("doc2").status_code, status.HTTP_401_UNAUTHORIZED)

    def test_me_works_with_cookie_only(self) -> None:
        self.login()
        response = self.client.get(ME)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["username"], "doc1")

    def test_me_without_cookie_is_401(self) -> None:
        self.assertEqual(self.client.get(ME).status_code, status.HTTP_401_UNAUTHORIZED)

    def test_patient_me_includes_patient_id(self) -> None:
        self.login("pat1")
        self.assertEqual(self.client.get(ME).data["patient_id"], self.patient.patient_id)

    def test_logout_clears_cookies_and_blacklists_refresh(self) -> None:
        self.login()
        old_refresh = self.client.cookies["refresh"].value
        response = self.client.post(LOGOUT)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        for name in ("access", "refresh"):
            self.assertEqual(response.cookies[name].value, "")
            self.assertEqual(response.cookies[name]["max-age"], 0)
        self.assertEqual(self.client.get(ME).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertTrue(AuditLog.objects.filter(user=self.doctor, action="LOGOUT").exists())
        # The old refresh token can't be used any more.
        self.client.cookies["refresh"] = old_refresh
        self.assertEqual(self.client.post(REFRESH).status_code, status.HTTP_401_UNAUTHORIZED)

    def test_refresh_rotates_and_old_token_is_rejected(self) -> None:
        self.login()
        old_refresh = self.client.cookies["refresh"].value
        response = self.client.post(REFRESH)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        new_refresh = response.cookies["refresh"].value
        self.assertNotEqual(new_refresh, old_refresh)
        self.assertTrue(response.cookies["access"].value)
        self.client.cookies["refresh"] = old_refresh
        reused = self.client.post(REFRESH)
        self.assertEqual(reused.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(reused.cookies["refresh"].value, "")  # cleared on failure

    def test_sixth_login_attempt_in_a_minute_is_throttled(self) -> None:
        for _ in range(5):
            self.assertEqual(self.login(password="wrong").status_code, status.HTTP_401_UNAUTHORIZED)
        response = self.login()  # even correct credentials are blocked now
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertIn("Too many login attempts", response.data["detail"])

    def test_throttle_is_per_client_ip_behind_proxy(self) -> None:
        for _ in range(5):
            self.client.post(LOGIN, {"username_or_email": "x", "password": "y"}, HTTP_X_FORWARDED_FOR="203.0.113.1")
        other_ip = self.client.post(LOGIN, {"username_or_email": "doc1", "password": PASSWORD},
                                    HTTP_X_FORWARDED_FOR="203.0.113.2")
        self.assertEqual(other_ip.status_code, status.HTTP_200_OK)


class CsrfTests(APITestBase):
    def setUp(self) -> None:
        super().setUp()
        self.client = APIClient(enforce_csrf_checks=True)

    def test_login_without_csrf_header_is_403(self) -> None:
        response = self.client.post(LOGIN, {"username_or_email": "doc1", "password": PASSWORD})
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn("CSRF", response.data["detail"])

    def test_login_with_csrf_header_works(self) -> None:
        self.client.get(reverse("auth-csrf"))
        token = self.client.cookies["csrftoken"].value
        response = self.client.post(LOGIN, {"username_or_email": "doc1", "password": PASSWORD},
                                    HTTP_X_CSRFTOKEN=token)
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_authenticated_unsafe_request_needs_csrf_but_get_does_not(self) -> None:
        self.auth(self.receptionist)
        self.assertEqual(self.client.get(reverse("patient-list")).status_code, status.HTTP_200_OK)
        body = {"first_name": "A", "date_of_birth": "1990-01-01", "gender": "MALE", "phone": "9000000001"}
        self.assertEqual(self.client.post(reverse("patient-list"), body).status_code, status.HTTP_403_FORBIDDEN)
        self.client.get(reverse("auth-csrf"))
        token = self.client.cookies["csrftoken"].value
        response = self.client.post(reverse("patient-list"), body, HTTP_X_CSRFTOKEN=token)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)


class ChangePasswordTests(APITestBase):
    def test_change_password_clears_flag_and_keeps_session(self) -> None:
        User.objects.filter(pk=self.receptionist.pk).update(must_change_password=True)
        self.client.post(LOGIN, {"username_or_email": "recep1", "password": PASSWORD})
        response = self.client.post(reverse("auth-change-password"),
                                    {"old_password": PASSWORD, "new_password": "An0ther-Good-One"})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data["must_change_password"])
        self.receptionist.refresh_from_db()
        self.assertTrue(self.receptionist.check_password("An0ther-Good-One"))
        self.assertEqual(self.client.get(ME).status_code, status.HTTP_200_OK)
        log = AuditLog.objects.filter(user=self.receptionist, action="UPDATE").latest("timestamp")
        self.assertNotIn("An0ther-Good-One", str(log.details))

    def test_wrong_old_password_and_weak_new_password(self) -> None:
        self.auth(self.receptionist)
        url = reverse("auth-change-password")
        wrong = self.client.post(url, {"old_password": "bad", "new_password": "An0ther-Good-One"})
        self.assertEqual(wrong.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("old_password", wrong.data["errors"])
        weak = self.client.post(url, {"old_password": PASSWORD, "new_password": "123"})
        self.assertIn("new_password", weak.data["errors"])


class OwnProfileTests(APITestBase):
    def test_staff_edit_their_own_details_and_it_is_logged(self) -> None:
        self.auth(self.doctor)
        response = self.client.patch(ME, {
            "first_name": "Asha", "phone": "+91 98765 43210", "username": "root", "role": "ADMIN",
            "doctor_profile": {"specialization": "Diabetes", "registration_number": "HACK"},
        }, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data["first_name"], "Asha")
        self.assertEqual(response.data["username"], "doc1")  # not editable
        self.assertEqual(response.data["role"], "DOCTOR")
        self.assertEqual(response.data["doctor_profile"]["specialization"], "Diabetes")
        self.assertEqual(response.data["doctor_profile"]["registration_number"], "REG-1")
        entry = AuditLog.objects.get(user=self.doctor, action="UPDATE")
        self.assertEqual(entry.details["event"], "profile_updated")
        self.assertEqual(entry.details["fields"], ["first_name", "phone", "specialization"])

    def test_nothing_changed_writes_no_audit_row(self) -> None:
        self.auth(self.doctor)
        response = self.client.patch(ME, {"email": self.doctor.email}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(AuditLog.objects.filter(action="UPDATE").exists())

    def test_invalid_values_are_refused(self) -> None:
        User.objects.filter(pk=self.doctor.pk).update(email="doc1@example.com")
        self.auth(self.admin)
        response = self.client.patch(ME, {
            "first_name": "", "email": "DOC1@example.com", "phone": "12",
            "doctor_profile": {"qualification": "MBBS"},
        }, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        for field in ("first_name", "email", "phone", "doctor_profile"):
            self.assertIn(field, response.data["errors"])

    def test_patients_and_temporary_passwords_cannot_edit(self) -> None:
        self.auth(self.patient_user)
        response = self.client.patch(ME, {"first_name": "X"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        User.objects.filter(pk=self.doctor.pk).update(must_change_password=True)
        self.auth(User.objects.get(pk=self.doctor.pk))
        response = self.client.patch(ME, {"first_name": "X"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)


class StaffTests(APITestBase):
    def test_admin_creates_doctor_with_temporary_password(self) -> None:
        self.auth(self.admin)
        response = self.client.post(reverse("staff-list"), {
            "username": "newdoc", "first_name": "Neha", "last_name": "Rao", "email": "neha@example.com",
            "role": "DOCTOR", "doctor_profile": {"qualification": "MBBS", "registration_number": "REG-99"},
        }, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        temp = response.data["temporary_password"]
        user = User.objects.get(username="newdoc")
        self.assertTrue(user.must_change_password)
        self.assertTrue(user.check_password(temp))
        self.assertEqual(user.doctor_profile.registration_number, "REG-99")
        self.assertNotIn("temporary_password", self.client.get(reverse("staff-detail", args=[user.pk])).data)
        log = AuditLog.objects.filter(action="CREATE", object_id=str(user.pk)).get()
        self.assertNotIn(temp, str(log.details))

    def test_schedule_is_saved_replaced_and_validated(self) -> None:
        self.auth(self.admin)
        url = reverse("staff-detail", args=[self.doctor.pk])
        week = [{"weekday": 0, "start_time": "09:00", "end_time": "13:00"},
                {"weekday": 0, "start_time": "17:00", "end_time": "20:00"}]
        response = self.client.patch(url, {"schedules": week}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(len(response.data["schedules"]), 2)
        overlap = [{"weekday": 2, "start_time": "09:00", "end_time": "13:00"},
                   {"weekday": 2, "start_time": "12:00", "end_time": "14:00"}]
        response = self.client.patch(url, {"schedules": overlap}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("schedules.1.start_time", response.data["errors"])
        backwards = [{"weekday": 1, "start_time": "13:00", "end_time": "09:00"}]
        self.assertEqual(self.client.patch(url, {"schedules": backwards}, format="json").status_code, 400)
        self.assertEqual(self.doctor.schedules.count(), 2)  # unchanged by the refused requests
        self.assertEqual(self.client.patch(url, {"schedules": []}, format="json").status_code, 200)
        self.assertEqual(self.doctor.schedules.count(), 0)
        response = self.client.patch(reverse("staff-detail", args=[self.receptionist.pk]),
                                     {"schedules": week}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_doctor_requires_profile_and_non_admin_forbidden(self) -> None:
        self.auth(self.admin)
        response = self.client.post(reverse("staff-list"), {"username": "x", "first_name": "Xavier", "role": "DOCTOR"},
                                    format="json")
        self.assertIn("doctor_profile", response.data["errors"])
        self.auth(self.doctor)
        self.assertEqual(self.client.get(reverse("staff-list")).status_code, status.HTTP_403_FORBIDDEN)

    def test_deactivate_blocks_login(self) -> None:
        self.auth(self.admin)
        response = self.client.post(reverse("staff-deactivate", args=[self.receptionist.pk]))
        self.assertFalse(response.data["is_active"])
        self.client.cookies.clear()
        login = self.client.post(LOGIN, {"username_or_email": "recep1", "password": PASSWORD})
        self.assertEqual(login.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_doctor_list_for_staff_only(self) -> None:
        self.auth(self.receptionist)
        response = self.client.get(reverse("doctor-list"))
        self.assertEqual({d["full_name"] for d in response.data}, {"Doc1", "Doc2"})
        self.auth(self.patient_user)
        self.assertEqual(self.client.get(reverse("doctor-list")).status_code, status.HTTP_403_FORBIDDEN)
