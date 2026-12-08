"""Final pre-launch audit: limits on password guessing and on images that unpack into huge pictures."""
import io
import tempfile

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.urls import reverse
from PIL import Image

from apps.core.testing import APITestBase, make_user
from apps.accounts.models import User


def png(width: int, height: int, name: str = "image.png") -> SimpleUploadedFile:
    """A real PNG; a 1-pixel-high strip keeps a wide image tiny in memory."""
    buffer = io.BytesIO()
    Image.new("L", (width, height)).save(buffer, "PNG")
    return SimpleUploadedFile(name, buffer.getvalue(), content_type="image/png")


class PasswordGuessingTests(APITestBase):
    def test_change_password_is_limited_per_user(self) -> None:
        self.auth(self.doctor)
        url = reverse("auth-change-password")
        codes = [self.client.post(url, {"old_password": f"guess-{n}", "new_password": "Another-Pass-99"},
                                  format="json").status_code for n in range(6)]
        self.assertEqual(codes[:5], [400] * 5)
        self.assertEqual(codes[5], 429)

    def test_django_admin_login_is_limited(self) -> None:
        make_user("boss", User.Role.ADMIN, is_staff=True, is_superuser=True)
        url = reverse("admin:login")
        codes = [self.client.post(url, {"username": "boss", "password": f"guess-{n}"}).status_code
                 for n in range(6)]
        self.assertEqual(codes[:5], [200] * 5)  # the form again, with its error
        self.assertEqual(codes[5], 429)
        self.assertEqual(self.client.get(url).status_code, 200)  # the page itself still opens


@override_settings(MEDIA_ROOT=tempfile.mkdtemp())
class ImageSizeTests(APITestBase):
    def test_documents_refuse_images_too_large_to_unpack(self) -> None:
        self.auth(self.receptionist)
        url = reverse("document-list")
        body = {"patient": self.patient.pk, "title": "Scan", "category": "LAB"}
        refused = self.client.post(url, {**body, "file": png(10_001, 1, "scan.png")}, format="multipart")
        self.assertEqual(refused.status_code, 400)
        self.assertIn("too large", refused.data["errors"]["file"][0])
        accepted = self.client.post(url, {**body, "file": png(1200, 800, "scan.png")}, format="multipart")
        self.assertEqual(accepted.status_code, 201, accepted.data)

    def test_logo_longer_side(self) -> None:
        self.auth(self.admin)
        url = reverse("clinic-settings")
        refused = self.client.patch(url, {"logo": png(2001, 1, "logo.png")}, format="multipart")
        self.assertEqual(refused.status_code, 400)
        self.assertIn("2000 pixels", refused.data["errors"]["logo"][0])
        self.assertEqual(self.client.patch(url, {"logo": png(400, 200, "logo.png")}, format="multipart").status_code,
                         200)
