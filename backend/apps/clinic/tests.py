"""ClinicSettings singleton tests."""
import io
import tempfile

from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django.urls import reverse
from PIL import Image
from rest_framework import status

from apps.core.testing import APITestBase

from .models import ClinicSettings


class ClinicSettingsSingletonTests(TestCase):
    def test_load_creates_one_row(self) -> None:
        first = ClinicSettings.load()
        second = ClinicSettings.load()
        self.assertEqual(first.pk, 1)
        self.assertEqual(second.pk, 1)
        self.assertEqual(ClinicSettings.objects.count(), 1)

    def test_second_instance_overwrites_instead_of_adding(self) -> None:
        ClinicSettings(name="First").save()
        ClinicSettings(name="Second").save()
        self.assertEqual(ClinicSettings.objects.count(), 1)
        self.assertEqual(ClinicSettings.load().name, "Second")

    def test_cannot_delete(self) -> None:
        settings = ClinicSettings.load()
        with self.assertRaises(ValidationError):
            settings.delete()
        self.assertEqual(ClinicSettings.objects.count(), 1)

    def test_default_slot_minutes(self) -> None:
        self.assertEqual(ClinicSettings.load().slot_minutes, 15)


class ClinicSettingsApiTests(APITestBase):
    def png(self) -> SimpleUploadedFile:
        buffer = io.BytesIO()
        Image.new("RGB", (40, 40), "#1f3a33").save(buffer, "PNG")
        return SimpleUploadedFile("logo.png", buffer.getvalue(), content_type="image/png")

    def test_admin_uploads_and_removes_the_logo(self) -> None:
        with tempfile.TemporaryDirectory() as media, self.settings(MEDIA_ROOT=media):
            self.auth(self.admin)
            url = reverse("clinic-settings")
            response = self.client.patch(url, {"logo": self.png(), "name": "Sage Clinic"}, format="multipart")
            self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
            self.assertNotIn("logo", response.data)
            self.assertTrue(response.data["logo_url"].startswith(reverse("clinic-logo")))
            self.auth(self.receptionist)  # anyone signed in can read the image
            logo = self.client.get(reverse("clinic-logo"))
            self.assertEqual(logo.status_code, 200)
            self.assertTrue(b"".join(logo.streaming_content).startswith(b"\x89PNG"))
            self.auth(self.admin)
            response = self.client.patch(url, {"logo": None}, format="json")
            self.assertIsNone(response.data["logo_url"])
            self.assertEqual(self.client.get(reverse("clinic-logo")).status_code, 404)

    def test_hours_are_validated_and_only_admin_writes(self) -> None:
        self.auth(self.admin)
        url = reverse("clinic-settings")
        response = self.client.patch(url, {"open_time": "18:00", "close_time": "09:00"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.auth(self.doctor)
        self.assertEqual(self.client.patch(url, {"name": "X"}, format="json").status_code, 403)
