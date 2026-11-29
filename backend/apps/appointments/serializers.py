"""Appointment serializer with slot-conflict validation."""
import datetime
from typing import Any

from django.contrib.auth import get_user_model
from rest_framework import serializers

from apps.clinic.models import ClinicSettings
from apps.patients.models import Patient

from .models import Appointment
from .services import CREATE_STATUSES


def active_doctors() -> Any:
    return get_user_model().objects.filter(role="DOCTOR", is_active=True)


class AppointmentSerializer(serializers.ModelSerializer[Appointment]):
    """end_time defaults to start_time + the clinic's slot length. token_number is assigned by the server.

    visit_id lets the receptionist reach /api/visits/{visit_id}/vitals/ after check-in.
    """

    patient_name = serializers.CharField(source="patient.full_name", read_only=True)
    patient_code = serializers.CharField(source="patient.patient_id", read_only=True)
    doctor_name = serializers.SerializerMethodField()
    visit_id = serializers.IntegerField(source="visit.id", read_only=True, allow_null=True, default=None)

    class Meta:
        model = Appointment
        fields = ["id", "patient", "patient_name", "patient_code", "doctor", "doctor_name", "date", "start_time",
                  "end_time", "token_number", "status", "source", "reason", "visit_id", "checked_in_at", "created_by",
                  "created_at", "updated_at"]
        read_only_fields = ["token_number", "checked_in_at", "created_by", "created_at", "updated_at"]
        extra_kwargs = {"end_time": {"required": False}}
        validators: list[Any] = []  # slot uniqueness is checked in validate() with a readable message

    def get_doctor_name(self, appt: Appointment) -> str:
        return appt.doctor.get_full_name() or appt.doctor.username

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        def current(name: str) -> Any:
            return attrs.get(name, getattr(self.instance, name, None))

        if self.instance is None and attrs.get("status", Appointment.Status.REQUESTED) not in CREATE_STATUSES:
            raise serializers.ValidationError(
                {"status": "A new appointment starts as requested, confirmed or checked in."}
            )
        doctor = current("doctor")
        if doctor is not None and (doctor.role != "DOCTOR" or not doctor.is_active):
            raise serializers.ValidationError({"doctor": "Choose an active doctor."})
        patient = current("patient")
        if self.instance is not None and "patient" in attrs and patient != self.instance.patient:
            raise serializers.ValidationError({"patient": "Can't change the patient of an appointment."})

        start = current("start_time")
        if not current("end_time") and start is not None:
            minutes = ClinicSettings.load().slot_minutes
            end = (datetime.datetime.combine(datetime.date.today(), start) + datetime.timedelta(minutes=minutes)).time()
            attrs["end_time"] = end
        end = current("end_time")
        if start is not None and end is not None and end <= start:
            raise serializers.ValidationError({"end_time": "End time must be after start time."})

        status, source, date = current("status") or Appointment.Status.REQUESTED, current("source"), current("date")
        if status != Appointment.Status.CANCELLED and source != Appointment.Source.WALK_IN and doctor and date:
            clash = Appointment.objects.filter(doctor=doctor, date=date, start_time=start).exclude(
                status=Appointment.Status.CANCELLED
            ).exclude(source=Appointment.Source.WALK_IN)
            if self.instance is not None:
                clash = clash.exclude(pk=self.instance.pk)
            if clash.exists():
                name = doctor.get_full_name() or doctor.username
                raise serializers.ValidationError(
                    {"start_time": f"Dr. {name} already has a booking at {start:%H:%M} on {date:%d %b}."}
                )
        return attrs

    def update(self, instance: Appointment, validated_data: dict[str, Any]) -> Appointment:
        """Moving to another day or doctor gives up the old token (a new one is assigned if needed)."""
        moved = any(
            name in validated_data and validated_data[name] != getattr(instance, name) for name in ("date", "doctor")
        )
        if moved:
            instance.token_number = None
        return super().update(instance, validated_data)


class SlotQuerySerializer(serializers.Serializer[Any]):
    doctor = serializers.PrimaryKeyRelatedField(queryset=active_doctors())
    date = serializers.DateField()


class SlotSerializer(serializers.Serializer[Any]):
    start_time = serializers.TimeField()
    end_time = serializers.TimeField()


class TransitionSerializer(serializers.Serializer[Any]):
    to = serializers.ChoiceField(choices=Appointment.Status.choices)


class WalkInSerializer(serializers.Serializer[Any]):
    patient = serializers.PrimaryKeyRelatedField(queryset=Patient.objects.all())
    doctor = serializers.PrimaryKeyRelatedField(queryset=active_doctors())
    reason = serializers.CharField(required=False, allow_blank=True, default="")


class QueueQuerySerializer(serializers.Serializer[Any]):
    doctor = serializers.IntegerField(required=False, min_value=1)


class QueueEntrySerializer(serializers.Serializer[Any]):
    id = serializers.IntegerField()
    token_number = serializers.IntegerField(allow_null=True)
    status = serializers.ChoiceField(choices=Appointment.Status.choices)
    source = serializers.ChoiceField(choices=Appointment.Source.choices)
    patient = serializers.IntegerField()
    patient_name = serializers.CharField()
    patient_code = serializers.CharField()
    doctor = serializers.IntegerField()
    doctor_name = serializers.CharField()
    start_time = serializers.TimeField()
    reason = serializers.CharField()
    visit_id = serializers.IntegerField(allow_null=True)
    vitals_done = serializers.BooleanField()
    checked_in_at = serializers.DateTimeField(allow_null=True)
    waiting_since = serializers.DateTimeField(allow_null=True)
    consultation_started_at = serializers.DateTimeField(allow_null=True)
    completed_at = serializers.DateTimeField(allow_null=True)
    wait_minutes = serializers.IntegerField(allow_null=True)


class QueueCountsSerializer(serializers.Serializer[Any]):
    requested = serializers.IntegerField()
    no_show = serializers.IntegerField()
    cancelled = serializers.IntegerField()


class QueueSerializer(serializers.Serializer[Any]):
    """Today's appointments for the queue board. booked = confirmed, not arrived yet."""

    date = serializers.DateField()
    now = serializers.DateTimeField()
    booked = QueueEntrySerializer(many=True)
    waiting = QueueEntrySerializer(many=True)
    in_consultation = QueueEntrySerializer(many=True)
    done = QueueEntrySerializer(many=True)
    counts = QueueCountsSerializer()
