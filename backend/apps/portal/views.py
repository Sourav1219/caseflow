"""/api/portal/: the patient's own record. Every query starts from the signed-in user's Patient row,
so another patient's visit, prescription, document or appointment is simply not found (404)."""
import io
import os
from typing import Any

from django.db.models import QuerySet
from django.http import FileResponse, HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from PIL import Image, ImageOps, UnidentifiedImageError
from rest_framework import exceptions, generics, mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.serializers import BaseSerializer
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.appointments import services as booking
from apps.appointments.models import Appointment
from apps.appointments.serializers import SlotQuerySerializer, SlotSerializer
from apps.audit.mixins import log_action
from apps.audit.models import AuditLog
from apps.cases.models import Visit
from apps.core.permissions import IsPatient
from apps.documents.models import PatientDocument
from apps.documents.views import THUMBNAIL_SIZE
from apps.patients.models import Patient
from apps.prescriptions.models import Prescription

from .serializers import (
    PortalAppointmentSerializer,
    PortalDoctorSerializer,
    PortalDocumentSerializer,
    PortalPrescriptionSerializer,
    PortalProfileSerializer,
    PortalVisitSerializer,
)


class PortalMixin:
    """Patients only; `patient` is the signed-in user's own record."""

    permission_classes = [IsPatient]
    request: Request

    @property
    def patient(self) -> Patient:
        if not hasattr(self, "_patient"):
            self._patient = Patient.objects.filter(user=self.request.user).first()
            if self._patient is None:
                raise exceptions.NotFound("No patient record is linked to this login.")
        return self._patient


@extend_schema(tags=["Portal"])
class ProfileView(PortalMixin, generics.RetrieveUpdateAPIView[Patient]):
    """GET the patient's details; PATCH phone, email, address, city or the emergency contact."""

    serializer_class = PortalProfileSerializer
    http_method_names = ["get", "patch", "head", "options"]

    def get_object(self) -> Patient:
        return self.patient

    def perform_update(self, serializer: BaseSerializer[Any]) -> None:
        serializer.save()
        log_action(self.request, AuditLog.Action.UPDATE, instance=self.patient, patient=self.patient,
                   details={"fields": sorted(serializer.validated_data), "by": "patient"})


