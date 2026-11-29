"""Document upload tests: type and size validation, permission-checked download."""
import io
import shutil
import tempfile
from typing import Any

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.urls import reverse
from PIL import Image
from rest_framework import status

from apps.core.testing import APITestBase

from .models import PatientDocument

PDF_BYTES = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n"
EXE_BYTES = b"MZ\x90\x00\x03\x00\x00\x00" + b"\x00" * 64

TEMP_MEDIA = tempfile.mkdtemp()


@override_settings(MEDIA_ROOT=TEMP_MEDIA)
class DocumentUploadTests(APITestBase):
    @classmethod
    def tearDownClass(cls) -> None:
        super().tearDownClass()
        shutil.rmtree(TEMP_MEDIA, ignore_errors=True)

    def setUp(self) -> None:
        super().setUp()
        self.auth(self.receptionist)

    def upload(self, name: str, content: bytes) -> Any:
        return self.client.post(reverse("document-list"), {
            "patient": self.patient.pk, "title": "Report", "category": "LAB",
            "file": SimpleUploadedFile(name, content),
        }, format="multipart")

    def test_rejects_exe(self) -> None:
        response = self.upload("setup.exe", EXE_BYTES)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("Only PDF, JPG, JPEG, PNG and WEBP", response.data["errors"]["file"][0])
        self.assertFalse(PatientDocument.objects.exists())

    def test_rejects_exe_renamed_to_pdf(self) -> None:
        response = self.upload("report.pdf", EXE_BYTES)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("does not match", response.data["errors"]["file"][0])

    def test_rejects_12_mb_file(self) -> None:
        response = self.upload("scan.pdf", PDF_BYTES + b"0" * (12 * 1024 * 1024))
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("too large", response.data["errors"]["file"][0])

    def test_accepts_pdf_and_downloads_through_api_only(self) -> None:
        response = self.upload("cbc.pdf", PDF_BYTES)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertNotIn("file", response.data)  # no raw /media/ URL
        self.assertEqual(response.data["uploaded_by"], self.receptionist.pk)
        download = self.client.get(response.data["download_url"])
        self.assertEqual(download.status_code, status.HTTP_200_OK)
        self.assertEqual(b"".join(download.streaming_content), PDF_BYTES)

    def test_thumbnail_is_a_small_jpeg_for_images_only(self) -> None:
        buffer = io.BytesIO()
        Image.new("RGBA", (900, 600), (30, 60, 50, 255)).save(buffer, format="PNG")
        photo = self.upload("xray.png", buffer.getvalue()).data
        response = self.client.get(reverse("document-thumbnail", args=[photo["id"]]))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response["Content-Type"], "image/jpeg")
        with Image.open(io.BytesIO(response.content)) as preview:
            self.assertEqual(preview.size, (320, 213))
        pdf = self.upload("cbc.pdf", PDF_BYTES).data
        self.assertEqual(self.client.get(reverse("document-thumbnail", args=[pdf["id"]])).status_code, 404)

    def test_patient_and_anonymous_cannot_upload_or_download(self) -> None:
        doc = self.upload("cbc.pdf", PDF_BYTES).data
        self.auth(self.patient_user)
        self.assertEqual(self.upload("x.pdf", PDF_BYTES).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get(doc["download_url"]).status_code, status.HTTP_403_FORBIDDEN)
        self.client.cookies.clear()
        self.assertEqual(self.client.get(doc["download_url"]).status_code, status.HTTP_401_UNAUTHORIZED)
