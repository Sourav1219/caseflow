"""GET /api/search/?q=: the command palette's global search, grouped by kind (5 results each).

Patients (patient ID, name, phone) for every staff role; visits (diagnosis text) for doctors only,
since receptionists and the admin see no clinical notes; today's and upcoming appointments for every
staff role. Archived patients never appear.
"""
from functools import reduce
from operator import and_
from typing import Any

from django.db.models import Q, QuerySet
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.appointments.models import Appointment
from apps.appointments.services import OPEN_STATUSES
from apps.cases.care import is_doctor, scope_patients, scope_visits
from apps.cases.models import Diagnosis, Visit
from apps.core.permissions import CLINICAL_ROLES, STAFF_ROLES, role_access, user_role
from apps.patients.models import Patient
from apps.patients.serializers import PatientListSerializer

LIMIT = 5
MIN_LENGTH = 2


class SearchQuerySerializer(serializers.Serializer[Any]):
    q = serializers.CharField(min_length=MIN_LENGTH, max_length=100, trim_whitespace=True)


class VisitHitSerializer(serializers.ModelSerializer[Visit]):
    """A completed visit found by its diagnosis."""

    patient_name = serializers.CharField(source="patient.full_name")
    patient_code = serializers.CharField(source="patient.patient_id")
    doctor_name = serializers.SerializerMethodField()
    diagnoses = serializers.SerializerMethodField()

    class Meta:
        model = Visit
        fields = ["id", "patient", "patient_name", "patient_code", "doctor_name", "completed_at", "diagnoses"]

    def get_doctor_name(self, visit: Visit) -> str:
        return f"Dr. {visit.doctor.get_full_name() or visit.doctor.username}"

    def get_diagnoses(self, visit: Visit) -> list[str]:
        return [diagnosis.description for diagnosis in visit.diagnoses.all()]


class AppointmentHitSerializer(serializers.ModelSerializer[Appointment]):
    patient_name = serializers.CharField(source="patient.full_name")
    patient_code = serializers.CharField(source="patient.patient_id")
    doctor_name = serializers.SerializerMethodField()

    class Meta:
        model = Appointment
        fields = ["id", "patient", "patient_name", "patient_code", "doctor", "doctor_name", "date",
                  "start_time", "token_number", "status"]

    def get_doctor_name(self, appointment: Appointment) -> str:
        return f"Dr. {appointment.doctor.get_full_name() or appointment.doctor.username}"


class SearchResultSerializer(serializers.Serializer[Any]):
    patients = PatientListSerializer(many=True)
    visits = VisitHitSerializer(many=True)
    appointments = AppointmentHitSerializer(many=True)


def patient_terms(words: list[str], prefix: str = "") -> Q:
    """Every word must match the patient ID, a name or the phone number."""
    return reduce(and_, [
        Q(**{f"{prefix}patient_id__icontains": word}) | Q(**{f"{prefix}first_name__icontains": word})
        | Q(**{f"{prefix}last_name__icontains": word}) | Q(**{f"{prefix}phone__icontains": word})
        for word in words
    ])


def find_patients(words: list[str], request: Request) -> QuerySet[Patient]:
    return (
        scope_patients(Patient.objects.active(), request).filter(patient_terms(words))
        .prefetch_related("allergies").order_by("first_name", "last_name", "pk")[:LIMIT]
    )


def find_visits(query: str, request: Request) -> QuerySet[Visit]:
    matching = Diagnosis.objects.filter(description__icontains=query)
    return (
        scope_visits(Visit.objects.all(), request).filter(
            status=Visit.Status.COMPLETED, patient__archived_at__isnull=True,
            pk__in=matching.values("visit"),
        )
        .select_related("patient", "doctor")
        .prefetch_related("diagnoses")
        .order_by("-completed_at", "-pk")[:LIMIT]
    )


def find_appointments(words: list[str], request: Request) -> QuerySet[Appointment]:
    bookings = Appointment.objects.all()
    if is_doctor(request):
        bookings = bookings.filter(doctor=request.user)
    return (
        bookings.filter(
            patient_terms(words, "patient__"), date__gte=timezone.localdate(), status__in=OPEN_STATUSES,
            patient__archived_at__isnull=True,
        )
        .select_related("patient", "doctor")
        .order_by("date", "start_time", "pk")[:LIMIT]
    )


class SearchView(APIView):
    """Staff only. At least 2 characters; 5 results per group."""

    permission_classes = [role_access(read=STAFF_ROLES, write=())]

    @extend_schema(
        tags=["Search"], summary="Search patients, visits and appointments",
        parameters=[OpenApiParameter("q", str, required=True, description="At least 2 characters")],
        responses={200: SearchResultSerializer},
    )
    def get(self, request: Request) -> Response:
        """`visits` is always empty for receptionists and the admin (no clinical notes for them). A doctor
        finds only their own patients, their visits and their own bookings (`cases/care.py`)."""
        params = SearchQuerySerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        query: str = params.validated_data["q"]
        words = query.split()
        context = {"request": request}
        visits = find_visits(query, request) if user_role(request) in CLINICAL_ROLES else []
        return Response({
            "patients": PatientListSerializer(find_patients(words, request), many=True, context=context).data,
            "visits": VisitHitSerializer(visits, many=True).data,
            "appointments": AppointmentHitSerializer(find_appointments(words, request), many=True).data,
        })
