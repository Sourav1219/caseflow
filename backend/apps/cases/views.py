"""Visit endpoints: case taking for doctors, vitals for receptionists."""
from typing import Any

from django.db.models import QuerySet
from drf_spectacular.utils import extend_schema
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import BasePermission
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.serializers import BaseSerializer

from apps.audit.mixins import AuditedViewSetMixin, log_action
from apps.audit.models import AuditLog
from apps.core.exceptions import Conflict
from apps.core.permissions import ADMIN, CLINICAL_ROLES, DOCTOR, RECEPTIONIST, role_access, user_role
from apps.core.schema import crud_schema

from . import services
from .filters import VisitFilter
from .models import Visit, Vitals
from .serializers import VisitDetailSerializer, VisitListSerializer, VitalsSerializer

COMPLETED_MESSAGE = "This visit is completed and can no longer be edited."


def ensure_editable(visit: Visit) -> None:
    """Completed visits are read-only: any change returns 409."""
    if visit.status == Visit.Status.COMPLETED:
        raise Conflict(COMPLETED_MESSAGE)


@crud_schema("Visits", "visit", "visits")
class VisitViewSet(AuditedViewSetMixin, viewsets.ModelViewSet[Visit]):
    """Doctors: full access. Admin: read only. Receptionists: only the vitals action. Patients: none."""

    filterset_class = VisitFilter
    search_fields = ["patient__patient_id", "patient__first_name", "patient__last_name"]
    ordering_fields = ["started_at", "created_at", "completed_at"]
    audit_view = True

    def get_queryset(self) -> QuerySet[Visit]:
        return Visit.objects.select_related("patient", "doctor", "appointment").prefetch_related(
            "diagnoses", "chief_complaints", "complaint_progress"
        )

    def get_permissions(self) -> list[BasePermission]:
        if self.action == "vitals":
            return [role_access(read=(DOCTOR, ADMIN, RECEPTIONIST), write=(DOCTOR, RECEPTIONIST))()]
        return [role_access(read=CLINICAL_ROLES, write=(DOCTOR,))()]

    def get_serializer_class(self) -> type[BaseSerializer[Any]]:
        if self.action == "list":
            return VisitListSerializer
        if self.action == "vitals":
            return VitalsSerializer
        return VisitDetailSerializer

    def get_create_kwargs(self) -> dict[str, Any]:
        return {"doctor": self.request.user}

    def perform_create(self, serializer: BaseSerializer[Any]) -> None:
        """A doctor creating a visit is starting the consultation now."""
        super().perform_create(serializer)
        services.start_consultation(serializer.instance)

    def on_retrieve(self, instance: Visit) -> None:
        """The first time a doctor opens a waiting draft, the consultation starts."""
        if user_role(self.request) == DOCTOR and instance.status == Visit.Status.DRAFT and not instance.started_at:
            services.start_consultation(instance)

    def perform_update(self, serializer: BaseSerializer[Any]) -> None:
        ensure_editable(serializer.instance)
        super().perform_update(serializer)

    def perform_destroy(self, instance: Visit) -> None:
        """Only drafts can be deleted."""
        ensure_editable(instance)
        super().perform_destroy(instance)

    @extend_schema(tags=["Visits"], summary="Complete a visit (makes it read-only)", request=None,
                   responses={200: VisitDetailSerializer, 409: None})
    @action(detail=True, methods=["post"])
    def complete(self, request: Request, pk: str | None = None) -> Response:
        """Sets status COMPLETED and completed_at; the linked appointment becomes COMPLETED."""
        visit = self.get_object()
        if visit.status == Visit.Status.COMPLETED:
            raise Conflict("This visit is already completed.")
        services.complete_visit(visit)
        log_action(request, AuditLog.Action.UPDATE, instance=visit, patient=visit.patient,
                   details={"fields": ["status", "completed_at"]})
        return Response(self.get_serializer(Visit.objects.get(pk=visit.pk)).data)

    @extend_schema(methods=["GET"], tags=["Visits"], summary="Get a visit's vitals",
                   responses={200: VitalsSerializer})
    @extend_schema(methods=["PUT", "PATCH"], tags=["Visits"], summary="Record vitals for a visit",
                   request=VitalsSerializer, responses={200: VitalsSerializer, 409: None})
    @action(detail=True, methods=["get", "put", "patch"])
    def vitals(self, request: Request, pk: str | None = None) -> Response:
        """Receptionists record vitals here without access to the rest of the visit. Upserts."""
        visit = self.get_object()
        existing = Vitals.objects.filter(visit=visit).first()
        if request.method == "GET":
            return Response(VitalsSerializer(existing).data if existing else VitalsSerializer(Vitals()).data)
        ensure_editable(visit)
        serializer = VitalsSerializer(existing, data=request.data, partial=request.method == "PATCH")
        serializer.is_valid(raise_exception=True)
        vitals = serializer.save(visit=visit, recorded_by=request.user)
        log_action(request, AuditLog.Action.UPDATE if existing else AuditLog.Action.CREATE, instance=vitals,
                   patient=visit.patient, details={"fields": sorted(serializer.validated_data)})
        return Response(VitalsSerializer(vitals).data,
                        status=status.HTTP_200_OK if existing else status.HTTP_201_CREATED)
