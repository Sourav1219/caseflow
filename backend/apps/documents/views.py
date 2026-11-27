"""Patient documents: multipart upload and permission-checked download."""
import os
from typing import Any

from django.db.models import QuerySet
from django.http import FileResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.request import Request

from apps.audit.mixins import AuditedViewSetMixin, log_action
from apps.audit.models import AuditLog
from apps.core.permissions import IsStaff
from apps.core.schema import crud_schema

from .models import PatientDocument
from .serializers import PatientDocumentSerializer


@crud_schema("Documents", "document", "documents")
class PatientDocumentViewSet(AuditedViewSetMixin, viewsets.ModelViewSet[PatientDocument]):
    """Staff only for now (the patient portal arrives in Phase 11)."""

    serializer_class = PatientDocumentSerializer
    permission_classes = [IsStaff]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    filterset_fields = ["patient", "visit", "category"]
    search_fields = ["title"]
    ordering = ["-created_at"]

    def get_queryset(self) -> QuerySet[PatientDocument]:
        return PatientDocument.objects.select_related("patient", "uploaded_by")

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
