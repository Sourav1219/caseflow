"""Patient and patient-history endpoints."""
from typing import Any

from django.db.models import Model, QuerySet
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from rest_framework import generics, viewsets
from rest_framework.permissions import BasePermission
from rest_framework.serializers import BaseSerializer

from apps.audit.mixins import AuditedViewSetMixin
from apps.core.permissions import ADMIN, CLINICAL_ROLES, DOCTOR, RECEPTIONIST, STAFF_ROLES, role_access
from apps.core.schema import crud_schema

from .filters import PatientFilter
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
from .serializers import (
    AllergySerializer,
    FamilyHistorySerializer,
    ImmunizationSerializer,
    MedicationSerializer,
    PastMedicalConditionSerializer,
    PatientListSerializer,
    PatientSerializer,
    SocialHistorySerializer,
    SurgicalHistorySerializer,
)

PATIENT_PK = OpenApiParameter("patient_pk", int, OpenApiParameter.PATH, description="Patient database id")


@crud_schema("Patients", "patient", "patients")
class PatientViewSet(AuditedViewSetMixin, viewsets.ModelViewSet[Patient]):
    """Staff read; receptionists and doctors create/update. No delete (records are kept)."""

    queryset = Patient.objects.select_related("created_by").prefetch_related("allergies")
    permission_classes = [role_access(read=STAFF_ROLES, write=(DOCTOR, RECEPTIONIST))]
    filterset_class = PatientFilter
    search_fields = ["patient_id", "first_name", "last_name", "phone"]
    ordering_fields = ["created_at", "first_name", "last_name", "patient_id"]
    ordering = ["-created_at"]
    http_method_names = ["get", "post", "put", "patch", "head", "options"]
    audit_view = True

    def get_serializer_class(self) -> type[BaseSerializer[Patient]]:
        return PatientListSerializer if self.action == "list" else PatientSerializer

    def get_create_kwargs(self) -> dict[str, Any]:
        return {"created_by": self.request.user}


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
            self._patient = get_object_or_404(Patient, pk=self.kwargs["patient_pk"])
        return self._patient

    def get_queryset(self) -> QuerySet[Any]:
        if getattr(self, "swagger_fake_view", False):
            return self.model.objects.none()
        return self.model.objects.filter(patient=self.get_patient())

    def get_create_kwargs(self) -> dict[str, Any]:
        return {"patient": self.get_patient()}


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
    """Receptionists may read allergies (allergy alert); only doctors write."""

    model = Allergy
    serializer_class = AllergySerializer
    read_roles = (DOCTOR, ADMIN, RECEPTIONIST)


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
        patient = get_object_or_404(Patient, pk=self.kwargs["patient_pk"])
        return SocialHistory.objects.filter(patient=patient).first() or SocialHistory(patient=patient)

    def get_queryset(self) -> QuerySet[SocialHistory]:
        return SocialHistory.objects.all()
