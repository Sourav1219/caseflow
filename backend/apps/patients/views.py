"""Patient and patient-history endpoints."""
from typing import Any

from django.db.models import Model, OuterRef, QuerySet, Subquery
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view, inline_serializer
from rest_framework import exceptions, generics, serializers, viewsets
from rest_framework.decorators import action
from rest_framework.filters import SearchFilter
from rest_framework.permissions import BasePermission
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.serializers import BaseSerializer

from apps.accounts.views import ErrorSerializer
from apps.audit.mixins import AuditedViewSetMixin, log_action
from apps.audit.models import AuditLog
from apps.cases import compare as visit_compare
from apps.cases import services as visit_services
from apps.cases.care import is_doctor, scope_patients, scope_visits
from apps.cases.models import Visit, Vitals
from apps.cases.serializers import (
    VisitDetailSerializer,
    VisitSummarySerializer,
    VitalsPointSerializer,
    VitalsSerializer,
)
from apps.core.permissions import (
    ADMIN,
    CARE_TEAM,
    CLINICAL_ROLES,
    DOCTOR,
    PATIENT,
    RECEPTIONIST,
    STAFF_ROLES,
    IsOwnPatientRecord,
    is_admin,
    role_access,
    user_role,
)
from apps.core.schema import crud_schema

from . import records

from .duplicates import LIMIT as DUPLICATE_LIMIT
from .duplicates import find_duplicates
from .filters import PatientFilter, PatientOrdering
from .models import (
    Allergy,
    FamilyHistory,
    Immunization,
    Medication,
    PastMedicalCondition,
    Patient,
    SocialHistory,
    SurgicalHistory,
)
from .portal import issue_portal_login
from .serializers import (
    AllergySerializer,
    DuplicateMatchSerializer,
    DuplicateQuerySerializer,
    FamilyHistorySerializer,
    ImmunizationSerializer,
    MedicationSerializer,
    PastMedicalConditionSerializer,
    PatientCreatedSerializer,
    PatientListSerializer,
    PatientSerializer,
    PortalLoginSerializer,
    SocialHistorySerializer,
    SurgicalHistorySerializer,
)

PATIENT_PK = OpenApiParameter("patient_pk", int, OpenApiParameter.PATH, description="Patient database id")


def visible_vitals(request: Request) -> QuerySet[Vitals]:
    """Vitals the user may read: for a doctor, their own visits' or completed ones (never a colleague's
    draft, audit P-05); reception records vitals for every doctor, so it reads them all."""
    return scope_visits(Vitals.objects.all(), request, "visit__")


