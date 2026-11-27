"""Patient document upload with strict type and size checks."""
import os
from typing import Any

from django.conf import settings
from django.core.files.uploadedfile import UploadedFile
from django.urls import reverse
from rest_framework import serializers

from .models import PatientDocument

# Extension -> accepted leading "magic" bytes. The content is checked, not just the file name.
ALLOWED_TYPES: dict[str, tuple[bytes, ...]] = {
    ".pdf": (b"%PDF-",),
    ".jpg": (b"\xff\xd8\xff",),
    ".jpeg": (b"\xff\xd8\xff",),
    ".png": (b"\x89PNG\r\n\x1a\n",),
    ".webp": (b"RIFF",),  # plus "WEBP" at offset 8, checked below
}


def validate_upload(file: UploadedFile) -> None:
    """Allow pdf/jpg/jpeg/png/webp up to MAX_UPLOAD_BYTES, and make sure the bytes match the extension."""
    ext = os.path.splitext(file.name or "")[1].lower()
    if ext not in ALLOWED_TYPES:
        raise serializers.ValidationError("Only PDF, JPG, JPEG, PNG and WEBP files are allowed.")
    limit = settings.MAX_UPLOAD_BYTES
    if file.size is not None and file.size > limit:
        raise serializers.ValidationError(f"File is too large (max {limit // (1024 * 1024)} MB).")
    file.seek(0)
    head = file.read(16)
    file.seek(0)
    matches = any(head.startswith(sig) for sig in ALLOWED_TYPES[ext])
    if ext == ".webp":
        matches = matches and head[8:12] == b"WEBP"
    if not matches:
        raise serializers.ValidationError("File content does not match its extension.")


class PatientDocumentSerializer(serializers.ModelSerializer[PatientDocument]):
    """Upload with multipart/form-data. Files are downloaded through `download_url` (permission-checked)."""

    file = serializers.FileField(write_only=True, validators=[validate_upload])
    file_name = serializers.SerializerMethodField()
    file_size = serializers.SerializerMethodField()
    download_url = serializers.SerializerMethodField()
    uploaded_by_name = serializers.SerializerMethodField()

    class Meta:
        model = PatientDocument
        fields = ["id", "patient", "visit", "title", "category", "file", "file_name", "file_size", "download_url",
                  "uploaded_by", "uploaded_by_name", "uploaded_by_patient", "created_at"]
        read_only_fields = ["uploaded_by", "uploaded_by_patient", "created_at"]
        extra_kwargs = {"visit": {"required": False}}

    def get_file_name(self, doc: PatientDocument) -> str:
        return os.path.basename(doc.file.name) if doc.file else ""

    def get_file_size(self, doc: PatientDocument) -> int | None:
        try:
            return doc.file.size if doc.file else None
        except OSError:
            return None

    def get_download_url(self, doc: PatientDocument) -> str:
        return reverse("document-download", args=[doc.pk])

    def get_uploaded_by_name(self, doc: PatientDocument) -> str | None:
        user = doc.uploaded_by
        return (user.get_full_name() or user.username) if user else None

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        patient = attrs.get("patient") or (self.instance.patient if self.instance else None)
        visit = attrs.get("visit")
        if visit is not None and patient is not None and visit.patient_id != patient.pk:
            raise serializers.ValidationError({"visit": "Visit belongs to another patient."})
        if self.instance is not None and "patient" in attrs and attrs["patient"] != self.instance.patient:
            raise serializers.ValidationError({"patient": "Can't move a document to another patient."})
        return attrs
