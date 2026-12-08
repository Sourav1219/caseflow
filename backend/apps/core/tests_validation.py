"""The validation audit: every field means the same thing through the forms and the API."""
import datetime
import io

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from django.utils import timezone
from PIL import Image
from rest_framework import serializers, status

from apps.accounts.models import User
from apps.cases.models import Vitals
from apps.clinic.models import ClinicSettings
from apps.core import validators
from apps.core.testing import PASSWORD, APITestBase
from apps.patients.models import Patient

BASE = {"first_name": "Asha", "last_name": "Rao", "date_of_birth": "1990-05-17", "gender": "FEMALE"}


class SharedRuleTests(APITestBase):
    def test_indian_mobile(self) -> None:
        for typed in ("9876543210", "+91 98765 43210", "+91-98765-43210", "919876543210", "098765 43210",
                      "(98765) 43210", "98765.43210"):
            self.assertEqual(validators.indian_mobile(typed), "9876543210", typed)
        for typed in ("1234567890", "5876543210", "987654321", "+91 91 98765 43210", "+1 415 555 0100",
                      "98765abcde", "98765 4321O", ""):
            with self.assertRaises(serializers.ValidationError, msg=typed):
                validators.indian_mobile(typed)
        self.assertEqual(validators.indian_mobile("  ", required=False), "")

    def test_clinic_phone(self) -> None:
        self.assertEqual(validators.clinic_phone("080 2345 6789"), "08023456789")
        self.assertEqual(validators.clinic_phone("+91 80 2345 6789"), "8023456789")
        self.assertEqual(validators.clinic_phone("98450 12345"), "9845012345")
        for typed in ("hello", "1800 123", "0123456789"):
            with self.assertRaises(serializers.ValidationError, msg=typed):
                validators.clinic_phone(typed)

    def test_person_name(self) -> None:
        for name in ("Asha", "प्रिया", "முருகன்", "José", "José", "D'Souza", "D’Souza", "Anne-Marie",
                     "A. K. Rao", "Jr.", "Mary  Ann"):
            validators.person_name(name, "name")
        for name in ("R2D2", "Asha😀", "<b>Asha</b>", "...", "007", "-Asha", "Asha-", "   "):
            with self.assertRaises(serializers.ValidationError, msg=name):
                validators.person_name(name, "name")
        self.assertEqual(validators.person_name("  Mary   Ann ", "name"), "Mary Ann")


