"""Appointment endpoints (all staff). Cancel by setting status=CANCELLED; there is no delete."""
from typing import Any

from django.db import IntegrityError, transaction
from django.db.models import QuerySet
from rest_framework import serializers, viewsets
from rest_framework.serializers import BaseSerializer

from apps.audit.mixins import AuditedViewSetMixin
from apps.cases import services
from apps.core.permissions import IsStaff
from apps.core.schema import crud_schema

from .filters import AppointmentFilter
from .models import Appointment
from .serializers import AppointmentSerializer

SLOT_TAKEN = "That slot was just taken. Please pick another time."


@crud_schema("Appointments", "appointment", "appointments")
class AppointmentViewSet(AuditedViewSetMixin, viewsets.ModelViewSet[Appointment]):
    """Status changes have side effects: CHECKED_IN creates a draft visit, IN_CONSULTATION starts it,
    CANCELLED/NO_SHOW discard a draft that only has vitals."""

    serializer_class = AppointmentSerializer
    permission_classes = [IsStaff]
    filterset_class = AppointmentFilter
    search_fields = ["patient__patient_id", "patient__first_name", "patient__last_name", "patient__phone"]
    ordering_fields = ["date", "start_time", "token_number", "created_at"]
    ordering = ["date", "start_time"]
    http_method_names = ["get", "post", "put", "patch", "head", "options"]

    def get_queryset(self) -> QuerySet[Appointment]:
        return Appointment.objects.select_related("patient", "doctor", "visit")

    def get_create_kwargs(self) -> dict[str, Any]:
        return {"created_by": self.request.user}

    def perform_create(self, serializer: BaseSerializer[Any]) -> None:
        try:
            with transaction.atomic():
                super().perform_create(serializer)
                services.apply_appointment_status(serializer.instance, None)
        except IntegrityError as exc:  # two receptionists booking the same slot at the same moment
            raise serializers.ValidationError({"start_time": SLOT_TAKEN}) from exc
        self.reload(serializer)

    def perform_update(self, serializer: BaseSerializer[Any]) -> None:
        previous_status = serializer.instance.status
        try:
            with transaction.atomic():
                super().perform_update(serializer)
                services.apply_appointment_status(serializer.instance, previous_status)
        except IntegrityError as exc:
            raise serializers.ValidationError({"start_time": SLOT_TAKEN}) from exc
        self.reload(serializer)

    def reload(self, serializer: BaseSerializer[Any]) -> None:
        """Side effects may have created or deleted the draft visit; respond with fresh data (visit_id)."""
        serializer.instance = self.get_queryset().get(pk=serializer.instance.pk)
