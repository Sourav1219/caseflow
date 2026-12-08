"""Drug catalogue, prescriptions and prescription templates."""
from typing import Any

from django.db.models import QuerySet
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import exceptions, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, BasePermission
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.serializers import BaseSerializer
from rest_framework.views import APIView

from apps.audit.mixins import AuditedViewSetMixin, log_action
from apps.audit.models import AuditLog
from apps.cases.care import ensure_own_visit, scope_visits
from apps.cases.models import Visit
from apps.core.exceptions import Conflict
from apps.core.permissions import (
    ADMIN,
    CLINICAL_ROLES,
    DOCTOR,
    PATIENT,
    STAFF_ROLES,
    IsDoctor,
    IsOwnPatientRecord,
    role_access,
    user_role,
)
from apps.core.schema import crud_schema

from . import services
from .models import Drug, Prescription, PrescriptionTemplate
from .pdf import pdf_for
from .serializers import (
    ApplyTemplateSerializer,
    DrugSerializer,
    PrescriptionSerializer,
    PrescriptionTemplateSerializer,
    VerificationSerializer,
)
from .verification import check_token, issued_on


@crud_schema("Drugs", "drug", "drugs")
class DrugViewSet(AuditedViewSetMixin, viewsets.ModelViewSet[Drug]):
    """Staff read (search by name); only admins change the catalogue."""

    queryset = Drug.objects.all()
    serializer_class = DrugSerializer
    permission_classes = [role_access(read=STAFF_ROLES, write=(ADMIN,))]
    filterset_fields = ["form"]
    search_fields = ["name", "generic_name"]
    ordering_fields = ["name"]
    ordering = ["name", "strength"]


@crud_schema("Prescriptions", "prescription", "prescriptions")
class PrescriptionViewSet(AuditedViewSetMixin, viewsets.ModelViewSet[Prescription]):
    """Doctors write; admins read. Prescriptions of completed visits are read-only (409)."""

    serializer_class = PrescriptionSerializer
    permission_classes = [role_access(read=CLINICAL_ROLES, write=(DOCTOR,))]
    filterset_fields = ["visit", "visit__patient"]
    ordering = ["-created_at"]
    audit_view = True

    def get_queryset(self) -> QuerySet[Prescription]:
        queryset = Prescription.objects.select_related(
            "visit__patient", "visit__doctor", "created_by"
        ).prefetch_related("items__drug")
        if user_role(self.request) == PATIENT:  # someone else's prescription is a 404, not a 403
            return queryset.filter(visit__patient__user=self.request.user)
        queryset = queryset.filter(visit__patient__archived_at__isnull=True)  # archived: hidden from staff
        return scope_visits(queryset, self.request, "visit__")  # a doctor: their patients' (care.py)

    def get_permissions(self) -> list[BasePermission]:
        if self.action == "pdf":  # staff doctors and admins, or the patient it belongs to
            return [role_access(read=(*CLINICAL_ROLES, PATIENT), write=())(), IsOwnPatientRecord()]
        return super().get_permissions()

    def get_create_kwargs(self) -> dict[str, Any]:
        return {"created_by": self.request.user}

    def perform_create(self, serializer: BaseSerializer[Any]) -> None:
        ensure_own_visit(serializer.validated_data["visit"], self.request)
        super().perform_create(serializer)

    def perform_update(self, serializer: BaseSerializer[Any]) -> None:
        ensure_own_visit(serializer.instance.visit, self.request)
        self.ensure_editable(serializer.instance)
        super().perform_update(serializer)

    def perform_destroy(self, instance: Prescription) -> None:
        ensure_own_visit(instance.visit, self.request)
        self.ensure_editable(instance)
        super().perform_destroy(instance)

    @staticmethod
    def ensure_editable(prescription: Prescription) -> None:
        if prescription.visit.status == Visit.Status.COMPLETED:
            raise Conflict("This visit is completed; its prescription can no longer be changed.")

    @extend_schema(tags=["Prescriptions"], summary="The prescription as an A4 PDF",
                   responses={(200, "application/pdf"): OpenApiTypes.BINARY, 403: None})
    @action(detail=True, methods=["get"])
    def pdf(self, request: Request, pk: str | None = None) -> HttpResponse:
        """Doctors and admins, or the patient it belongs to (completed visits only for patients).
        Every request is written to the audit log as an export."""
        prescription = self.get_object()
        if user_role(request) == PATIENT and prescription.visit.status != Visit.Status.COMPLETED:
            raise exceptions.NotFound("This prescription isn't ready yet.")
        content = pdf_for(prescription)
        log_action(request, AuditLog.Action.EXPORT, instance=prescription, patient=prescription.visit.patient,
                   details={"event": "prescription_pdf"})
        name = f"prescription-{prescription.visit.patient.patient_id}-{issued_on(prescription):%Y-%m-%d}.pdf"
        response = HttpResponse(content, content_type="application/pdf")
        response["Content-Disposition"] = f'inline; filename="{name}"'
        response["Cache-Control"] = "private, no-store"
        return response

    @extend_schema(tags=["Prescriptions"], summary="Add a saved template's medicines",
                   request=ApplyTemplateSerializer, responses={200: PrescriptionSerializer, 409: None})
    @action(detail=True, methods=["post"], url_path="apply-template")
    def apply_template(self, request: Request, pk: str | None = None) -> Response:
        """The signed-in doctor's own template. Lines already prescribed are not added twice."""
        prescription = self.get_object()
        ensure_own_visit(prescription.visit, request)
        self.ensure_editable(prescription)
        body = ApplyTemplateSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        template = get_object_or_404(PrescriptionTemplate, pk=body.validated_data["template"], doctor=request.user)
        services.apply_template(prescription, template)
        log_action(request, AuditLog.Action.UPDATE, instance=prescription, patient=prescription.visit.patient,
                   details={"fields": ["items"], "template": template.pk})
        return Response(self.get_serializer(self.get_queryset().get(pk=prescription.pk)).data)


@crud_schema("Prescriptions", "prescription template", "prescription templates")
class PrescriptionTemplateViewSet(AuditedViewSetMixin, viewsets.ModelViewSet[PrescriptionTemplate]):
    """Each doctor sees and edits only their own templates."""

    serializer_class = PrescriptionTemplateSerializer
    permission_classes = [IsDoctor]
    search_fields = ["name"]
    ordering = ["name"]
    pagination_class = None

    def get_queryset(self) -> QuerySet[PrescriptionTemplate]:
        if getattr(self, "swagger_fake_view", False):
            return PrescriptionTemplate.objects.none()
        return PrescriptionTemplate.objects.filter(doctor=self.request.user)

    def get_create_kwargs(self) -> dict[str, Any]:
        return {"doctor": self.request.user}


class VerifyPrescriptionView(APIView):
    """Public: what the QR code on a printed prescription leads to."""

    authentication_classes: list[type] = []
    permission_classes = [AllowAny]

    @extend_schema(tags=["Prescriptions"], summary="Check a prescription's QR code (no login)",
                   responses={200: VerificationSerializer}, auth=[])
    def get(self, request: Request, token: str) -> Response:
        """Only whether it is genuine, the clinic, date, patient initials and doctor. Always 200."""
        return Response(VerificationSerializer(check_token(token)).data)
