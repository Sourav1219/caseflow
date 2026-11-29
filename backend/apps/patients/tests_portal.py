"""Portal logins, duplicate check, temporary-password enforcement and the patient list extras."""
import datetime
import io
import shutil
import tempfile

from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import CommandError, call_command
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from PIL import Image
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.audit.models import AuditLog
from apps.cases.models import Visit, Vitals
from apps.core.management.commands.seed_demo import Command
from apps.core.testing import APITestBase, make_patient

from .filters import years_ago
from .models import Allergy, Patient
from .portal import DIGITS, LETTERS

NEW_PATIENT = {"first_name": "Arjun", "last_name": "Nair", "date_of_birth": "1979-07-02", "gender": "MALE",
               "phone": "9123456780"}


class PortalLoginOnCreateTests(APITestBase):
    def register(self, **extra: object) -> dict:
        self.auth(self.receptionist)
        response = self.client.post(reverse("patient-list"), {**NEW_PATIENT, **extra}, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.response = response
        return response.data

    def test_creates_patient_user_with_temporary_password(self) -> None:
        data = self.register()
        password = data["temp_password"]
        self.assertEqual(len(password), 10)
        self.assertTrue(set(password) <= set(LETTERS + DIGITS))
        patient = Patient.objects.get(pk=data["id"])
        user = patient.user
        self.assertEqual(user.username, patient.patient_id)
        self.assertEqual(data["portal_username"], patient.patient_id)
        self.assertEqual(user.role, User.Role.PATIENT)
        self.assertTrue(user.must_change_password)
        self.assertTrue(user.check_password(password))
        self.assertNotEqual(user.password, password)  # stored hashed
        self.assertEqual(self.response["Cache-Control"], "no-store")

    def test_password_is_returned_only_once(self) -> None:
        data = self.register()
        password = data["temp_password"]
        detail = self.client.get(reverse("patient-detail", args=[data["id"]]))
        self.assertNotIn("temp_password", detail.data)
        patched = self.client.patch(reverse("patient-detail", args=[data["id"]]), {"city": "Pune"}, format="json")
        self.assertNotIn("temp_password", patched.data)
        for row in AuditLog.objects.all():
            self.assertNotIn(password, str(row.details))

    def test_patient_can_log_in_with_lower_case_id(self) -> None:
        data = self.register()
        client = APIClient()
        response = client.post(reverse("auth-login"), {
            "username_or_email": data["patient_id"].lower(), "password": data["temp_password"],
        }, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertTrue(response.data["must_change_password"])
        self.assertEqual(response.data["patient_id"], data["patient_id"])

    def test_failed_create_leaves_no_user(self) -> None:
        self.auth(self.receptionist)
        before = User.objects.count()
        bad = self.client.post(reverse("patient-list"), {**NEW_PATIENT, "phone": self.patient.phone}, format="json")
        self.assertEqual(bad.status_code, 400)
        self.assertEqual(User.objects.count(), before)

    def test_leftover_patient_account_is_reused(self) -> None:
        year = timezone.localdate().year
        next_number = Patient.objects.count() + 1
        orphan = User.objects.create_user(f"PCT-{year}-{next_number:04d}", password="x", role=User.Role.PATIENT)
        data = self.register()
        self.assertEqual(Patient.objects.get(pk=data["id"]).user_id, orphan.pk)

    def test_username_of_staff_is_never_taken_over(self) -> None:
        year = timezone.localdate().year
        next_number = Patient.objects.count() + 1
        User.objects.create_user(f"PCT-{year}-{next_number:04d}", password="x", role=User.Role.RECEPTIONIST)
        self.auth(self.receptionist)
        before = Patient.objects.count()
        response = self.client.post(reverse("patient-list"), NEW_PATIENT, format="json")
        self.assertEqual(response.status_code, 409)
        self.assertEqual(Patient.objects.count(), before)  # rolled back together

    def test_receptionist_records_allergies_at_registration_only(self) -> None:
        data = self.register(allergies=[{"substance": "Penicillin", "severity": "SEVERE"}])
        self.assertEqual(data["allergies"][0]["substance"], "Penicillin")
        self.assertTrue(AuditLog.objects.filter(model_name="patients.Allergy", action="CREATE").exists())
        later = self.client.patch(reverse("patient-detail", args=[data["id"]]), {"allergies": []}, format="json")
        self.assertEqual(later.status_code, 400)
        self.assertEqual(Allergy.objects.filter(patient_id=data["id"]).count(), 1)
        nested = self.client.post(reverse("patient-allergy-list", args=[data["id"]]), {"substance": "Dust"})
        self.assertEqual(nested.status_code, 403)

    def test_multipart_registration_with_allergy_rows(self) -> None:
        self.auth(self.doctor)
        response = self.client.post(reverse("patient-list"), {
            **NEW_PATIENT, "allergies[0]substance": "Dust", "allergies[0]severity": "MILD",
            "allergies[1]substance": "Sulfa", "allergies[1]severity": "MODERATE",
        }, format="multipart")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual({a["substance"] for a in response.data["allergies"]}, {"Dust", "Sulfa"})

    def test_future_birth_date_is_rejected(self) -> None:
        self.auth(self.receptionist)
        tomorrow = timezone.localdate() + datetime.timedelta(days=1)
        response = self.client.post(reverse("patient-list"), {**NEW_PATIENT, "date_of_birth": tomorrow})
        self.assertEqual(response.status_code, 400)
        self.assertIn("date_of_birth", response.data["errors"])


class ResetPortalPasswordTests(APITestBase):
    def url(self, pk: int | None = None) -> str:
        return reverse("patient-reset-portal-password", args=[pk or self.patient.pk])

    def test_receptionist_and_admin_can_reset(self) -> None:
        for actor in (self.receptionist, self.admin):
            self.auth(actor)
            response = self.client.post(self.url())
            self.assertEqual(response.status_code, 200, response.data)
            self.patient_user.refresh_from_db()
            self.assertTrue(self.patient_user.check_password(response.data["temp_password"]))
            self.assertTrue(self.patient_user.must_change_password)
            self.assertEqual(response.data["username"], self.patient_user.username)
        row = AuditLog.objects.filter(details__event="portal_password_reset").first()
        self.assertEqual(row.patient, self.patient)

    def test_doctor_and_patient_cannot_reset(self) -> None:
        for actor in (self.doctor, self.patient_user):
            self.auth(actor)
            self.assertEqual(self.client.post(self.url()).status_code, 403)

    def test_creates_a_login_for_a_patient_without_one(self) -> None:
        older = make_patient("9876500099")
        self.auth(self.receptionist)
        response = self.client.post(self.url(older.pk))
        self.assertEqual(response.status_code, 200, response.data)
        older.refresh_from_db()
        self.assertEqual(older.user.username, older.patient_id)

    def test_reset_ends_earlier_sessions(self) -> None:
        self.patient_user.set_password("Old-Pass!123")
        self.patient_user.save()
        client = APIClient()
        client.post(reverse("auth-login"), {"username_or_email": "pat1", "password": "Old-Pass!123"}, format="json")
        self.auth(self.receptionist)
        self.client.post(self.url())
        self.assertEqual(client.post(reverse("auth-refresh")).status_code, 401)


class TemporaryPasswordEnforcementTests(APITestBase):
    def setUp(self) -> None:
        super().setUp()
        User.objects.filter(pk=self.receptionist.pk).update(must_change_password=True)
        self.auth(self.receptionist)

    def test_data_endpoints_are_refused(self) -> None:
        for url in (reverse("patient-list"), reverse("patient-detail", args=[self.patient.pk])):
            response = self.client.get(url)
            self.assertEqual(response.status_code, 403, url)
            self.assertIn("temporary password", response.data["detail"])

    def test_me_change_password_and_logout_still_work(self) -> None:
        self.assertEqual(self.client.get(reverse("auth-me")).status_code, 200)
        changed = self.client.post(reverse("auth-change-password"), {
            "old_password": "Str0ng-Pass!42", "new_password": "Another-Str0ng-One!7",
        }, format="json")
        self.assertEqual(changed.status_code, 200, changed.data)
        self.assertEqual(self.client.get(reverse("patient-list")).status_code, 200)
        self.assertEqual(self.client.post(reverse("auth-logout")).status_code, 200)


class CheckDuplicateTests(APITestBase):
    def check(self, **params: str) -> list[dict]:
        self.auth(self.receptionist)
        response = self.client.get(reverse("patient-check-duplicate"), params)
        self.assertEqual(response.status_code, 200, response.data)
        return response.data["matches"]

    def test_matches_phone_in_any_format(self) -> None:
        matches = self.check(phone=f"+91 {self.patient.phone}")
        self.assertEqual(matches[0]["patient_id"], self.patient.patient_id)
        self.assertEqual(matches[0]["reasons"], ["phone"])

    def test_matches_name_and_ranks_matching_birth_date_first(self) -> None:
        other = make_patient("9876500077", date_of_birth=datetime.date(2001, 1, 1))
        matches = self.check(name="meera jos", dob="1988-03-14")
        self.assertEqual([m["id"] for m in matches], [self.patient.pk, other.pk])
        self.assertEqual(matches[0]["reasons"], ["name", "dob"])
        self.assertEqual(matches[1]["reasons"], ["name"])

    def test_short_or_empty_input_matches_nothing(self) -> None:
        self.assertEqual(self.check(), [])
        self.assertEqual(self.check(phone="98765"), [])
        self.assertEqual(self.check(name="Me"), [])
        self.assertEqual(self.check(dob="1988-03-14"), [])

    def test_exclude_and_permissions(self) -> None:
        self.assertEqual(self.check(phone=self.patient.phone, exclude=str(self.patient.pk)), [])
        self.auth(self.patient_user)
        self.assertEqual(self.client.get(reverse("patient-check-duplicate")).status_code, 403)


class PatientListExtrasTests(APITestBase):
    def test_last_visit_allergy_flag_age_filter_and_ordering(self) -> None:
        seen = make_patient("9876500011", first_name="Kiran", date_of_birth=years_ago(20))
        Visit.objects.create(patient=seen, doctor=self.doctor, started_at=timezone.now())
        Allergy.objects.create(patient=seen, substance="Dust")
        self.auth(self.receptionist)
        url = reverse("patient-list")
        for ordering in ("-last_visit", "last_visit"):
            rows = self.client.get(url, {"ordering": ordering}).data["results"]
            self.assertEqual(rows[0]["id"], seen.pk, ordering)  # never-seen patients come last
        self.assertIsNotNone(rows[0]["last_visit"])
        self.assertTrue(rows[0]["has_allergy"])
        self.assertIsNone(rows[1]["last_visit"])  # a draft that never started doesn't count
        young = self.client.get(url, {"age_max": 20}).data["results"]
        self.assertEqual([r["id"] for r in young], [seen.pk])
        older = self.client.get(url, {"age_min": 21}).data["results"]
        self.assertEqual([r["id"] for r in older], [self.patient.pk])

    def test_last_vitals(self) -> None:
        url = reverse("patient-last-vitals", args=[self.patient.pk])
        self.auth(self.receptionist)
        self.assertIsNone(self.client.get(url).data["vitals"])
        Vitals.objects.create(visit=self.visit, pulse=88)
        self.assertEqual(self.client.get(url).data["vitals"]["pulse"], 88)


MEDIA = tempfile.mkdtemp(prefix="caseflow-test-media-")


@override_settings(MEDIA_ROOT=MEDIA)
class PatientPhotoTests(APITestBase):
    @classmethod
    def tearDownClass(cls) -> None:
        shutil.rmtree(MEDIA, ignore_errors=True)
        super().tearDownClass()

    def test_photo_is_served_only_to_staff_and_its_owner(self) -> None:
        buffer = io.BytesIO()
        Image.new("RGB", (8, 8)).save(buffer, "JPEG")
        self.auth(self.receptionist)
        upload = SimpleUploadedFile("holiday.jpg", buffer.getvalue(), content_type="image/jpeg")
        detail = reverse("patient-detail", args=[self.patient.pk])
        data = self.client.patch(detail, {"photo": upload}, format="multipart").data
        url = reverse("patient-photo", args=[self.patient.pk])
        self.assertTrue(data["photo_url"].startswith(url))
        self.assertNotIn("photo", data)  # the /media/ path is never exposed
        self.patient.refresh_from_db()
        self.assertNotIn("holiday", self.patient.photo.name)
        for user, expected in ((self.receptionist, 200), (self.doctor, 200), (self.patient_user, 200)):
            self.auth(user)
            self.assertEqual(self.client.get(url).status_code, expected, user.username)
        other = User.objects.create_user("pat2", password="x", role=User.Role.PATIENT)
        self.auth(other)
        self.assertEqual(self.client.get(url).status_code, 403)
        self.client.cookies.clear()
        self.assertEqual(self.client.get(url).status_code, 401)


class DemoResetPortalLoginTests(APITestBase):
    def test_reset_removes_portal_logins_so_ids_can_be_reused(self) -> None:
        self.auth(self.receptionist)
        data = self.client.post(reverse("patient-list"), NEW_PATIENT, format="json").data
        Command(stdout=io.StringIO()).reset()
        self.assertFalse(User.objects.filter(username=data["patient_id"]).exists())
        self.assertFalse(User.objects.filter(pk=self.patient_user.pk).exists())
        self.assertTrue(User.objects.filter(pk=self.receptionist.pk).exists())  # not a demo or portal user


class DemoLoginsTests(APITestBase):
    """seed_demo --logins: demo accounts work again without touching clinical data."""

    def run_logins(self) -> None:
        call_command("seed_demo", logins=True, stdout=io.StringIO())

    def test_creates_staff_and_portal_logins_without_changing_data(self) -> None:
        make_patient("9876500021")
        make_patient("9876500022")
        before = list(Patient.objects.order_by("pk").values_list("pk", "first_name", "updated_at"))[0]
        with override_settings(DEBUG=True):
            self.run_logins()
            self.run_logins()  # safe to repeat
        for username in ("admin_demo", "dr_mehta", "dr_iyer", "reception"):
            self.assertTrue(User.objects.get(username=username).check_password("Demo@1234"), username)
        ready, first_login = Patient.objects.order_by("patient_id")[1:3]
        self.assertEqual(ready.user.username, ready.patient_id)
        self.assertFalse(ready.user.must_change_password)
        self.assertTrue(first_login.user.must_change_password)
        self.assertTrue(first_login.user.check_password("Demo@1234"))
        self.assertEqual(Patient.objects.count(), 3)
        self.assertEqual(list(Patient.objects.order_by("pk").values_list("pk", "first_name", "updated_at"))[0], before)

    def test_refused_outside_development(self) -> None:
        with override_settings(DEBUG=False), self.assertRaises(CommandError):
            self.run_logins()
        self.assertFalse(User.objects.filter(username="admin_demo").exists())
