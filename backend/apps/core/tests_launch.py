"""Fixes from the pre-launch audit (docs/AUDIT.md); each test names its finding id."""
import datetime
from unittest import mock

from django.core.management import CommandError, call_command
from django.test import override_settings
from django.urls import get_resolver, reverse
from django.utils import timezone
from rest_framework_simplejwt.tokens import AccessToken

from apps.appointments import services
from apps.appointments.models import Appointment, DoctorSchedule
from apps.audit.models import AuditLog
from apps.cases.models import Visit, Vitals
from apps.clinic.models import ClinicSettings
from apps.core.testing import PASSWORD, APITestBase, make_patient
from apps.documents.models import PatientDocument
from apps.prescriptions.models import Prescription


class SafeMethodTests(APITestBase):
    def test_p07_head_on_visit_sections_saves_nothing(self) -> None:
        self.auth(self.doctor)
        logged = AuditLog.objects.count()
        for name in ("visit-history", "visit-vitals"):
            response = self.client.head(reverse(name, args=[self.visit.pk]))
            self.assertEqual(response.status_code, 200)
        self.visit.refresh_from_db()
        self.assertIsNone(self.visit.history_reviewed_at)
        self.assertFalse(Vitals.objects.filter(visit=self.visit).exists())
        self.assertEqual(AuditLog.objects.count(), logged)
        self.assertEqual(Visit.objects.get(pk=self.visit.pk).status, Visit.Status.DRAFT)


class DuplicateCheckTests(APITestBase):
    def test_p02_doctors_see_only_their_own_matches_and_archive_stays_hidden(self) -> None:
        archived = make_patient(phone="9876500777", first_name="Meenal", archived_at=timezone.now())
        url = reverse("patient-check-duplicate")
        # Dr 2 has nobody under care: Meera (Dr 1's patient) is only counted, without her details.
        self.auth(self.doctor2)
        data = self.client.get(url, {"phone": self.patient.phone}).data
        self.assertEqual(data["matches"], [])
        self.assertEqual(data["others"], [["phone"]])
        # Dr 1 has a visit with Meera, so her record is shown.
        self.auth(self.doctor)
        data = self.client.get(url, {"phone": self.patient.phone}).data
        self.assertEqual([m["id"] for m in data["matches"]], [self.patient.pk])
        self.assertEqual(data["others"], [])
        # The archived record: hidden from reception, listed for the admin.
        self.auth(self.receptionist)
        data = self.client.get(url, {"phone": "9876500777"}).data
        self.assertEqual((data["matches"], data["others"]), ([], []))
        self.auth(self.admin)
        self.assertEqual([m["id"] for m in self.client.get(url, {"phone": "9876500777"}).data["matches"]],
                         [archived.pk])


class ArchiveScopeTests(APITestBase):
    def test_p03_archived_patients_records_leave_staff_lists_and_the_queue(self) -> None:
        today = timezone.localdate()
        booking = self.book(Appointment.Status.CHECKED_IN, date=today)
        document = PatientDocument.objects.create(patient=self.patient, title="X-ray", uploaded_by=self.doctor,
                                                  file="documents/x.pdf")
        rx = Prescription.objects.create(visit=self.visit, created_by=self.doctor)
        self.patient.archived_at = timezone.now()
        self.patient.save(update_fields=["archived_at"])
        for user in (self.doctor, self.receptionist):
            self.auth(user)
            for name, pk in (("document-detail", document.pk), ("appointment-detail", booking.pk)):
                self.assertEqual(self.client.get(reverse(name, args=[pk])).status_code, 404, (user, name))
            queue = self.client.get(reverse("queue-today")).data
            self.assertEqual(queue["waiting"], [])
        self.auth(self.doctor)
        self.assertEqual(self.client.get(reverse("prescription-detail", args=[rx.pk])).status_code, 404)
        self.assertEqual(self.client.get(reverse("prescription-pdf", args=[rx.pk])).status_code, 404)


