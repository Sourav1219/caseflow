"""Second site audit: size limits, list limits, formats and date windows (apps/core/validators.py)."""
import datetime

from django.urls import reverse
from django.utils import timezone

from apps.appointments.models import DoctorSchedule
from apps.core.testing import PASSWORD, APITestBase
from apps.core.validators import ADDRESS_MAX, TEXT_MAX

ROS = "review_of_systems"


class TextAndListLimitTests(APITestBase):
    def patch_visit(self, body: dict[str, object]) -> object:
        return self.client.patch(reverse("visit-detail", args=[self.visit.pk]), body, format="json")

    def test_free_text_has_a_ceiling(self) -> None:
        self.auth(self.doctor)
        for body in ({"advice": "x" * (TEXT_MAX + 1)}, {"doctor_private_notes": "x" * (TEXT_MAX + 1)},
                     {"present_illness": {"narrative": "x" * (TEXT_MAX + 1)}}):
            self.assertEqual(self.patch_visit(body).status_code, 400, body.keys())
        self.assertEqual(self.patch_visit({"advice": "x" * TEXT_MAX}).status_code, 200)
        self.auth(self.receptionist)
        url = reverse("patient-detail", args=[self.patient.pk])
        self.assertEqual(self.client.patch(url, {"address": "a" * (ADDRESS_MAX + 1)}, format="json").status_code, 400)

    def test_visit_lists_and_json_sections(self) -> None:
        self.auth(self.doctor)
        bad = [
            {"diagnoses": [{"description": "d"}] * 21},
            {"chief_complaints": [{"complaint": "c"}] * 21},
            {ROS: {"data": {"general": {"positives": [1], "negatives": [], "notes": ""}}}},
            {ROS: {"data": {"general": {"positives": ["Fever"] * 41, "negatives": [], "notes": ""}}}},
            {ROS: {"data": {"general": {"positives": [], "negatives": [], "notes": "n" * 1001}}}},
            {"examination": {"systemic_examination": {"made_up": "x"}}},
            {"examination": {"systemic_examination": {"cns": {"deep": 1}}}},
            {"examination": {"body_map": [{"view": "front", "x": 0.5, "y": 0.5}] * 31}},
            {"examination": {"body_map": [{"view": "front", "x": 5, "y": 0.5}]}},
            {"examination": {"body_map": [{"view": "front", "x": 0.5, "y": 0.5, "pain": 11}]}},
        ]
        for body in bad:
            self.assertEqual(self.patch_visit(body).status_code, 400, body)
        ok = self.patch_visit({"examination": {"body_map": [
            {"id": "a1", "view": "back", "x": 0.4, "y": 0.6, "label": "Ache", "pain": 6}],
            "systemic_examination": {"cns": "Oriented"}}})
        self.assertEqual(ok.status_code, 200)

    def test_icd10_and_follow_up_window(self) -> None:
        self.auth(self.doctor)
        response = self.patch_visit({"diagnoses": [{"description": "Diabetes", "icd10_code": " e11.9 "}]})
        self.assertEqual(response.data["diagnoses"][0]["icd10_code"], "E11.9")
        self.assertEqual(self.patch_visit({"diagnoses": [{"description": "d", "icd10_code": "<b>"}]}).status_code,
                         400)
        today = timezone.localdate()
        self.assertEqual(self.patch_visit({"follow_up_date": str(today + datetime.timedelta(days=366))})
                         .status_code, 400)
        self.assertEqual(self.patch_visit({"follow_up_date": str(today + datetime.timedelta(days=365))})
                         .status_code, 200)

    def test_prescription_and_template_medicine_limits(self) -> None:
        self.auth(self.doctor)
        line = {"drug_name": "Paracetamol", "frequency": "1-0-1", "duration_days": 5}
        url = reverse("prescription-list")
        self.assertEqual(self.client.post(url, {"visit": self.visit.pk, "items": [line] * 31}, format="json")
                         .status_code, 400)
        self.assertEqual(self.client.post(reverse("prescription-template-list"),
                                          {"name": "Big", "items": [line] * 31}, format="json").status_code, 400)


class FormatAndWindowTests(APITestBase):
    def test_city_uses_name_characters(self) -> None:
        self.auth(self.receptionist)
        url = reverse("patient-detail", args=[self.patient.pk])
        self.assertEqual(self.client.patch(url, {"city": "123<b>"}, format="json").status_code, 400)
        self.assertEqual(self.client.patch(url, {"city": "Navi  Mumbai"}, format="json").data["city"], "Navi Mumbai")

    def test_staff_bookings_within_a_year(self) -> None:
        far = timezone.localdate() + datetime.timedelta(days=400)
        DoctorSchedule.objects.create(doctor=self.doctor, weekday=far.weekday(), start_time=datetime.time(9),
                                      end_time=datetime.time(13))
        self.auth(self.receptionist)
        response = self.client.post(reverse("appointment-list"), {
            "patient": self.patient.pk, "doctor": self.doctor.pk, "date": str(far), "start_time": "10:00"},
            format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("date", response.data["errors"])

    def test_passwords(self) -> None:
        self.auth(self.doctor)
        url = reverse("auth-change-password")
        same = self.client.post(url, {"old_password": PASSWORD, "new_password": PASSWORD}, format="json")
        self.assertEqual(same.data["errors"]["new_password"], ["Choose a password different from your current one."])
        long = self.client.post(url, {"old_password": PASSWORD, "new_password": "Aa1!" * 40}, format="json")
        self.assertEqual(long.status_code, 400)
        self.client.cookies.clear()
        login = self.client.post(reverse("auth-login"), {"username_or_email": "doc1", "password": "x" * 5000},
                                 format="json")
        self.assertEqual(login.status_code, 400)
