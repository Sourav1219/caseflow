"""Appointment serializer with slot-conflict validation."""
import datetime
from typing import Any

from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone
from rest_framework import exceptions, serializers

from apps.cases.care import is_doctor, scope_patients
from apps.cases.models import Visit
from apps.clinic.models import ClinicSettings
from apps.core.permissions import is_admin
from apps.core.validators import BOOKING_MAX_DAYS
from apps.patients.models import Patient

from . import services
from .models import Appointment
from .services import CREATE_STATUSES

REASON_MAX_LENGTH = 500  # characters, as the booking forms allow

# Left out of the admin's view of a booking: why the patient is coming, and the visit it led to.
ADMIN_HIDDEN = ("reason", "visit_id")


def active_doctors() -> Any:
    return get_user_model().objects.filter(role="DOCTOR", is_active=True)


class AppointmentSerializer(serializers.ModelSerializer[Appointment]):
    """end_time defaults to start_time + the clinic's slot length. token_number is assigned by the server.

    visit_id lets the receptionist reach /api/visits/{visit_id}/vitals/ after check-in.
    """

    patient = serializers.PrimaryKeyRelatedField(queryset=Patient.objects.active())  # archived: can't book
    reason = serializers.CharField(required=False, allow_blank=True, max_length=REASON_MAX_LENGTH)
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

    def to_representation(self, instance: Appointment) -> dict[str, Any]:
        """The clinic admin runs the diary but sees no medical data: the reason for the visit and the
        visit itself are left out (as in the queue)."""
        data = super().to_representation(instance)
        if is_admin(self.context.get("request")):
            for name in ADMIN_HIDDEN:
                data.pop(name, None)
        return data

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        def current(name: str) -> Any:
            return attrs.get(name, getattr(self.instance, name, None))

        def changed(name: str) -> bool:
            return self.instance is None or (name in attrs and attrs[name] != getattr(self.instance, name))

        request = self.context.get("request")
        creating = self.instance is None
        if creating and attrs.get("status", Appointment.Status.REQUESTED) not in CREATE_STATUSES:
            raise serializers.ValidationError(
                {"status": "A new appointment starts as requested, confirmed or checked in."}
            )
        doctor = current("doctor")
        if doctor is not None and (doctor.role != "DOCTOR" or not doctor.is_active):
            raise serializers.ValidationError({"doctor": "Choose an active doctor."})
        patient = current("patient")
        if self.instance is not None and "patient" in attrs and patient != self.instance.patient:
            raise serializers.ValidationError({"patient": "Can't change the patient of an appointment."})
        if request is not None and is_doctor(request):
            # A doctor's diary is their own, and booking must not be a way into another doctor's patient.
            if doctor is not None and doctor != request.user:
                raise exceptions.PermissionDenied("Doctors can only book appointments with themselves.")
            if creating and patient is not None and not scope_patients(
                    Patient.objects.filter(pk=patient.pk), request).exists():
                raise serializers.ValidationError(
                    {"patient": "Not one of your patients. The front desk can book them for you."}
                )
        if not creating and changed("doctor"):
            self.check_doctor_change()

        # Walk-ins come only from the receptionist's walk-in action: they skip the slot rules, so a
        # caller can't turn an ordinary booking into one, or back (audit P-10).
        if changed("source") and Appointment.Source.WALK_IN in (attrs.get("source"),
                                                                 getattr(self.instance, "source", None)):
            raise serializers.ValidationError(
                {"source": "Walk-ins are added from the queue with the Walk-in button."})
        walk_in = current("source") == Appointment.Source.WALK_IN

        start = current("start_time")
        if not walk_in and start is not None and (creating or changed("start_time")):
            # A booking is exactly one slot: the server sets the end from the clinic's slot length, so a
            # booking can't be longer than the slot it was given (audit VAL-02). Moving 10:00-10:15 to
            # 11:00 gives 11:00-11:15.
            attrs["end_time"] = services.add_minutes(start, ClinicSettings.load().slot_minutes) or datetime.time(23, 59)
        elif not walk_in and "end_time" in attrs and changed("end_time"):
            raise serializers.ValidationError(
                {"end_time": "An appointment lasts one slot. Move its start time instead."})
        elif start is not None and not current("end_time"):
            attrs["end_time"] = services.add_minutes(start, ClinicSettings.load().slot_minutes) or datetime.time(23, 59)
        end = current("end_time")
        if start is not None and end is not None and end <= start:
            raise serializers.ValidationError({"end_time": "End time must be after start time."})

        status, source, date = current("status") or Appointment.Status.REQUESTED, current("source"), current("date")
        if creating and status == Appointment.Status.CHECKED_IN and date != timezone.localdate():
            raise serializers.ValidationError({"status": "Patients can only be checked in on the day of the appointment."})
        if status != Appointment.Status.CANCELLED and source != Appointment.Source.WALK_IN and doctor and date:
            clash = Appointment.objects.filter(doctor=doctor, date=date, start_time=start).exclude(
                status=Appointment.Status.CANCELLED
            ).exclude(source=Appointment.Source.WALK_IN)
            if self.instance is not None:
                clash = clash.exclude(pk=self.instance.pk)
            name = doctor.get_full_name() or doctor.username
            if clash.exists():
                raise serializers.ValidationError(
                    {"start_time": f"Dr. {name} already has a booking at {start:%H:%M} on {date:%d %b}."}
                )
            # New bookings, and bookings moved before the patient arrives, need a real free slot. A patient
            # already in the queue who goes to another doctor keeps their place, not a slot.
            booked = creating or self.instance.status in (Appointment.Status.REQUESTED, Appointment.Status.CONFIRMED)
            if booked and any(changed(field) for field in ("date", "start_time", "doctor")):
                self.check_slot(doctor, date, start, name)
        return attrs

    def check_slot(self, doctor: Any, date: datetime.date, start: datetime.time, name: str) -> None:
        """A booking (not a walk-in) must be one of the doctor's free slots: not in the past, within
        their hours, on an opening day. The booking being moved doesn't block its own slot."""
        if date < timezone.localdate():
            raise serializers.ValidationError({"date": "That day has passed."})
        if date > timezone.localdate() + datetime.timedelta(days=BOOKING_MAX_DAYS):
            raise serializers.ValidationError({"date": "Choose a day within the next year."})
        exclude = self.instance.pk if self.instance is not None else None
        if not services.is_free(doctor, date, start, exclude=exclude):
            if date == timezone.localdate() and start <= timezone.localtime().time():
                raise serializers.ValidationError({"start_time": "That time has passed."})
            raise serializers.ValidationError(
                {"start_time": f"Dr. {name} has no slot at {start:%H:%M} on {date:%d %b}. Pick one of the free times."}
            )

    def check_doctor_change(self) -> None:
        """Once the patient is in the queue their draft visit belongs to the doctor: moving them to
        another doctor is allowed only while nothing beyond vitals was recorded (the draft moves too)."""
        assert self.instance is not None
        if self.instance.status == Appointment.Status.IN_CONSULTATION:
            raise serializers.ValidationError({"doctor": "The doctor is already seeing this patient."})
        visit = getattr(self.instance, "visit", None)
        if visit is not None and (visit.status != visit.Status.DRAFT or visit.has_clinical_data()):
            raise serializers.ValidationError(
                {"doctor": "The doctor has started this patient's case, so it can't move to another doctor."}
            )

    @transaction.atomic
    def update(self, instance: Appointment, validated_data: dict[str, Any]) -> Appointment:
        """Moving to another day or doctor gives up the old token (a new one is assigned if needed). An
        untouched draft visit follows the patient to the new doctor."""
        moved = any(
            name in validated_data and validated_data[name] != getattr(instance, name) for name in ("date", "doctor")
        )
        if moved:
            instance.token_number = None
        new_doctor = validated_data.get("doctor")
        if new_doctor is not None and new_doctor != instance.doctor:
            Visit.objects.filter(appointment=instance, status=Visit.Status.DRAFT).update(doctor=new_doctor)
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
    patient = serializers.PrimaryKeyRelatedField(queryset=Patient.objects.active())
    doctor = serializers.PrimaryKeyRelatedField(queryset=active_doctors())
    reason = serializers.CharField(required=False, allow_blank=True, default="", max_length=REASON_MAX_LENGTH)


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
    booked = serializers.IntegerField()
    waiting = serializers.IntegerField()
    in_consultation = serializers.IntegerField()
    done = serializers.IntegerField()
    requested = serializers.IntegerField()
    no_show = serializers.IntegerField()
    cancelled = serializers.IntegerField()


class QueueSerializer(serializers.Serializer[Any]):
    """Today's appointments for the queue board. booked = confirmed, not arrived yet. The clinic admin
    gets the counts only: the four lists come back empty (no patient names, reasons or visits)."""

    date = serializers.DateField()
    now = serializers.DateTimeField()
    booked = QueueEntrySerializer(many=True)
    waiting = QueueEntrySerializer(many=True)
    in_consultation = QueueEntrySerializer(many=True)
    done = QueueEntrySerializer(many=True)
    counts = QueueCountsSerializer()