class VitalsScopeTests(APITestBase):
    def test_p05_a_colleagues_draft_vitals_stay_hidden(self) -> None:
        Vitals.objects.create(visit=self.visit, pulse=88)  # Dr 1's draft
        self.book(doctor=self.doctor2, start=datetime.time(12, 0))  # Meera is Dr 2's patient too
        self.auth(self.doctor2)
        last = self.client.get(reverse("patient-last-vitals", args=[self.patient.pk])).data
        self.assertIsNone(last["vitals"])
        self.assertEqual(self.client.get(reverse("patient-vitals-history", args=[self.patient.pk])).data, [])
        # Dr 1 (the draft's own doctor) and reception still see it.
        for user in (self.doctor, self.receptionist):
            self.auth(user)
            last = self.client.get(reverse("patient-last-vitals", args=[self.patient.pk])).data
            self.assertEqual(last["vitals"]["pulse"], 88)


class AuditPrivacyTests(APITestBase):
    def test_p06_private_notes_never_named_in_the_audit_log(self) -> None:
        self.auth(self.doctor)
        response = self.client.patch(reverse("visit-detail", args=[self.visit.pk]),
                                     {"doctor_private_notes": "x", "advice": "Rest"}, format="json")
        self.assertEqual(response.status_code, 200)
        entry = AuditLog.objects.filter(action=AuditLog.Action.UPDATE).latest("timestamp")
        self.assertEqual(entry.details["fields"], ["advice"])
        # An older row that still names the field is cleaned when served.
        AuditLog.objects.create(action=AuditLog.Action.UPDATE, model_name="cases.Visit",
                                details={"fields": ["advice", "doctor_private_notes"]})
        self.auth(self.admin)
        rows = self.client.get(reverse("audit-log-list")).data["results"]
        self.assertTrue(all("doctor_private_notes" not in str(row["details"]) for row in rows))


class SessionRevocationTests(APITestBase):
    def test_p08_changing_the_password_ends_other_sessions_at_once(self) -> None:
        other_device = str(AccessToken.for_user(self.receptionist))
        self.auth(self.receptionist)
        self.client.get(reverse("auth-csrf"))
        csrf = self.client.cookies["csrftoken"].value
        changed = self.client.post(reverse("auth-change-password"),
                                   {"old_password": PASSWORD, "new_password": "An0ther-Strong!77"},
                                   format="json", HTTP_X_CSRFTOKEN=csrf)
        self.assertEqual(changed.status_code, 200)
        self.assertEqual(self.client.get(reverse("auth-me")).status_code, 200)  # this device: fresh cookies
        self.client.cookies["access"] = other_device
        self.assertEqual(self.client.get(reverse("auth-me")).status_code, 401)


class DocsTests(APITestBase):
    def test_p11_options_on_swagger_is_405_not_500(self) -> None:
        self.auth(self.admin)
        self.assertEqual(self.client.options(reverse("swagger-ui"), HTTP_ACCEPT="text/html").status_code, 405)
        self.assertEqual(self.client.get(reverse("swagger-ui")).status_code, 200)


class ClinicHoursTests(APITestBase):
    def test_val01_shorter_hours_cant_strand_a_shift_and_slots_stay_inside_the_hours(self) -> None:
        clinic = ClinicSettings.load()
        clinic.working_days = [0, 1, 2, 3, 4, 5, 6]
        clinic.save()
        DoctorSchedule.objects.create(doctor=self.doctor, weekday=4, start_time=datetime.time(9, 0),
                                      end_time=datetime.time(12, 0))
        self.auth(self.admin)
        refused = self.client.patch(reverse("clinic-settings"), {"close_time": "10:00"}, format="json")
        self.assertEqual(refused.status_code, 400)
        self.assertIn("Friday (09:00-12:00)", refused.data["errors"]["close_time"][0])
        self.assertEqual(ClinicSettings.load().close_time, datetime.time(20, 0))
        # A shift left outside the hours some other way (Django admin) still only offers in-hours slots.
        ClinicSettings.objects.filter(pk=1).update(close_time=datetime.time(10, 0))
        friday = timezone.localdate() + datetime.timedelta(days=(4 - timezone.localdate().weekday()) % 7 or 7)
        slots = services.free_slots(self.doctor, friday)
        self.assertTrue(slots)
        self.assertLessEqual(max(slot["end_time"] for slot in slots), datetime.time(10, 0))