@crud_schema("Patients", "patient", "patients", create=extend_schema(
    tags=["Patients"], summary="Register a patient (also creates the portal login)",
    responses={201: PatientCreatedSerializer},
))
class PatientViewSet(AuditedViewSetMixin, viewsets.ModelViewSet[Patient]):
    """Every staff role reads and edits demographics (the admin without medical fields). Only the admin
    archives, restores and deletes; doctors and receptionists never see archived patients."""

    queryset = Patient.objects.select_related("created_by", "user").prefetch_related("allergies")
    permission_classes = [role_access(read=STAFF_ROLES, write=STAFF_ROLES)]
    filterset_class = PatientFilter
    filter_backends = [DjangoFilterBackend, SearchFilter, PatientOrdering]
    search_fields = ["patient_id", "first_name", "last_name", "phone"]
    ordering_fields = ["created_at", "first_name", "last_name", "patient_id", "date_of_birth", "last_visit"]
    ordering = ["-created_at"]
    http_method_names = ["get", "post", "put", "patch", "delete", "head", "options"]
    audit_view = True

    def get_serializer_class(self) -> type[BaseSerializer[Patient]]:
        return PatientListSerializer if self.action == "list" else PatientSerializer

    def get_permissions(self) -> list[BasePermission]:
        if self.action == "reset_portal_password":
            return [role_access(read=(), write=(RECEPTIONIST, ADMIN))()]
        if self.action in ("start_visit", "follow_up"):
            return [role_access(read=(), write=(DOCTOR,))()]
        if self.action in ("destroy", "archive", "restore"):
            return [role_access(read=(), write=(ADMIN,))()]
        if self.action == "visit_list":  # clinical notes: doctors only
            return [role_access(read=CLINICAL_ROLES, write=())()]
        if self.action in ("vitals_history", "last_vitals"):  # receptionists record vitals; never the admin
            return [role_access(read=CARE_TEAM, write=())()]
        if self.action == "photo":  # staff, or the patient the photo belongs to
            return [role_access(read=(*STAFF_ROLES, PATIENT), write=())(), IsOwnPatientRecord()]
        return super().get_permissions()

    def get_queryset(self) -> QuerySet[Patient]:
        queryset = super().get_queryset()
        if not is_admin(self.request):
            queryset = queryset.active()  # type: ignore[attr-defined]
            queryset = scope_patients(queryset, self.request)  # a doctor: their own patients (care.py)
        elif self.action == "list":  # the admin lists active records, or ?archived=true
            archived = self.request.query_params.get("archived") == "true"
            queryset = queryset.filter(archived_at__isnull=not archived)
        if self.action != "list":
            return queryset
        # Last consultation that actually started (a draft made at check-in doesn't count).
        seen = Visit.objects.filter(patient=OuterRef("pk"), started_at__isnull=False).order_by("-started_at")
        return queryset.annotate(last_visit=Subquery(seen.values("started_at")[:1]))

    def get_create_kwargs(self) -> dict[str, Any]:
        return {"created_by": self.request.user}

    def perform_create(self, serializer: BaseSerializer[Any]) -> None:
        super().perform_create(serializer)
        patient = serializer.instance
        for allergy in getattr(patient, "new_allergies", []):
            log_action(self.request, AuditLog.Action.CREATE, instance=allergy, patient=patient)

    def create(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        response = super().create(request, *args, **kwargs)
        response["Cache-Control"] = "no-store"  # carries the temporary password
        return response

    @extend_schema(tags=["Patients"], summary="Delete a patient permanently (admin)",
                   responses={204: None, 409: ErrorSerializer})
    def destroy(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Only for records without medical data (no visits, no documents), e.g. a duplicate
        registration; their bookings and portal login go too. Otherwise 409: archive instead."""
        patient = self.get_object()
        log_action(request, AuditLog.Action.DELETE, instance=patient, details=records.delete_patient(patient))
        return Response(status=204)

    @extend_schema(tags=["Patients"], summary="Archive a patient (admin)", request=None,
                   responses={200: PatientSerializer, 409: ErrorSerializer})
    @action(detail=True, methods=["post"])
    def archive(self, request: Request, pk: str | None = None) -> Response:
        """Hides the record from doctors and reception, switches off the portal login and cancels
        upcoming bookings. Nothing is deleted; restore brings it back."""
        patient = self.get_object()
        cancelled = records.archive_patient(patient, request.user)
        log_action(request, AuditLog.Action.UPDATE, instance=patient, patient=patient,
                   details={"event": "archived", "appointments_cancelled": cancelled})
        return Response(PatientSerializer(patient, context=self.get_serializer_context()).data)

    @extend_schema(tags=["Patients"], summary="Restore an archived patient (admin)", request=None,
                   responses={200: PatientSerializer, 409: ErrorSerializer})
    @action(detail=True, methods=["post"])
    def restore(self, request: Request, pk: str | None = None) -> Response:
        """The record is visible again and the portal login works (cancelled bookings stay cancelled)."""
        patient = self.get_object()
        records.restore_patient(patient)
        log_action(request, AuditLog.Action.UPDATE, instance=patient, patient=patient,
                   details={"event": "restored"})
        return Response(PatientSerializer(patient, context=self.get_serializer_context()).data)

    @extend_schema(tags=["Visits"], summary="Start (or resume) today's case for this patient", request=None,
                   responses={200: VisitDetailSerializer, 201: VisitDetailSerializer})
    @action(detail=True, methods=["post"], url_path="visits/start")
    def start_visit(self, request: Request, pk: str | None = None) -> Response:
        """Doctors only. Returns the doctor's draft for this patient from today (200), e.g. the one made
        at check-in, or creates a new DRAFT visit (201). Either way the consultation clock starts."""
        patient = self.get_object()
        visit, created = visit_services.start_visit(patient, request.user)
        if created:
            log_action(request, AuditLog.Action.CREATE, instance=visit, patient=patient)
        data = VisitDetailSerializer(Visit.objects.get(pk=visit.pk), context={"request": request}).data
        return Response(data, status=201 if created else 200)

    @extend_schema(tags=["Visits"], summary="The patient's completed visits, newest first",
                   responses={200: VisitSummarySerializer(many=True)})
    @action(detail=True, methods=["get"], url_path="visits", pagination_class=None, filter_backends=[])
    def visit_list(self, request: Request, pk: str | None = None) -> Response:
        """Doctors only. Compact rows for the timeline (not paginated)."""
        patient = self.get_object()
        visits = (
            Visit.objects.filter(patient=patient, status=Visit.Status.COMPLETED)
            .select_related("doctor", "vitals")
            .prefetch_related("chief_complaints", "complaint_progress", "diagnoses")
            .order_by("-completed_at", "-pk")
        )
        log_action(request, AuditLog.Action.VIEW, instance=patient, patient=patient, details={"event": "visits"})
        return Response(VisitSummarySerializer(visits, many=True).data)

    @extend_schema(tags=["Visits"], summary="Start (or resume) a follow-up of the last completed visit",
                   request=None, responses={200: VisitDetailSerializer, 201: VisitDetailSerializer})
    @action(detail=True, methods=["post"], url_path="visits/follow-up")
    def follow_up(self, request: Request, pk: str | None = None) -> Response:
        """Doctors only. A DRAFT follow-up linked to the latest completed visit, with each of its active
        complaints marked "Same" (201). Today's draft is reused (200). 400 if never seen before."""
        patient = self.get_object()
        visit, created = visit_services.start_follow_up(patient, request.user)
        if created:
            log_action(request, AuditLog.Action.CREATE, instance=visit, patient=patient)
        data = VisitDetailSerializer(Visit.objects.get(pk=visit.pk), context={"request": request}).data
        return Response(data, status=201 if created else 200)

    @extend_schema(tags=["Visits"], summary="Vitals over time (BP, pulse, weight, BMI, SpO2)",
                   responses={200: VitalsPointSerializer(many=True)})
    @action(detail=True, methods=["get"], url_path="vitals-history", pagination_class=None, filter_backends=[])
    def vitals_history(self, request: Request, pk: str | None = None) -> Response:
        """Doctors and receptionists. Oldest first, one point per visit that recorded any of these."""
        patient = self.get_object()
        rows = visible_vitals(request)
        return Response(VitalsPointSerializer(visit_compare.vitals_history(patient, rows), many=True).data)

    @extend_schema(tags=["Patients"], summary="Issue a new temporary portal password", request=None,
                   responses={200: PortalLoginSerializer})
    @action(detail=True, methods=["post"], url_path="reset-portal-password")
    def reset_portal_password(self, request: Request, pk: str | None = None) -> Response:
        """Receptionist or admin. Also creates the login if the patient never had one."""
        patient = self.get_object()
        password = issue_portal_login(patient)
        log_action(request, AuditLog.Action.UPDATE, instance=patient, patient=patient,
                   details={"event": "portal_password_reset"})
        response = Response({"username": patient.user.username, "temp_password": password})
        response["Cache-Control"] = "no-store"
        return response

    @extend_schema(tags=["Patients"], summary="Find possible duplicate records",
                   parameters=[DuplicateQuerySerializer],
                   responses=inline_serializer("Duplicates", {
                       "matches": DuplicateMatchSerializer(many=True),
                       "others": serializers.ListField(child=serializers.ListField(child=serializers.CharField())),
                   }))
    @action(detail=False, methods=["get"], url_path="check-duplicate", pagination_class=None, filter_backends=[])
    def check_duplicate(self, request: Request) -> Response:
        """Matches the same phone number, or the same name (a matching birth date ranks it higher)."""
        query = DuplicateQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        # Archived records only for the admin. A doctor sees the details of their own patients only;
        # anyone else who matches is just counted ("others"), so the form can still say "ask the front
        # desk" without showing a stranger's name, phone and birth date (audit P-02).
        base = Patient.objects.all() if user_role(request) == ADMIN else Patient.objects.active()
        matches = find_duplicates(**query.validated_data, queryset=base, limit=None)
        others: list[list[str]] = []
        if is_doctor(request):
            mine = set(scope_patients(base.filter(pk__in=[m.pk for m in matches]), request)
                       .values_list("pk", flat=True))
            others = [m.reasons for m in matches if m.pk not in mine]  # type: ignore[attr-defined]
            matches = [m for m in matches if m.pk in mine]
        return Response({"matches": DuplicateMatchSerializer(matches[:DUPLICATE_LIMIT], many=True).data,
                         "others": others[:DUPLICATE_LIMIT]})

    @extend_schema(tags=["Patients"], summary="Latest recorded vitals",
                   responses=inline_serializer("LastVitals", {
                       "recorded_at": serializers.DateTimeField(allow_null=True),
                       "vitals": VitalsSerializer(allow_null=True),
                   }))
    @action(detail=True, methods=["get"], url_path="last-vitals")
    def last_vitals(self, request: Request, pk: str | None = None) -> Response:
        """Receptionists record vitals, so the care team (not the admin) may read the latest set."""
        patient = self.get_object()
        vitals = visible_vitals(request).filter(visit__patient=patient).order_by("-created_at").first()
        return Response({
            "recorded_at": vitals.created_at if vitals else None,
            "vitals": VitalsSerializer(vitals).data if vitals else None,
        })

    @extend_schema(tags=["Patients"], summary="The patient's photo", responses={(200, "image/*"): bytes})
    @action(detail=True, methods=["get"])
    def photo(self, request: Request, pk: str | None = None) -> FileResponse:
        """Served only after a permission check."""
        patient = self.get_object()
        if not patient.photo or not patient.photo.storage.exists(patient.photo.name):
            raise exceptions.NotFound("This patient has no photo.")
        response = FileResponse(patient.photo.open("rb"))
        response["Cache-Control"] = "private, max-age=3600"
        return response


class PatientChildViewSet(AuditedViewSetMixin, viewsets.ModelViewSet[Any]):
    """Base for /api/patients/{patient_pk}/<history>/. Lists are not paginated (they are short)."""

    model: type[Model]
    read_roles: tuple[str, ...] = CLINICAL_ROLES
    write_roles: tuple[str, ...] = (DOCTOR,)
    pagination_class = None
    filter_backends: list[type] = []

    def get_permissions(self) -> list[BasePermission]:
        return [role_access(read=self.read_roles, write=self.write_roles)()]

    def get_patient(self) -> Patient:
        if not hasattr(self, "_patient"):
            patients = scope_patients(Patient.objects.active(), self.request)
            self._patient = get_object_or_404(patients, pk=self.kwargs["patient_pk"])
        return self._patient

    def get_queryset(self) -> QuerySet[Any]:
        if getattr(self, "swagger_fake_view", False):
            return self.model.objects.none()
        return self.model.objects.filter(patient=self.get_patient())

    def get_create_kwargs(self) -> dict[str, Any]:
        return {"patient": self.get_patient()}

    def get_serializer_context(self) -> dict[str, Any]:
        """The patient, so history dates can be checked against the date of birth."""
        context = super().get_serializer_context()
        if not getattr(self, "swagger_fake_view", False) and "patient_pk" in self.kwargs:
            context["patient"] = self.get_patient()
        return context


def child_schema(singular: str, plural: str) -> Any:
    """Schema decorator for a nested history viewset."""
    return extend_schema_view(**{
        name: extend_schema(tags=["Patient history"], summary=summary, parameters=[PATIENT_PK])
        for name, summary in {
            "list": f"List a patient's {plural}",
            "retrieve": f"Get one {singular}",
            "create": f"Add a {singular}",
            "update": f"Replace a {singular}",
            "partial_update": f"Update part of a {singular}",
            "destroy": f"Delete a {singular}",
        }.items()
    })


@child_schema("allergy", "allergies")
class AllergyViewSet(PatientChildViewSet):
    """Receptionists may read allergies (allergy alert); only doctors write; never the admin."""

    model = Allergy
    serializer_class = AllergySerializer
    read_roles = CARE_TEAM


@child_schema("past medical condition", "past medical conditions")
class ConditionViewSet(PatientChildViewSet):
    model = PastMedicalCondition
    serializer_class = PastMedicalConditionSerializer


@child_schema("surgery", "surgeries")
class SurgeryViewSet(PatientChildViewSet):
    model = SurgicalHistory
    serializer_class = SurgicalHistorySerializer


@child_schema("family history entry", "family history entries")
class FamilyHistoryViewSet(PatientChildViewSet):
    model = FamilyHistory
    serializer_class = FamilyHistorySerializer


@child_schema("medication", "medications")
class MedicationViewSet(PatientChildViewSet):
    model = Medication
    serializer_class = MedicationSerializer


@child_schema("immunization", "immunizations")
class ImmunizationViewSet(PatientChildViewSet):
    model = Immunization
    serializer_class = ImmunizationSerializer


@extend_schema_view(
    get=extend_schema(tags=["Patient history"], summary="Get social history", parameters=[PATIENT_PK]),
    put=extend_schema(tags=["Patient history"], summary="Save social history", parameters=[PATIENT_PK]),
    patch=extend_schema(tags=["Patient history"], summary="Update part of social history", parameters=[PATIENT_PK]),
)
class SocialHistoryView(AuditedViewSetMixin, generics.RetrieveUpdateAPIView[SocialHistory]):
    """GET returns defaults until saved; PUT/PATCH create or update (one row per patient)."""

    serializer_class = SocialHistorySerializer
    permission_classes = [role_access(read=CLINICAL_ROLES, write=(DOCTOR,))]

    def get_object(self) -> SocialHistory:
        patient = get_object_or_404(scope_patients(Patient.objects.active(), self.request),
                                    pk=self.kwargs["patient_pk"])
        return SocialHistory.objects.filter(patient=patient).first() or SocialHistory(patient=patient)

    def get_queryset(self) -> QuerySet[SocialHistory]:
        return SocialHistory.objects.all()
