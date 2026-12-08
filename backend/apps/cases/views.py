"""Visit endpoints: case taking for doctors, vitals for receptionists."""
from typing import Any

from django.db import transaction
from django.db.models import QuerySet
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import SAFE_METHODS, BasePermission
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.serializers import BaseSerializer

from apps.audit.mixins import AuditedViewSetMixin, log_action
from apps.audit.models import AuditLog
from apps.core.exceptions import Conflict
from apps.core.permissions import CARE_TEAM, CLINICAL_ROLES, DOCTOR, RECEPTIONIST, role_access, user_role
from apps.core.schema import crud_schema

from . import compare, services
from .care import ensure_own_visit, scope_visits
from .filters import VisitFilter
from .models import Visit, Vitals
from .serializers import (
    CompareQuerySerializer,
    DraftVisitSerializer,
    MissingItemSerializer,
    VisitCompareSerializer,
    VisitDetailSerializer,
    VisitHistorySerializer,
    VisitListSerializer,
    VitalsSerializer,
)

def ensure_editable(visit: Visit) -> None:
    """Completed visits are read-only: any change returns 409."""
    if visit.status == Visit.Status.COMPLETED:
        raise Conflict(services.COMPLETED_MESSAGE)


@crud_schema("Visits", "visit", "visits")
class VisitViewSet(AuditedViewSetMixin, viewsets.ModelViewSet[Visit]):
    """Doctors: full access. Receptionists: only the vitals action. Admin and patients: none."""

    filterset_class = VisitFilter
    search_fields = ["patient__patient_id", "patient__first_name", "patient__last_name"]
    ordering_fields = ["started_at", "created_at", "completed_at"]
    audit_view = True

    def get_queryset(self) -> QuerySet[Visit]:
        # Archived patients' visits are kept but hidden (the admin can restore the patient).
        queryset = Visit.objects.filter(patient__archived_at__isnull=True).select_related(
            "patient", "doctor", "appointment"
        ).prefetch_related("diagnoses", "chief_complaints", "complaint_progress")
        return scope_visits(queryset, self.request)  # a doctor: their patients' visits (care.py)

    def get_permissions(self) -> list[BasePermission]:
        if self.action == "vitals":
            return [role_access(read=CARE_TEAM, write=CARE_TEAM)()]
        if self.action == "drafts":
            return [role_access(read=(DOCTOR,), write=())()]
        return [role_access(read=CLINICAL_ROLES, write=(DOCTOR,))()]

    def get_serializer_class(self) -> type[BaseSerializer[Any]]:
        if self.action == "list":
            return VisitListSerializer
        if self.action == "vitals":
            return VitalsSerializer
        if self.action == "drafts":
            return DraftVisitSerializer
        if self.action == "history":
            return VisitHistorySerializer
        return VisitDetailSerializer

    def get_create_kwargs(self) -> dict[str, Any]:
        return {"doctor": self.request.user}

    def perform_create(self, serializer: BaseSerializer[Any]) -> None:
        """A doctor creating a visit is starting the consultation now."""
        super().perform_create(serializer)
        services.start_consultation(serializer.instance)

    def on_retrieve(self, instance: Visit) -> None:
        """The first time a doctor opens a waiting draft, the consultation starts."""
        if (user_role(self.request) == DOCTOR and instance.doctor_id == self.request.user.pk
                and instance.status == Visit.Status.DRAFT and not instance.started_at):
            services.start_consultation(instance)

    def perform_update(self, serializer: BaseSerializer[Any]) -> None:
        ensure_own_visit(serializer.instance, self.request)
        ensure_editable(serializer.instance)
        super().perform_update(serializer)

    def perform_destroy(self, instance: Visit) -> None:
        """Only drafts can be deleted."""
        ensure_own_visit(instance, self.request)
        ensure_editable(instance)
        super().perform_destroy(instance)

    @extend_schema(
        tags=["Visits"], summary="Complete a visit (makes it read-only)", request=None,
        responses={
            200: VisitDetailSerializer,
            400: inline_serializer("VisitNotReady", {
                "detail": serializers.CharField(),
                "errors": serializers.DictField(child=serializers.ListField(child=serializers.CharField())),
                "missing": MissingItemSerializer(many=True),
            }),
            409: None,
        },
    )
    @action(detail=True, methods=["post"])
    def complete(self, request: Request, pk: str | None = None) -> Response:
        """Checks the required parts (vitals, a chief complaint, a diagnosis); if any is missing returns
        400 with `missing`. Otherwise sets COMPLETED and completed_at (the visit is locked from now on)
        and the linked appointment becomes COMPLETED."""
        visit = self.get_object()
        ensure_own_visit(visit, request)
        if visit.status == Visit.Status.COMPLETED:
            raise Conflict("This visit is already completed.")
        with transaction.atomic():  # wait for any save still running, then check and complete
            visit = services.lock_visit(visit.pk)
            missing = services.missing_for_completion(visit)
            if not missing:
                services.complete_visit(visit)
        if missing:
            return Response(
                {
                    "detail": "This visit can't be completed yet.",
                    "errors": {item["section"]: [item["message"]] for item in missing},
                    "missing": missing,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        log_action(request, AuditLog.Action.UPDATE, instance=visit, patient=visit.patient,
                   details={"fields": ["status", "completed_at"]})
        return Response(self.get_serializer(Visit.objects.get(pk=visit.pk)).data)

    @extend_schema(tags=["Visits"], summary="The signed-in doctor's open drafts",
                   responses={200: DraftVisitSerializer(many=True)})
    @action(detail=False, methods=["get"], pagination_class=None, filter_backends=[])
    def drafts(self, request: Request) -> Response:
        """Drafts of the signed-in doctor, most recently touched first (not paginated)."""
        visits = (
            Visit.objects.filter(doctor=request.user, status=Visit.Status.DRAFT, patient__archived_at__isnull=True)
            .select_related("patient", "doctor", "vitals", "present_illness", "review_of_systems", "examination")
            .prefetch_related("chief_complaints", "complaint_progress", "diagnoses")
            .order_by("-updated_at")
        )
        return Response(DraftVisitSerializer(visits, many=True, context={"request": request}).data)

    @extend_schema(tags=["Visits"], summary="Compare two visits of one patient",
                   parameters=[CompareQuerySerializer], responses={200: VisitCompareSerializer})
    @action(detail=False, methods=["get"], pagination_class=None, filter_backends=[])
    def compare(self, request: Request) -> Response:
        """Both visits in full plus the differences: vital changes, complaints new / resolved /
        persisting, diagnoses added / removed. `a` in the answer is always the older visit."""
        query = CompareQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        queryset = self.get_queryset()
        first = get_object_or_404(queryset, pk=query.validated_data["a"])
        second = get_object_or_404(queryset, pk=query.validated_data["b"])
        if first.patient_id != second.patient_id:
            raise serializers.ValidationError({"b": ["Both visits must belong to the same patient."]})
        result = compare.compare_visits(first, second)
        for visit in (result["a"], result["b"]):
            log_action(request, AuditLog.Action.VIEW, instance=visit, patient=visit.patient)
        return Response(VisitCompareSerializer(result, context={"request": request}).data)

    @extend_schema(methods=["GET"], tags=["Visits"], summary="The patient's history, as shown in the case wizard",
                   responses={200: VisitHistorySerializer})
    @extend_schema(methods=["PUT"], tags=["Visits"],
                   summary="Save the patient's history from the case wizard (also snapshots it on the visit)",
                   request=VisitHistorySerializer, responses={200: VisitHistorySerializer, 409: None})
    @action(detail=True, methods=["get", "put"])
    def history(self, request: Request, pk: str | None = None) -> Response:
        """Past conditions, surgeries, family history, medications and social history of the visit's
        patient. PUT writes them to the patient record, so they carry into future visits."""
        visit = self.get_object()
        if request.method in SAFE_METHODS:  # HEAD too: DRF routes it here, and it must never save
            return Response(VisitHistorySerializer.read(visit.patient, visit.history_reviewed_at))
        ensure_own_visit(visit, request)
        ensure_editable(visit)
        serializer = VisitHistorySerializer(data=request.data, context={"patient": visit.patient})
        serializer.is_valid(raise_exception=True)
        data = serializer.save_for(visit)
        log_action(request, AuditLog.Action.UPDATE, instance=visit, patient=visit.patient,
                   details={"fields": ["history", *sorted(key for key in serializer.validated_data
                                                          if key != "unchanged")]})
        return Response(data)

    @extend_schema(methods=["GET"], tags=["Visits"], summary="Get a visit's vitals",
                   responses={200: VitalsSerializer})
    @extend_schema(methods=["PUT", "PATCH"], tags=["Visits"], summary="Record vitals for a visit",
                   request=VitalsSerializer, responses={200: VitalsSerializer, 409: None})
    @action(detail=True, methods=["get", "put", "patch"])
    def vitals(self, request: Request, pk: str | None = None) -> Response:
        """Receptionists record vitals here without access to the rest of the visit. Upserts."""
        visit = self.get_object()
        existing = Vitals.objects.filter(visit=visit).first()
        if request.method in SAFE_METHODS:  # HEAD too: DRF routes it here, and it must never save
            return Response(VitalsSerializer(existing).data if existing else VitalsSerializer(Vitals()).data)
        ensure_own_visit(visit, request)  # doctors; receptionists record vitals for every doctor
        ensure_editable(visit)
        with transaction.atomic():  # the desk and the doctor may save vitals at the same moment
            visit = services.lock_visit(visit.pk)
            existing = Vitals.objects.filter(visit=visit).first()
            serializer = VitalsSerializer(existing, data=request.data, partial=request.method == "PATCH")
            serializer.is_valid(raise_exception=True)
            vitals = serializer.save(visit=visit, recorded_by=request.user)
        log_action(request, AuditLog.Action.UPDATE if existing else AuditLog.Action.CREATE, instance=vitals,
                   patient=visit.patient, details={"fields": sorted(serializer.validated_data)})
        return Response(VitalsSerializer(vitals).data,
                        status=status.HTTP_200_OK if existing else status.HTTP_201_CREATED)
