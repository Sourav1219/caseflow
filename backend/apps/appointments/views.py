"""Appointment endpoints (all staff), the queue, free slots, status transitions and walk-ins.
Cancel with the transition to CANCELLED; there is no delete."""
from typing import Any

from django.db import IntegrityError, transaction
from django.db.models import QuerySet
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import BasePermission
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.serializers import BaseSerializer
from rest_framework.views import APIView

from apps.audit.mixins import AuditedViewSetMixin, log_action
from apps.audit.models import AuditLog
from apps.cases import services as visit_services
from apps.cases.care import is_doctor
from apps.core.permissions import ADMIN, DOCTOR, RECEPTIONIST, IsStaff, is_admin, role_access, user_role
from apps.core.schema import crud_schema

from . import services
from .filters import AppointmentFilter
from .models import Appointment
from .serializers import (
    AppointmentSerializer,
    QueueQuerySerializer,
    QueueSerializer,
    SlotQuerySerializer,
    SlotSerializer,
    TransitionSerializer,
    WalkInSerializer,
)


@crud_schema("Appointments", "appointment", "appointments")
class AppointmentViewSet(AuditedViewSetMixin, viewsets.ModelViewSet[Appointment]):
    """Status changes follow services.TRANSITIONS (also when sent with PATCH) and have side effects:
    CHECKED_IN stamps the arrival time and creates a draft visit, IN_CONSULTATION starts it,
    CANCELLED/NO_SHOW discard a draft that only has vitals."""

    serializer_class = AppointmentSerializer
    permission_classes = [IsStaff]
    filterset_class = AppointmentFilter
    search_fields = ["patient__patient_id", "patient__first_name", "patient__last_name", "patient__phone"]
    ordering_fields = ["date", "start_time", "token_number", "created_at"]
    ordering = ["date", "start_time"]
    http_method_names = ["get", "post", "put", "patch", "head", "options"]

    def get_queryset(self) -> QuerySet[Appointment]:
        queryset = Appointment.objects.select_related("patient", "doctor", "visit")
        if not is_admin(self.request):  # archived patients are hidden from doctors and the front desk
            queryset = queryset.filter(patient__archived_at__isnull=True)
        if is_doctor(self.request):  # a doctor's diary is their own; the front desk sees every doctor's
            queryset = queryset.filter(doctor=self.request.user)
        return queryset

    def get_permissions(self) -> list[BasePermission]:
        if self.action == "walk_in":
            return [role_access(read=(), write=(RECEPTIONIST,))()]
        return super().get_permissions()

    def get_create_kwargs(self) -> dict[str, Any]:
        return {"created_by": self.request.user}

    def perform_create(self, serializer: BaseSerializer[Any]) -> None:
        # The serializer checks the slot, and that a doctor books only their own patients in their own diary.
        try:
            with transaction.atomic():
                super().perform_create(serializer)
                visit_services.apply_appointment_status(serializer.instance, None)
        except IntegrityError as exc:  # two receptionists booking the same slot at the same moment
            raise serializers.ValidationError({"start_time": services.SLOT_TAKEN}) from exc
        self.reload(serializer)

    def perform_update(self, serializer: BaseSerializer[Any]) -> None:
        previous_status = serializer.instance.status
        new_status = serializer.validated_data.get("status", previous_status)
        services.check_transition(serializer.instance, new_status, self.request.user)
        try:
            with transaction.atomic():
                super().perform_update(serializer)
                visit_services.apply_appointment_status(serializer.instance, previous_status)
        except IntegrityError as exc:
            raise serializers.ValidationError({"start_time": services.SLOT_TAKEN}) from exc
        self.reload(serializer)

    def reload(self, serializer: BaseSerializer[Any]) -> None:
        """Side effects may have created or deleted the draft visit; respond with fresh data (visit_id)."""
        serializer.instance = self.get_queryset().get(pk=serializer.instance.pk)

    @extend_schema(tags=["Appointments"], summary="A doctor's free slots on a day",
                   parameters=[SlotQuerySerializer], responses={200: SlotSerializer(many=True)})
    @action(detail=False, methods=["get"], pagination_class=None, filter_backends=[])
    def slots(self, request: Request) -> Response:
        """From the doctor's weekly schedule in the clinic's slot length, minus bookings that aren't
        cancelled and minus times already past. Empty on days off."""
        query = SlotQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        found = services.free_slots(query.validated_data["doctor"], query.validated_data["date"])
        return Response(SlotSerializer(found, many=True).data)

    @extend_schema(tags=["Appointments"], summary="Move an appointment to its next status",
                   request=TransitionSerializer, responses={200: AppointmentSerializer, 400: None, 403: None})
    @action(detail=True, methods=["post"])
    def transition(self, request: Request, pk: str | None = None) -> Response:
        """Allowed: REQUESTED to CONFIRMED or CANCELLED; CONFIRMED to CHECKED_IN, CANCELLED or NO_SHOW;
        CHECKED_IN to IN_CONSULTATION, CANCELLED or NO_SHOW; IN_CONSULTATION to COMPLETED. Only the
        appointment's doctor moves it to IN_CONSULTATION (which starts or returns its visit, see
        visit_id) or COMPLETED. Anything else is a 400."""
        appointment = self.get_object()
        body = TransitionSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        previous = appointment.status
        services.transition(appointment, body.validated_data["to"], request.user)
        if appointment.status != previous:
            log_action(request, AuditLog.Action.UPDATE, instance=appointment, patient=appointment.patient,
                       details={"fields": ["status"], "from": previous, "to": appointment.status})
        return Response(self.get_serializer(self.get_queryset().get(pk=appointment.pk)).data)

    @extend_schema(tags=["Appointments"], summary="Check in a walk-in patient now",
                   request=WalkInSerializer, responses={201: AppointmentSerializer})
    @action(detail=False, methods=["post"], url_path="walk-in")
    def walk_in(self, request: Request) -> Response:
        """Receptionists. Checked in at once with the next token for that doctor (and a draft visit)."""
        body = WalkInSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        data = body.validated_data
        appointment = services.walk_in(data["patient"], data["doctor"], data["reason"], request.user)
        log_action(request, AuditLog.Action.CREATE, instance=appointment, patient=appointment.patient)
        return Response(self.get_serializer(self.get_queryset().get(pk=appointment.pk)).data,
                        status=status.HTTP_201_CREATED)


class QueueTodayView(APIView):
    """Today's queue for the reception board and the doctor's list."""

    permission_classes = [IsStaff]

    @extend_schema(tags=["Appointments"], summary="Today's queue, grouped by status",
                   parameters=[QueueQuerySerializer], responses={200: QueueSerializer})
    def get(self, request: Request) -> Response:
        """?doctor= narrows it to one doctor (reception); a doctor always gets their own queue. The admin gets
        only the counts (the lists come back empty), since the entries carry booking reasons, visits and
        whether vitals were taken."""
        query = QueueQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        doctor = query.validated_data.get("doctor")
        role = user_role(request)
        if role == DOCTOR:  # never another doctor's queue, whatever ?doctor= says
            doctor = request.user.pk
        queue = services.todays_queue(doctor)
        if role == ADMIN:
            queue.update({group: [] for group in services.QUEUE_GROUPS})
        return Response(QueueSerializer(queue).data)