class PhoneTests(APITestBase):
    def register(self, **values: object) -> object:
        self.auth(self.receptionist)
        return self.client.post(reverse("patient-list"), {**BASE, **values}, format="json")

    def test_patient_phone_is_stored_as_ten_digits_and_duplicates_are_caught_in_any_format(self) -> None:
        created = self.register(phone="+91 98765 11111")
        self.assertEqual((created.status_code, created.data["phone"]), (201, "9876511111"))
        for typed in ("9876511111", "098765 11111", "91-98765-11111"):
            again = self.register(phone=typed, first_name="Bina")
            self.assertEqual(again.status_code, status.HTTP_400_BAD_REQUEST, typed)
            self.assertIn("already has this mobile", again.data["errors"]["phone"][0])
        for typed in ("1234567890", "+1 415 555 0100", "5876543210"):
            self.assertEqual(self.register(phone=typed).status_code, status.HTTP_400_BAD_REQUEST, typed)
        edit = self.client.patch(reverse("patient-detail", args=[created.data["id"]]), {"phone": "+91-1234567890"},
                                 format="json")
        self.assertEqual(edit.status_code, status.HTTP_400_BAD_REQUEST)

    def test_emergency_contact_phone_and_name(self) -> None:
        self.assertEqual(self.register(phone="9876522222", emergency_contact_phone="call me").status_code, 400)
        self.assertEqual(self.register(phone="9876522222", emergency_contact_name="007").status_code, 400)
        ok = self.register(phone="9876522222", emergency_contact_phone="+91 99887 76655", emergency_contact_name="Ravi")
        self.assertEqual((ok.status_code, ok.data["emergency_contact_phone"]), (201, "9988776655"))

    def test_portal_staff_profile_and_clinic_phones(self) -> None:
        self.auth(self.patient_user)
        self.assertEqual(self.client.patch("/api/portal/me/", {"phone": "+44 7911 123456"}, format="json").status_code, 400)
        self.assertEqual(self.client.patch("/api/portal/me/", {"emergency_contact_phone": "xyz"}, format="json").status_code, 400)
        mine = self.client.patch("/api/portal/me/", {"phone": "+91 99000 11122"}, format="json")
        self.assertEqual(mine.data["phone"], "9900011122")
        self.auth(self.admin)
        staff = self.client.post(reverse("staff-list"), {"role": "RECEPTIONIST", "username": "recep9", "first_name": "Ria",
                                                         "phone": "not a phone"}, format="json")
        self.assertIn("phone", staff.data["errors"])
        self.auth(self.doctor)
        self.assertEqual(self.client.patch(reverse("auth-me"), {"phone": "1111111111"}, format="json").status_code, 400)
        self.assertEqual(self.client.patch(reverse("auth-me"), {"phone": "+91 98450 12345"}, format="json").data["phone"],
                         "9845012345")
        self.auth(self.admin)
        self.assertEqual(self.client.patch(reverse("clinic-settings"), {"phone": "hello"}, format="json").status_code, 400)
        self.client.patch(reverse("clinic-settings"), {"phone": "080 2345 6789"}, format="json")
        self.assertEqual(ClinicSettings.load().phone, "08023456789")

    def test_signup_phone(self) -> None:
        def signup(phone: str) -> object:
            cache.clear()
            return self.client.post("/api/auth/signup/", {**BASE, "phone": phone, "email": f"{phone[-4:]}@example.com",
                                    "password": "Kx!92mPq#rT", "accept_terms": True}, format="json")
        self.assertEqual(signup("+1 415 555 0101").status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(signup("+91 98765 00001").status_code, status.HTTP_400_BAD_REQUEST)  # Meera's number
        made = signup("+91 98450 77777")
        self.assertEqual(made.status_code, status.HTTP_201_CREATED, made.data)
        self.assertTrue(Patient.objects.filter(phone="9845077777").exists())


class NameTests(APITestBase):
    def test_names_everywhere(self) -> None:
        self.auth(self.receptionist)
        for name in ("R2D2", "Asha😀", "<b>Asha</b>", "..."):
            response = self.client.post(reverse("patient-list"), {**BASE, "first_name": name, "phone": "9876533333"},
                                        format="json")
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST, name)
        hindi = self.client.post(reverse("patient-list"), {**BASE, "first_name": "प्रिया", "last_name": "शर्मा",
                                                           "phone": "9876533333"}, format="json")
        self.assertEqual(hindi.status_code, status.HTTP_201_CREATED, hindi.data)
        self.auth(self.admin)
        blank = self.client.post(reverse("staff-list"), {"role": "RECEPTIONIST", "username": "recep8"}, format="json")
        self.assertIn("first_name", blank.data["errors"])
        digits = self.client.post(reverse("staff-list"), {"role": "RECEPTIONIST", "username": "recep8",
                                                          "first_name": "Ria", "last_name": "99"}, format="json")
        self.assertIn("last_name", digits.data["errors"])
        self.auth(self.doctor)
        self.assertEqual(self.client.patch(reverse("auth-me"), {"first_name": "Dr 123"}, format="json").status_code, 400)

    def test_signup_accepts_indian_scripts(self) -> None:
        cache.clear()
        response = self.client.post("/api/auth/signup/", {**BASE, "first_name": "முருகன்", "last_name": "D’Souza",
                                    "phone": "9845066666", "email": "murugan@example.com", "password": "Kx!92mPq#rT",
                                    "accept_terms": True}, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)