@extend_schema(tags=["Portal"])
class VisitViewSet(PortalMixin, viewsets.ReadOnlyModelViewSet[Visit]):
    """Completed visits only, newest first. Drafts and other patients' visits are 404."""

    serializer_class = PortalVisitSerializer
    pagination_class = None
    filter_backends: list[type] = []

    def get_queryset(self) -> QuerySet[Visit]:
        if getattr(self, "swagger_fake_view", False):
            return Visit.objects.none()
        return (
            Visit.objects.filter(patient=self.patient, status=Visit.Status.COMPLETED)
            .select_related("doctor", "vitals", "examination", "prescription")
            .prefetch_related("chief_complaints", "complaint_progress", "diagnoses", "prescription__items")
            .order_by("-completed_at", "-pk")
        )

    def retrieve(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        visit = self.get_object()
        log_action(request, AuditLog.Action.VIEW, instance=visit, patient=self.patient, details={"by": "patient"})
        return Response(self.get_serializer(visit).data)


@extend_schema(tags=["Portal"])
class PrescriptionViewSet(PortalMixin, mixins.ListModelMixin, viewsets.GenericViewSet[Prescription]):
    """Prescriptions of completed visits that have medicines. Download through pdf_url."""

    serializer_class = PortalPrescriptionSerializer
    pagination_class = None
    filter_backends: list[type] = []

    def get_queryset(self) -> QuerySet[Prescription]:
        if getattr(self, "swagger_fake_view", False):
            return Prescription.objects.none()
        return (
            Prescription.objects.filter(visit__patient=self.patient, visit__status=Visit.Status.COMPLETED,
                                        items__isnull=False)
            .distinct()
            .select_related("visit__doctor")
            .prefetch_related("items", "visit__diagnoses")
            .order_by("-visit__completed_at", "-pk")
        )


@extend_schema(tags=["Portal"])
class DocumentViewSet(PortalMixin, mixins.ListModelMixin, mixins.CreateModelMixin, mixins.DestroyModelMixin,
                      viewsets.GenericViewSet[PatientDocument]):
    """Own uploads and the clinic's documents. Patients may delete only what they uploaded."""

    serializer_class = PortalDocumentSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    pagination_class = None
    filter_backends: list[type] = []

    def get_queryset(self) -> QuerySet[PatientDocument]:
        if getattr(self, "swagger_fake_view", False):
            return PatientDocument.objects.none()
        return PatientDocument.objects.filter(patient=self.patient).order_by("-created_at")

    def perform_create(self, serializer: BaseSerializer[Any]) -> None:
        doc = serializer.save(patient=self.patient, uploaded_by=self.request.user, uploaded_by_patient=True)
        log_action(self.request, AuditLog.Action.CREATE, instance=doc, patient=self.patient, details={"by": "patient"})

    def perform_destroy(self, instance: PatientDocument) -> None:
        if not instance.uploaded_by_patient:
            raise exceptions.PermissionDenied("Documents from the clinic can't be deleted here.")
        file = instance.file
        log_action(self.request, AuditLog.Action.DELETE, instance=instance, patient=self.patient,
                   details={"by": "patient"})
        instance.delete()
        file.delete(save=False)

    @extend_schema(summary="Download one of my documents", responses={200: OpenApiTypes.BINARY})
    @action(detail=True, methods=["get"])
    def download(self, request: Request, pk: str | None = None) -> FileResponse:
        doc = self.get_object()
        log_action(request, AuditLog.Action.VIEW, instance=doc, patient=self.patient,
                   details={"event": "download", "by": "patient"})
        return FileResponse(doc.file.open("rb"), filename=os.path.basename(doc.file.name))

    @extend_schema(summary="Small preview of an image document",
                   responses={(200, "image/jpeg"): OpenApiTypes.BINARY, 404: None})
    @action(detail=True, methods=["get"])
    def thumbnail(self, request: Request, pk: str | None = None) -> HttpResponse:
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


@extend_schema(tags=["Portal"])
class AppointmentViewSet(PortalMixin, mixins.ListModelMixin, mixins.CreateModelMixin,
                         viewsets.GenericViewSet[Appointment]):
    """Own appointments (newest day first). POST requests one; cancel it before checking in."""

    serializer_class = PortalAppointmentSerializer
    pagination_class = None
    filter_backends: list[type] = []

    def get_queryset(self) -> QuerySet[Appointment]:
        if getattr(self, "swagger_fake_view", False):
            return Appointment.objects.none()
        return Appointment.objects.filter(patient=self.patient).select_related("doctor").order_by(
            "-date", "-start_time"
        )

    def get_serializer_context(self) -> dict[str, Any]:
        context = super().get_serializer_context()
        if not getattr(self, "swagger_fake_view", False):
            context["patient"] = self.patient
        return context

    def create(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        appointment = booking.create_safely(
            patient=self.patient, created_by=request.user, status=Appointment.Status.REQUESTED,
            source=Appointment.Source.PORTAL, **serializer.validated_data,
        )
        log_action(request, AuditLog.Action.CREATE, instance=appointment, patient=self.patient,
                   details={"by": "patient"})
        return Response(self.get_serializer(appointment).data, status=status.HTTP_201_CREATED)

    @extend_schema(summary="Cancel one of my appointments", request=None,
                   responses={200: PortalAppointmentSerializer, 400: None})
    @action(detail=True, methods=["post"])
    def cancel(self, request: Request, pk: str | None = None) -> Response:
        """Only requested or confirmed ones; once checked in, ask at the desk."""
        appointment = self.get_object()
        if appointment.status not in (Appointment.Status.REQUESTED, Appointment.Status.CONFIRMED):
            raise exceptions.ValidationError({"detail": "This appointment can no longer be cancelled here."})
        booking.transition(appointment, Appointment.Status.CANCELLED, request.user)
        log_action(request, AuditLog.Action.UPDATE, instance=appointment, patient=self.patient,
                   details={"fields": ["status"], "to": "CANCELLED", "by": "patient"})
        return Response(self.get_serializer(appointment).data)


@extend_schema(tags=["Portal"])
class DoctorListView(PortalMixin, generics.ListAPIView[User]):
    """Doctors a patient can book, with the weekdays they work."""

    serializer_class = PortalDoctorSerializer
    pagination_class = None
    filter_backends: list[type] = []

    def get_queryset(self) -> QuerySet[User]:
        return (
            User.objects.filter(role=User.Role.DOCTOR, is_active=True)
            .select_related("doctor_profile").prefetch_related("schedules").order_by("first_name")
        )


@extend_schema(tags=["Portal"])
class SlotsView(PortalMixin, APIView):
    """Free slots of a doctor on a day (same rules as for the clinic)."""

    @extend_schema(parameters=[SlotQuerySerializer], responses={200: SlotSerializer(many=True)})
    def get(self, request: Request) -> Response:
        query = SlotQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        found = booking.free_slots(query.validated_data["doctor"], query.validated_data["date"])
        return Response(SlotSerializer(found, many=True).data)


