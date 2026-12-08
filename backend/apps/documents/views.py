"""Patient documents: multipart upload and permission-checked download."""
import io
import os
from typing import Any

from django.db.models import QuerySet
from django.http import FileResponse, HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from PIL import Image, ImageOps, UnidentifiedImageError
from rest_framework import exceptions, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.request import Request

from apps.audit.mixins import AuditedViewSetMixin, log_action
from apps.audit.models import AuditLog
from apps.cases.care import scope_patients
from apps.core.permissions import CARE_TEAM, role_access
from apps.core.schema import crud_schema

from .models import PatientDocument
from .serializers import PatientDocumentSerializer

THUMBNAIL_SIZE = (320, 320)


@crud_schema("Documents", "document", "documents")
class PatientDocumentViewSet(AuditedViewSetMixin, viewsets.ModelViewSet[PatientDocument]):
    """Doctors and receptionists (reports are medical data, so not the admin). Patients use the portal."""

    serializer_class = PatientDocumentSerializer
    permission_classes = [role_access(read=CARE_TEAM, write=CARE_TEAM)]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    filterset_fields = ["patient", "visit", "category"]
    search_fields = ["title"]
    ordering = ["-created_at"]

    def get_queryset(self) -> QuerySet[PatientDocument]:
        # A doctor: their own patients' documents (care.py); receptionists: every patient's.
        # Archived patients' files are hidden from staff (kept, not deleted; the admin restores).
        documents = PatientDocument.objects.select_related("patient", "uploaded_by").filter(
            patient__archived_at__isnull=True)
        return scope_patients(documents, self.request, "patient")

    def get_create_kwargs(self) -> dict[str, Any]:
        return {"uploaded_by": self.request.user, "uploaded_by_patient": False}

    def perform_destroy(self, instance: PatientDocument) -> None:
        file = instance.file
        super().perform_destroy(instance)
        file.delete(save=False)  # remove the file from storage too

    @extend_schema(tags=["Documents"], summary="Download a document", responses={200: OpenApiTypes.BINARY})
    @action(detail=True, methods=["get"])
    def download(self, request: Request, pk: str | None = None) -> FileResponse:
        """Streams the file after the permission check (raw /media/ URLs are never handed out)."""
        doc = self.get_object()
        log_action(request, AuditLog.Action.VIEW, instance=doc, patient=doc.patient, details={"event": "download"})
        return FileResponse(doc.file.open("rb"), filename=os.path.basename(doc.file.name))

    @extend_schema(tags=["Documents"], summary="Small preview of an image document",
                   responses={(200, "image/jpeg"): OpenApiTypes.BINARY, 404: None})
    @action(detail=True, methods=["get"])
    def thumbnail(self, request: Request, pk: str | None = None) -> HttpResponse:
        """For the grid (images only). Not audited: opening or downloading the document is."""
        doc = self.get_object()
        try:
            with doc.file.open("rb") as handle, Image.open(handle) as image:
                preview = ImageOps.exif_transpose(image)
                preview.thumbnail(THUMBNAIL_SIZE)
                buffer = io.BytesIO()
                preview.convert("RGB").save(buffer, format="JPEG", quality=80)
        except (OSError, UnidentifiedImageError, Image.DecompressionBombError) as exc:
            raise exceptions.NotFound("No preview for this file.") from exc
        response = HttpResponse(buffer.getvalue(), content_type="image/jpeg")
        response["Cache-Control"] = "private, max-age=3600"
        return response
