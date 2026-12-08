"""Prescription PDF, QR verification and templates (Phase 10)."""
from typing import Any
from unittest.mock import patch

from django.urls import reverse
from django.utils import timezone
from rest_framework import status

from apps.audit.models import AuditLog
from apps.cases.models import Diagnosis, Visit, Vitals
from apps.core.testing import APITestBase, make_patient, make_user
from apps.patients.models import Allergy

from . import pdf
from .models import Prescription, PrescriptionItem, PrescriptionTemplate
from .verification import make_token


class PrescriptionBase(APITestBase):
    def setUp(self) -> None:
        super().setUp()
        self.prescription = Prescription.objects.create(visit=self.visit, created_by=self.doctor)
        PrescriptionItem.objects.create(prescription=self.prescription, drug_name="Paracetamol 650 mg",
                                        dose="1 tablet", frequency="1-0-1", duration_days=3)

    def complete(self) -> None:
        Visit.objects.filter(pk=self.visit.pk).update(status=Visit.Status.COMPLETED, completed_at=timezone.now())
        self.prescription = Prescription.objects.get(pk=self.prescription.pk)

    def get_pdf(self) -> Any:
        return self.client.get(reverse("prescription-pdf", args=[self.prescription.pk]))


class PdfTests(PrescriptionBase):
    def test_doctor_gets_a_pdf_and_the_export_is_audited(self) -> None:
        self.complete()
        self.auth(self.doctor)
        response = self.get_pdf()
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response["Content-Type"], "application/pdf")
        self.assertTrue(response.content.startswith(b"%PDF-"))
        self.assertIn(self.patient.patient_id, response["Content-Disposition"])
        row = AuditLog.objects.get(action=AuditLog.Action.EXPORT)
        self.assertEqual((row.user, row.patient), (self.doctor, self.patient))

    def test_who_may_download(self) -> None:
        self.auth(self.receptionist)
        self.assertEqual(self.get_pdf().status_code, status.HTTP_403_FORBIDDEN)
        self.auth(self.patient_user)
        self.assertEqual(self.get_pdf().status_code, status.HTTP_404_NOT_FOUND)  # still a draft
        self.complete()
        self.assertEqual(self.get_pdf().status_code, status.HTTP_200_OK)
        self.auth(self.admin)
        self.assertEqual(self.get_pdf().status_code, status.HTTP_403_FORBIDDEN)
        stranger = make_user("pat2", "PATIENT")
        make_patient(phone="9876500044", user=stranger)
        self.auth(stranger)  # someone else's prescription doesn't exist for them (Phase 11)
        self.assertEqual(self.get_pdf().status_code, status.HTTP_404_NOT_FOUND)

    def test_page_shows_allergies_and_vitals_but_never_private_notes(self) -> None:
        Allergy.objects.create(patient=self.patient, substance="Penicillin", severity="SEVERE")
        Vitals.objects.create(visit=self.visit, bp_systolic=120, bp_diastolic=80, weight_kg=60)
        Diagnosis.objects.create(visit=self.visit, description="Viral fever")
        html = pdf.render_html(self.prescription)
        for text in ("Penicillin", "BP 120/80", "Weight 60 kg", "Viral fever", "Paracetamol 650 mg", "REG-1", "DRAFT"):
            self.assertIn(text, html)
        self.assertNotIn(self.visit.doctor_private_notes, html)
        self.assertNotIn("Verification code", html)  # nothing to verify on a draft
        self.complete()
        html = pdf.render_html(self.prescription)
        self.assertIn("Verification code", html)
        self.assertNotIn("DRAFT", html)

    def test_pdf_is_cached_until_something_printed_changes(self) -> None:
        self.complete()
        with patch.object(pdf, "write_pdf", return_value=b"%PDF-fake") as write:
            pdf.pdf_for(self.prescription)
            pdf.pdf_for(self.prescription)
            self.assertEqual(write.call_count, 1)
            Visit.objects.filter(pk=self.visit.pk).update(advice="Rest")
            pdf.pdf_for(Prescription.objects.get(pk=self.prescription.pk))
            self.assertEqual(write.call_count, 2)


class VerifyTests(PrescriptionBase):
    def verify(self, token: str) -> Any:
        self.client.cookies.clear()  # public: no login
        return self.client.get(reverse("verify-prescription", args=[token]))

    def test_good_token_reveals_only_the_minimum(self) -> None:
        self.complete()
        response = self.verify(make_token(self.prescription))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(set(response.data), {"valid", "clinic", "date", "patient_initials", "doctor_name"})
        self.assertTrue(response.data["valid"])
        self.assertEqual(response.data["patient_initials"], "M. J.")
        self.assertEqual(response.data["date"], timezone.localdate().isoformat())
        body = response.content.decode()
        for secret in ("Paracetamol", "Meera", self.patient.patient_id):
            self.assertNotIn(secret, body)

    def test_bad_tampered_or_draft_is_just_invalid(self) -> None:
        token = make_token(self.prescription)
        for bad in (token, "nonsense", "eyJyeCI6MX0:forged"):  # the first one is still a draft
            response = self.verify(bad)
            self.assertEqual(response.status_code, status.HTTP_200_OK)
            self.assertEqual(response.data, {"valid": False})
        self.complete()
        self.assertEqual(self.verify(token[:-2] + "xx").data, {"valid": False})
        Prescription.objects.all().delete()
        self.assertEqual(self.verify(token).data, {"valid": False})


class ApplyTemplateTests(PrescriptionBase):
    def apply(self, template: PrescriptionTemplate) -> Any:
        url = reverse("prescription-apply-template", args=[self.prescription.pk])
        return self.client.post(url, {"template": template.pk}, format="json")

    def template(self, doctor: Any = None) -> PrescriptionTemplate:
        return PrescriptionTemplate.objects.create(doctor=doctor or self.doctor, name="Fever", items=[
            {"drug_name": "paracetamol 650 mg"},
            {"drug_name": "ORS sachet", "frequency": "SOS", "timing": "ANY", "duration_days": 2},
        ])

    def test_adds_only_the_medicines_not_already_there(self) -> None:
        self.auth(self.doctor)
        response = self.apply(self.template())
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual([item["drug_name"] for item in response.data["items"]], ["Paracetamol 650 mg", "ORS sachet"])
        self.assertEqual(response.data["items"][1]["timing"], "ANY")

    def test_own_templates_only_and_not_after_completion(self) -> None:
        self.auth(self.doctor)
        self.assertEqual(self.apply(self.template(self.doctor2)).status_code, status.HTTP_404_NOT_FOUND)
        mine = self.template()
        self.complete()
        self.assertEqual(self.apply(mine).status_code, status.HTTP_409_CONFLICT)
        self.auth(self.admin)
        self.assertEqual(self.apply(mine).status_code, status.HTTP_403_FORBIDDEN)

    def test_template_lines_are_checked(self) -> None:
        self.auth(self.doctor)
        response = self.client.post(reverse("prescription-template-list"), {
            "name": "Bad", "items": [{"drug_name": "A", "timing": "SOMETIME"}]}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("items", response.data["errors"])


class VisitDetailTests(PrescriptionBase):
    def test_visit_detail_lists_the_medicines(self) -> None:
        self.auth(self.doctor)
        response = self.client.get(reverse("visit-detail", args=[self.visit.pk]))
        self.assertEqual(response.data["prescription_items"][0]["drug_name"], "Paracetamol 650 mg")
