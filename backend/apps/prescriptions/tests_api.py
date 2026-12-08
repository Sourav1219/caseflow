"""Prescription, template and drug API tests."""
from django.urls import reverse
from rest_framework import status

from apps.cases.models import Visit
from apps.core.testing import APITestBase

from .models import Drug, PrescriptionItem, PrescriptionTemplate


class PrescriptionApiTests(APITestBase):
    def setUp(self) -> None:
        super().setUp()
        self.drug = Drug.objects.create(name="Paracetamol", form="TABLET", strength="650 mg")
        self.auth(self.doctor)

    def test_create_with_items_then_replace_items(self) -> None:
        response = self.client.post(reverse("prescription-list"), {
            "visit": self.visit.pk,
            "items": [{"drug": self.drug.pk, "dose": "1 tablet", "frequency": "1-0-1", "duration_days": 5},
                      {"drug_name": "ORS sachet", "frequency": "SOS"}],
        }, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["items"][0]["drug_name"], "Paracetamol 650 mg (Tablet)")
        self.assertEqual(response.data["created_by"], self.doctor.pk)
        url = reverse("prescription-detail", args=[response.data["id"]])
        self.client.patch(url, {"items": [{"drug_name": "Cetirizine 10 mg", "frequency": "0-0-1"}]}, format="json")
        self.assertEqual(list(PrescriptionItem.objects.values_list("drug_name", flat=True)), ["Cetirizine 10 mg"])

    def test_item_needs_drug_or_name(self) -> None:
        response = self.client.post(reverse("prescription-list"),
                                    {"visit": self.visit.pk, "items": [{"dose": "1"}]}, format="json")
        self.assertIn("items.0.drug_name", response.data["errors"])

    def test_cannot_prescribe_on_completed_visit(self) -> None:
        Visit.objects.filter(pk=self.visit.pk).update(status=Visit.Status.COMPLETED)
        response = self.client.post(reverse("prescription-list"), {"visit": self.visit.pk}, format="json")
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)

    def test_receptionist_and_admin_limits(self) -> None:
        self.auth(self.receptionist)
        self.assertEqual(self.client.get(reverse("prescription-list")).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get(reverse("drug-list")).status_code, status.HTTP_200_OK)
        self.assertEqual(self.client.post(reverse("drug-list"), {"name": "X"}).status_code, 403)
        self.auth(self.admin)  # prescriptions are medical records: not for the admin
        self.assertEqual(self.client.get(reverse("prescription-list")).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.post(reverse("prescription-list"), {"visit": self.visit.pk}).status_code, 403)
        self.assertEqual(self.client.post(reverse("drug-list"), {"name": "Azithromycin", "form": "TABLET",
                                                                 "strength": "500 mg"}).status_code, 201)

    def test_drug_search(self) -> None:
        response = self.client.get(reverse("drug-list"), {"search": "parac"})
        self.assertEqual(response.data["count"], 1)


class TemplateApiTests(APITestBase):
    def test_doctor_sees_only_own_templates(self) -> None:
        PrescriptionTemplate.objects.create(doctor=self.doctor2, name="Theirs", items=[{"drug_name": "A"}])
        self.auth(self.doctor)
        created = self.client.post(reverse("prescription-template-list"),
                                   {"name": "Viral fever", "items": [{"drug_name": "Paracetamol 650 mg"}]},
                                   format="json")
        self.assertEqual(created.status_code, status.HTTP_201_CREATED, created.data)
        names = [t["name"] for t in self.client.get(reverse("prescription-template-list")).data]
        self.assertEqual(names, ["Viral fever"])
        theirs = PrescriptionTemplate.objects.get(name="Theirs")
        response = self.client.get(reverse("prescription-template-detail", args=[theirs.pk]))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        bad = self.client.post(reverse("prescription-template-list"), {"name": "Bad", "items": [{}]}, format="json")
        self.assertIn("items", bad.data["errors"])
