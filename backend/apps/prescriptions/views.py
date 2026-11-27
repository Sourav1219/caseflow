"""Drug catalogue, prescriptions and prescription templates."""
from typing import Any

from django.db.models import QuerySet
from rest_framework import viewsets
from rest_framework.serializers import BaseSerializer

from apps.audit.mixins import AuditedViewSetMixin
from apps.cases.models import Visit
from apps.core.exceptions import Conflict
from apps.core.permissions import ADMIN, CLINICAL_ROLES, DOCTOR, STAFF_ROLES, IsDoctor, role_access
from apps.core.schema import crud_schema

from .models import Drug, Prescription, PrescriptionTemplate
from .serializers import DrugSerializer, PrescriptionSerializer, PrescriptionTemplateSerializer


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
        return Prescription.objects.select_related("visit__patient", "created_by").prefetch_related("items")

    def get_create_kwargs(self) -> dict[str, Any]:
        return {"created_by": self.request.user}

    def perform_update(self, serializer: BaseSerializer[Any]) -> None:
        self.ensure_editable(serializer.instance)
        super().perform_update(serializer)

    def perform_destroy(self, instance: Prescription) -> None:
        self.ensure_editable(instance)
        super().perform_destroy(instance)

    @staticmethod
    def ensure_editable(prescription: Prescription) -> None:
        if prescription.visit.status == Visit.Status.COMPLETED:
            raise Conflict("This visit is completed; its prescription can no longer be changed.")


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