class EmailTests(APITestBase):
    def test_staff_email_is_unique_and_lower_case(self) -> None:
        self.auth(self.admin)
        taken = self.client.post(reverse("staff-list"), {"role": "RECEPTIONIST", "username": "recep7", "first_name": "Ria",
                                                         "email": "DOC1@example.com"}, format="json")
        self.assertIn("email", taken.data["errors"])
        made = self.client.post(reverse("staff-list"), {"role": "RECEPTIONIST", "username": "recep7", "first_name": "Ria",
                                                        "email": " Ria.Desk@Example.COM "}, format="json")
        self.assertEqual(made.data["email"], "ria.desk@example.com")

    def test_a_patient_email_never_takes_over_another_accounts_sign_in(self) -> None:
        self.auth(self.receptionist)
        made = self.client.post(reverse("patient-list"), {**BASE, "phone": "9876566666", "email": "Doc2@Example.com"},
                                format="json")
        self.assertEqual(made.data["email"], "doc2@example.com")
        self.assertEqual(User.objects.get(username=made.data["portal_username"]).email, "")  # login left without it
        self.client.cookies.clear()
        cache.clear()
        login = self.client.post("/api/auth/login/", {"username_or_email": "doc2@example.com", "password": PASSWORD})
        self.assertEqual(login.status_code, status.HTTP_200_OK)

    def test_email_changes_reach_the_portal_login(self) -> None:
        self.auth(self.patient_user)
        self.client.patch("/api/portal/me/", {"email": "Meera.New@example.com"}, format="json")
        self.patient_user.refresh_from_db()
        self.assertEqual(self.patient_user.email, "meera.new@example.com")
        self.auth(self.receptionist)
        self.client.patch(reverse("patient-detail", args=[self.patient.pk]), {"email": "meera.desk@example.com",
                                                                              "first_name": "Meeraa"}, format="json")
        self.patient_user.refresh_from_db()
        self.assertEqual((self.patient_user.email, self.patient_user.first_name), ("meera.desk@example.com", "Meeraa"))


class AgeAndPhotoTests(APITestBase):
    def test_age_limit_is_120(self) -> None:
        self.auth(self.receptionist)
        old = (timezone.localdate() - datetime.timedelta(days=366 * 121)).isoformat()
        response = self.client.post(reverse("patient-list"), {**BASE, "date_of_birth": old, "phone": "9876577777"},
                                    format="json")
        self.assertIn("date_of_birth", response.data["errors"])

    def test_photo_size_limits(self) -> None:
        self.auth(self.receptionist)
        buffer = io.BytesIO()
        Image.new("RGB", (4500, 300), "white").save(buffer, "PNG")
        photo = SimpleUploadedFile("wide.png", buffer.getvalue(), content_type="image/png")
        response = self.client.patch(reverse("patient-detail", args=[self.patient.pk]), {"photo": photo},
                                     format="multipart")
        self.assertIn("photo", response.data["errors"])


class VitalsTests(APITestBase):
    def put(self, **values: object) -> object:
        Vitals.objects.filter(visit=self.visit).delete()
        self.auth(self.doctor)
        return self.client.put(reverse("visit-vitals", args=[self.visit.pk]), values, format="json")

    def test_limits(self) -> None:
        for values in ({"pulse": 0}, {"pulse": 600}, {"bp_systolic": 3000}, {"respiratory_rate": 0}, {"spo2": 0},
                       {"temperature_c": "-5"}, {"weight_kg": "0.01"}, {"height_cm": "5"},
                       {"bp_systolic": 80, "bp_diastolic": 120}, {"weight_kg": "300", "height_cm": "50"},
                       {"weight_kg": "70", "height_cm": "35"}):
            self.assertEqual(self.put(**values).status_code, status.HTTP_400_BAD_REQUEST, values)
        fahrenheit = self.put(temperature_c="99.0")
        self.assertIn("°F", fahrenheit.data["errors"]["temperature_c"][0])
        ok = self.put(bp_systolic=120, bp_diastolic=80, pulse=72, temperature_c="37.2", respiratory_rate=16, spo2=98,
                      weight_kg="68.5", height_cm="165")
        self.assertEqual(ok.status_code, status.HTTP_201_CREATED, ok.data)