class VitalsMergeTests(APITestBase):
    def test_val04_one_changed_vital_merges_and_the_merged_row_is_checked(self) -> None:
        self.auth(self.doctor)
        url = reverse("visit-detail", args=[self.visit.pk])
        self.client.patch(url, {"vitals": {"pulse": 81, "bp_systolic": 120, "bp_diastolic": 80}}, format="json")
        # Two tabs: one changes the pulse, the other the temperature; both survive.
        self.client.patch(url, {"vitals": {"pulse": 82}}, format="json")
        self.client.patch(url, {"vitals": {"temperature_c": "37.4"}}, format="json")
        vitals = Vitals.objects.get(visit=self.visit)
        self.assertEqual((vitals.pulse, str(vitals.temperature_c), vitals.bp_systolic), (82, "37.4", 120))
        # Diastolic sent alone is checked against the stored systolic.
        refused = self.client.patch(url, {"vitals": {"bp_diastolic": 130}}, format="json")
        self.assertEqual(refused.status_code, 400)
        self.assertEqual(Vitals.objects.get(visit=self.visit).bp_diastolic, 80)

    def test_val05_fractions_and_extra_decimals_are_refused_with_the_wizards_messages(self) -> None:
        self.auth(self.doctor)
        url = reverse("visit-vitals", args=[self.visit.pk])
        pulse = self.client.put(url, {"pulse": 72.5}, format="json")
        self.assertEqual(pulse.data["errors"]["pulse"], ["Enter a whole number."])
        temperature = self.client.put(url, {"temperature_c": "37.22"}, format="json")
        self.assertEqual(temperature.data["errors"]["temperature_c"], ["Use at most 1 decimal place."])


class MessageTests(APITestBase):
    def test_val09_missing_registration_fields_use_the_forms_words(self) -> None:
        self.auth(self.receptionist)
        errors = self.client.post(reverse("patient-list"), {"first_name": "  "}, format="json").data["errors"]
        self.assertEqual(errors["first_name"], ["Enter the first name."])
        self.assertEqual(errors["date_of_birth"], ["Enter the date of birth."])
        self.assertEqual(errors["gender"], ["Choose a gender."])
        self.assertEqual(errors["phone"], ["Enter a mobile number."])


class SeedGuardTests(APITestBase):
    def test_d03_seed_demo_needs_demo_site_outside_development(self) -> None:
        with override_settings(DEBUG=False), self.assertRaisesMessage(CommandError, "--demo-site"):
            call_command("seed_demo")

    def test_seed_if_empty_does_nothing_once_patients_exist(self) -> None:
        # Start-up seeding (Dockerfile SEED_DEMO=1) must not fail the container on the second start.
        with override_settings(DEBUG=False):
            call_command("seed_demo", "--demo-site", "--if-empty")  # Meera exists: returns quietly
        self.assertEqual(Visit.objects.count(), 1)


class HealthTests(APITestBase):
    def test_d04_health_is_503_when_the_database_cant_answer(self) -> None:
        self.assertEqual(self.client.get(reverse("health")).status_code, 200)
        with mock.patch("apps.core.views.connection.cursor", side_effect=Exception("down")):
            response = self.client.get(reverse("health"))
        self.assertEqual((response.status_code, response.data["db"]), (503, False))


class MediaTests(APITestBase):
    def test_p01_no_media_route_and_no_signature_address(self) -> None:
        self.assertFalse([p for p in get_resolver().url_patterns if "media" in str(p.pattern)])
        self.auth(self.receptionist)
        doctors = self.client.get(reverse("doctor-list")).data
        rows = doctors["results"] if isinstance(doctors, dict) else doctors
        self.assertTrue(all("signature" not in (row["doctor_profile"] or {}) for row in rows))
