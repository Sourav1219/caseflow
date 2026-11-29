"""Appointments, queue tokens and doctors' weekly schedules."""
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import models, transaction
from django.db.models import F, Max, Q

from apps.core.models import TimeStampedModel
from apps.patients.models import Patient


class Weekday(models.IntegerChoices):
    """Python weekday numbers (date.weekday())."""

    MONDAY = 0, "Monday"
    TUESDAY = 1, "Tuesday"
    WEDNESDAY = 2, "Wednesday"
    THURSDAY = 3, "Thursday"
    FRIDAY = 4, "Friday"
    SATURDAY = 5, "Saturday"
    SUNDAY = 6, "Sunday"


class Appointment(TimeStampedModel):
    """A booked or walk-in slot with a doctor. Tokens are queue numbers per doctor per day."""

    class Status(models.TextChoices):
        REQUESTED = "REQUESTED", "Requested"
        CONFIRMED = "CONFIRMED", "Confirmed"
        CHECKED_IN = "CHECKED_IN", "Checked in"
        IN_CONSULTATION = "IN_CONSULTATION", "In consultation"
        COMPLETED = "COMPLETED", "Completed"
        CANCELLED = "CANCELLED", "Cancelled"
        NO_SHOW = "NO_SHOW", "No show"

    class Source(models.TextChoices):
        WALK_IN = "WALK_IN", "Walk-in"
        PHONE = "PHONE", "Phone"
        PORTAL = "PORTAL", "Patient portal"

    # A token is handed out the moment an appointment reaches one of these statuses.
    TOKEN_STATUSES = (Status.CONFIRMED, Status.CHECKED_IN)

    patient = models.ForeignKey(Patient, on_delete=models.PROTECT, related_name="appointments")
    doctor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="doctor_appointments",
        limit_choices_to={"role": "DOCTOR"},
    )
    date = models.DateField()
    start_time = models.TimeField()
    end_time = models.TimeField()
    token_number = models.PositiveSmallIntegerField(
        null=True, blank=True, help_text="Assigned automatically when confirmed or checked in."
    )
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.REQUESTED)
    source = models.CharField(max_length=10, choices=Source.choices, default=Source.PHONE)
    reason = models.TextField(blank=True)
    checked_in_at = models.DateTimeField(
        null=True, blank=True, help_text="When the patient arrived (the queue's wait time counts from here)."
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="appointments_created",
    )

    class Meta:
        ordering = ["date", "start_time"]
        indexes = [models.Index(fields=["doctor", "date"], name="appointment_doctor_date_idx")]
        constraints = [
            # NULL tokens (REQUESTED, not yet confirmed) never clash with each other.
            models.UniqueConstraint(fields=["doctor", "date", "token_number"], name="uniq_token_per_doctor_day"),
            # A booked slot can be taken once; cancelled bookings and walk-ins don't hold it.
            models.UniqueConstraint(
                fields=["doctor", "date", "start_time"],
                condition=~Q(status="CANCELLED") & ~Q(source="WALK_IN"),
                name="uniq_booked_slot",
            ),
            models.CheckConstraint(condition=Q(end_time__gt=F("start_time")), name="appointment_end_after_start"),
        ]

    def save(self, *args: object, **kwargs: object) -> None:
        """Assign the next token for this doctor and day when the appointment is confirmed or checked in."""
        if self.status not in self.TOKEN_STATUSES or self.token_number is not None:
            super().save(*args, **kwargs)  # type: ignore[arg-type]
            return
        with transaction.atomic():
            # Locking the doctor's row makes concurrent token assignment for that doctor wait in line.
            get_user_model().objects.select_for_update().only("pk").get(pk=self.doctor_id)
            last = Appointment.objects.filter(doctor_id=self.doctor_id, date=self.date).aggregate(
                m=Max("token_number")
            )["m"]
            self.token_number = (last or 0) + 1
            super().save(*args, **kwargs)  # type: ignore[arg-type]

    def clean(self) -> None:
        """Doctor must have role DOCTOR and the slot must end after it starts."""
        if self.doctor_id and self.doctor.role != "DOCTOR":
            raise ValidationError({"doctor": "Selected user is not a doctor."})
        if self.start_time and self.end_time and self.end_time <= self.start_time:
            raise ValidationError({"end_time": "End time must be after start time."})

    def __str__(self) -> str:
        token = f" #{self.token_number}" if self.token_number else ""
        return f"{self.date} {self.start_time:%H:%M} {self.patient}{token} ({self.get_status_display()})"


class DoctorSchedule(TimeStampedModel):
    """A doctor's recurring working hours on one weekday. Several rows per day = several shifts."""

    doctor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="schedules",
        limit_choices_to={"role": "DOCTOR"},
    )
    weekday = models.PositiveSmallIntegerField(choices=Weekday.choices)
    start_time = models.TimeField()
    end_time = models.TimeField()

    class Meta:
        ordering = ["doctor", "weekday", "start_time"]
        constraints = [
            models.UniqueConstraint(fields=["doctor", "weekday", "start_time"], name="uniq_doctor_shift"),
            models.CheckConstraint(condition=Q(end_time__gt=F("start_time")), name="schedule_end_after_start"),
        ]

    def clean(self) -> None:
        """Doctor must have role DOCTOR and the shift must end after it starts."""
        if self.doctor_id and self.doctor.role != "DOCTOR":
            raise ValidationError({"doctor": "Selected user is not a doctor."})
        if self.start_time and self.end_time and self.end_time <= self.start_time:
            raise ValidationError({"end_time": "End time must be after start time."})

    def __str__(self) -> str:
        return f"{self.doctor} {self.get_weekday_display()} {self.start_time:%H:%M}-{self.end_time:%H:%M}"