class ClinicalNumberTests(APITestBase):
    def test_history_dates_and_numbers(self) -> None:
        self.auth(self.doctor)
        pk = self.patient.pk  # born 1988
        bad = [(f"/api/patients/{pk}/conditions/", {"condition": "DM", "diagnosed_year": 3000}),
               (f"/api/patients/{pk}/conditions/", {"condition": "DM", "diagnosed_year": 1950}),
               (f"/api/patients/{pk}/surgeries/", {"procedure": "Appendix", "year": 1899}),
               (f"/api/patients/{pk}/family-history/", {"relation": "FATHER", "condition": "DM", "age_at_onset": 500}),
               (f"/api/patients/{pk}/medications/", {"name": "Metformin", "started_on": "2099-01-01"}),
               (f"/api/patients/{pk}/immunizations/", {"vaccine": "BCG", "date_given": "1980-01-01"})]
        for url, body in bad:
            self.assertEqual(self.client.post(url, body, format="json").status_code, 400, body)
        self.assertEqual(self.client.post(f"/api/patients/{pk}/conditions/", {"condition": "DM", "diagnosed_year": 2015},
                                          format="json").status_code, 201)
        history = self.client.put(reverse("visit-history", args=[self.visit.pk]),
                                  {"conditions": [{"condition": "HTN", "diagnosed_year": 1950}]}, format="json")
        self.assertEqual(history.status_code, status.HTTP_400_BAD_REQUEST)
        smoker = self.client.put(f"/api/patients/{pk}/social-history/",
                                 {"smoking_status": "CURRENT", "cigarettes_per_day": 30000}, format="json")
        self.assertEqual(smoker.status_code, status.HTTP_400_BAD_REQUEST)

    def test_visit_numbers(self) -> None:
        self.auth(self.doctor)
        url = reverse("visit-detail", args=[self.visit.pk])
        for body in ({"chief_complaints": [{"complaint": "Fever", "duration_value": 0, "duration_unit": "DAYS"}]},
                     {"chief_complaints": [{"complaint": "Fever", "duration_value": 5}]},
                     {"follow_up_date": "2020-01-01"}, {"follow_up_date": timezone.localdate().isoformat()}):
            self.assertEqual(self.client.patch(url, body, format="json").status_code, 400, body)
        later = (timezone.localdate() + datetime.timedelta(days=7)).isoformat()
        self.assertEqual(self.client.patch(url, {"follow_up_date": later}, format="json").status_code, 200)
        lines = [{"drug_name": "Paracetamol", "frequency": "1-0-1", "duration_days": 5},
                 {"drug_name": "ORS", "frequency": "SOS"}, {"drug_name": "Vit D", "frequency": "once a week"},
                 {"drug_name": "Iron", "frequency": "1/2-0-1"}]
        made = self.client.post("/api/prescriptions/", {"visit": self.visit.pk, "items": lines}, format="json")
        self.assertEqual(made.status_code, status.HTTP_201_CREATED, made.data)
        for line in ({"drug_name": "X", "duration_days": 0}, {"drug_name": "X", "duration_days": 400},
                     {"drug_name": "X", "frequency": "123"}, {"drug_name": "X", "frequency": "1-0"}):
            response = self.client.patch(f"/api/prescriptions/{made.data['id']}/", {"items": [line]}, format="json")
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST, line)


class SchedulingTests(APITestBase):
    def test_shifts_clinic_and_reasons(self) -> None:
        self.auth(self.admin)
        night = self.client.post(reverse("staff-list"), {
            "role": "DOCTOR", "username": "drnight", "first_name": "Nila",
            "doctor_profile": {"qualification": "MBBS", "registration_number": "R-77"},
            "schedules": [{"weekday": 0, "start_time": "01:00", "end_time": "03:00"}]}, format="json")
        self.assertTrue(any(key.startswith("schedules") for key in night.data["errors"]), night.data)
        for body in ({"slot_minutes": 1000}, {"slot_minutes": 7}, {"working_days": []}, {"working_days": [1, 1]}):
            self.assertEqual(self.client.patch(reverse("clinic-settings"), body, format="json").status_code, 400, body)
        self.assertEqual(self.client.patch(reverse("clinic-settings"), {"slot_minutes": 20}, format="json").status_code, 200)
        self.auth(self.receptionist)
        walk_in = self.client.post(reverse("appointment-walk-in"), {"patient": self.patient.pk, "doctor": self.doctor.pk,
                                                                    "reason": "x" * 501}, format="json")
        self.assertIn("reason", walk_in.data["errors"])
