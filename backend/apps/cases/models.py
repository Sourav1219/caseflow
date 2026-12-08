"""A visit and the structured case taking recorded during it."""
from decimal import ROUND_HALF_UP, Decimal

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone

from apps.appointments.models import Appointment
from apps.core.models import TimeStampedModel
from apps.core.validators import LIST_LIMITS, SHORT_NOTE_MAX, TEXT_MAX
from apps.patients.models import Patient

# Review of systems keys, in the order they are shown.
ROS_SYSTEMS: tuple[str, ...] = (
    "general",
    "cardiovascular",
    "respiratory",
    "gastrointestinal",
    "genitourinary",
    "musculoskeletal",
    "neurological",
    "skin",
    "endocrine",
    "psychiatric",
    "ent",
    "eyes",
)


# General examination signs, recorded as present (True) / absent (False) / not examined (missing).
GENERAL_SIGNS: tuple[str, ...] = ("pallor", "icterus", "cyanosis", "clubbing", "lymphadenopathy", "oedema")
# Systemic examination boxes (SYSTEMIC_EXAMS in frontend lib/visits/clinical.ts).
SYSTEMIC_EXAMS: tuple[str, ...] = ("cardiovascular", "respiratory", "abdomen", "cns", "musculoskeletal", "other")
SYMPTOM_MAX = 100  # one review-of-systems symptom


def validate_general_findings(data: object) -> None:
    """Only known signs, each true/false/null."""
    if not isinstance(data, dict):
        raise ValidationError("Must be an object keyed by sign.")
    unknown = set(data) - set(GENERAL_SIGNS)
    if unknown:
        raise ValidationError(f"Unknown signs: {', '.join(sorted(unknown))}.")
    if any(value is not None and not isinstance(value, bool) for value in data.values()):
        raise ValidationError("Each sign must be true, false or null.")


def default_ros_data() -> dict[str, dict[str, object]]:
    """Empty review of systems: every system present with no findings."""
    return {key: {"positives": [], "negatives": [], "notes": ""} for key in ROS_SYSTEMS}


def validate_ros_data(data: object) -> None:
    """Only known systems, each with list positives/negatives and string notes."""
    if not isinstance(data, dict):
        raise ValidationError("Must be an object keyed by system.")
    unknown = set(data) - set(ROS_SYSTEMS)
    if unknown:
        raise ValidationError(f"Unknown systems: {', '.join(sorted(unknown))}.")
    for key, entry in data.items():
        if (
            not isinstance(entry, dict)
            or not isinstance(entry.get("positives", []), list)
            or not isinstance(entry.get("negatives", []), list)
            or not isinstance(entry.get("notes", ""), str)
        ):
            raise ValidationError(f"'{key}' needs positives (list), negatives (list), notes (text).")
        symptoms = [*entry.get("positives", []), *entry.get("negatives", [])]
        if any(not isinstance(item, str) or not item.strip() or len(item) > SYMPTOM_MAX for item in symptoms):
            raise ValidationError(f"'{key}': each symptom is a word or phrase of up to {SYMPTOM_MAX} characters.")
        if len(symptoms) > LIST_LIMITS["ros_symptoms"]:
            raise ValidationError(f"'{key}': at most {LIST_LIMITS['ros_symptoms']} symptoms.")
        if len(entry.get("notes", "")) > SHORT_NOTE_MAX:
            raise ValidationError(f"'{key}': keep the notes under {SHORT_NOTE_MAX} characters.")


def validate_systemic_examination(data: object) -> None:
    """Only the known systems, each with text."""
    if not isinstance(data, dict):
        raise ValidationError("Must be an object keyed by system.")
    unknown = set(data) - set(SYSTEMIC_EXAMS)
    if unknown:
        raise ValidationError(f"Unknown systems: {', '.join(sorted(unknown))}.")
    if any(not isinstance(value, str) for value in data.values()):
        raise ValidationError("Each system's findings must be text.")
    if any(len(value) > TEXT_MAX for value in data.values()):
        raise ValidationError(f"Keep each system's findings under {TEXT_MAX} characters.")


def validate_body_map(points: object) -> None:
    """Each body map point needs view front|back and numeric x, y."""
    if not isinstance(points, list):
        raise ValidationError("Must be a list of points.")
    if len(points) > LIST_LIMITS["body_map"]:
        raise ValidationError(f"Add at most {LIST_LIMITS['body_map']} markers.")
    for point in points:
        if (
            not isinstance(point, dict)
            or point.get("view") not in ("front", "back")
            or not isinstance(point.get("x"), (int, float))
            or not isinstance(point.get("y"), (int, float))
            or isinstance(point.get("x"), bool)
            or isinstance(point.get("y"), bool)
        ):
            raise ValidationError("Each point needs view (front/back), x and y.")
        if not (0 <= point["x"] <= 1 and 0 <= point["y"] <= 1):
            raise ValidationError("Each point must be on the body outline (x and y from 0 to 1).")
        label, pain = point.get("label", ""), point.get("pain")
        if not isinstance(label, str) or len(label) > SYMPTOM_MAX:
            raise ValidationError(f"A marker's label is text of up to {SYMPTOM_MAX} characters.")
        if pain is not None and (isinstance(pain, bool) or not isinstance(pain, int) or not 0 <= pain <= 10):
            raise ValidationError("A marker's pain score is a whole number from 0 to 10.")
        if not isinstance(point.get("id", ""), str) or len(point.get("id", "")) > 64:
            raise ValidationError("A marker's id must be short text.")


class Visit(TimeStampedModel):
    """One consultation. Everything recorded in it hangs off this row."""

    class VisitType(models.TextChoices):
        NEW = "NEW", "New"
        FOLLOW_UP = "FOLLOW_UP", "Follow-up"

    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        COMPLETED = "COMPLETED", "Completed"

    patient = models.ForeignKey(Patient, on_delete=models.PROTECT, related_name="visits")
    doctor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="doctor_visits",
        limit_choices_to={"role": "DOCTOR"},
    )
    appointment = models.OneToOneField(
        Appointment, on_delete=models.SET_NULL, null=True, blank=True, related_name="visit"
    )
    visit_type = models.CharField(max_length=10, choices=VisitType.choices, default=VisitType.NEW)
    previous_visit = models.ForeignKey(
        "self", on_delete=models.SET_NULL, null=True, blank=True, related_name="follow_ups"
    )
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.DRAFT)
    follow_up_form = models.BooleanField(
        default=False,
        help_text="Recorded with the short follow-up wizard (the doctor chose Start follow-up).",
    )
    started_at = models.DateTimeField(
        null=True, blank=True, help_text="When the doctor actually started the consultation (not check-in)."
    )
    completed_at = models.DateTimeField(null=True, blank=True)
    investigations_advised = models.TextField(blank=True, max_length=TEXT_MAX)
    advice = models.TextField(blank=True, max_length=TEXT_MAX)
    follow_up_date = models.DateField(null=True, blank=True)
    doctor_private_notes = models.TextField(blank=True, max_length=TEXT_MAX, help_text="Never shown to the patient.")
    history_snapshot = models.JSONField(
        null=True, blank=True, help_text="The patient's past, family and social history as reviewed in this visit."
    )
    history_reviewed_at = models.DateTimeField(null=True, blank=True)
    # Follow-ups: when the doctor first recorded how the earlier complaints are now (the rows carried
    # over at the start don't count until then).
    progress_reviewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        # Drafts that have not started yet (patient waiting) first, then newest consultations.
        ordering = [models.F("started_at").desc(nulls_first=True), "-created_at"]
        indexes = [models.Index(fields=["patient", "started_at"], name="visit_patient_started_idx")]

    def has_clinical_data(self) -> bool:
        """True if anything beyond vitals was recorded (used to decide if an empty draft can be discarded)."""
        if any([self.investigations_advised, self.advice, self.follow_up_date, self.doctor_private_notes,
                self.history_reviewed_at]):
            return True
        related = ("chief_complaints", "diagnoses", "complaint_progress", "documents")
        if any(getattr(self, name).exists() for name in related):
            return True
        one_to_one = (PresentIllness, ReviewOfSystems, Examination)
        if any(model.objects.filter(visit=self).exists() for model in one_to_one):
            return True
        from apps.prescriptions.models import Prescription  # avoid circular import

        return Prescription.objects.filter(visit=self).exists()

    def clean(self) -> None:
        """Doctor must be a DOCTOR; a previous visit must belong to the same patient."""
        if self.doctor_id and self.doctor.role != "DOCTOR":
            raise ValidationError({"doctor": "Selected user is not a doctor."})
        if self.previous_visit_id and self.previous_visit.patient_id != self.patient_id:
            raise ValidationError({"previous_visit": "Previous visit belongs to a different patient."})

    def __str__(self) -> str:
        when = timezone.localtime(self.started_at or self.created_at or timezone.now())
        return f"{self.patient} {when:%d %b %Y} ({self.get_visit_type_display()})"


class Vitals(TimeStampedModel):
    visit = models.OneToOneField(Visit, on_delete=models.CASCADE, related_name="vitals")
    bp_systolic = models.PositiveSmallIntegerField(null=True, blank=True, help_text="mmHg")
    bp_diastolic = models.PositiveSmallIntegerField(null=True, blank=True, help_text="mmHg")
    pulse = models.PositiveSmallIntegerField(null=True, blank=True, help_text="beats/min")
    temperature_c = models.DecimalField(max_digits=4, decimal_places=1, null=True, blank=True)
    respiratory_rate = models.PositiveSmallIntegerField(null=True, blank=True, help_text="breaths/min")
    spo2 = models.PositiveSmallIntegerField(
        null=True, blank=True, validators=[MaxValueValidator(100)], help_text="%"
    )
    weight_kg = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    height_cm = models.DecimalField(max_digits=5, decimal_places=1, null=True, blank=True)
    bmi = models.DecimalField(max_digits=4, decimal_places=1, null=True, blank=True, editable=False)
    recorded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="vitals_recorded",
    )

    class Meta:
        verbose_name_plural = "vitals"
        ordering = ["-created_at"]

    @staticmethod
    def compute_bmi(weight_kg: Decimal | float | None, height_cm: Decimal | float | None) -> Decimal | None:
        """BMI = weight (kg) / height (m)^2, rounded to 1 decimal. None if either value is missing."""
        if not weight_kg or not height_cm:
            return None
        height_m = Decimal(str(height_cm)) / 100
        bmi = Decimal(str(weight_kg)) / (height_m * height_m)
        if bmi >= 1000:  # can't be stored (999.9 at most) and can't be real: the serializer refuses it first
            return None
        return bmi.quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)

    def save(self, *args: object, **kwargs: object) -> None:
        """Recalculate BMI every time vitals are saved."""
        self.bmi = self.compute_bmi(self.weight_kg, self.height_cm)
        super().save(*args, **kwargs)  # type: ignore[arg-type]

    def __str__(self) -> str:
        return f"Vitals for {self.visit}"


class ChiefComplaint(TimeStampedModel):
    class DurationUnit(models.TextChoices):
        HOURS = "HOURS", "Hours"
        DAYS = "DAYS", "Days"
        WEEKS = "WEEKS", "Weeks"
        MONTHS = "MONTHS", "Months"
        YEARS = "YEARS", "Years"

    visit = models.ForeignKey(Visit, on_delete=models.CASCADE, related_name="chief_complaints")
    complaint = models.CharField(max_length=200)
    duration_value = models.PositiveSmallIntegerField(null=True, blank=True)
    duration_unit = models.CharField(max_length=6, choices=DurationUnit.choices, blank=True)
    order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["visit", "order"]

    def __str__(self) -> str:
        if self.duration_value and self.duration_unit:
            return f"{self.complaint} x {self.duration_value} {self.get_duration_unit_display().lower()}"
        return self.complaint


class PresentIllness(TimeStampedModel):
    """History of presenting illness, structured with the usual OPQRST-style fields."""

    visit = models.OneToOneField(Visit, on_delete=models.CASCADE, related_name="present_illness")
    onset = models.CharField(max_length=150, blank=True)
    location = models.CharField(max_length=150, blank=True)
    duration_text = models.CharField(max_length=150, blank=True)
    character = models.CharField(max_length=150, blank=True)
    aggravating_factors = models.TextField(blank=True, max_length=TEXT_MAX)
    relieving_factors = models.TextField(blank=True, max_length=TEXT_MAX)
    radiation = models.CharField(max_length=150, blank=True)
    timing = models.CharField(max_length=150, blank=True)
    severity = models.PositiveSmallIntegerField(
        null=True, blank=True, validators=[MinValueValidator(0), MaxValueValidator(10)], help_text="0-10"
    )
    associated_symptoms = models.TextField(blank=True, max_length=TEXT_MAX)
    treatments_tried = models.TextField(blank=True, max_length=TEXT_MAX)
    narrative = models.TextField(blank=True, max_length=TEXT_MAX)

    class Meta:
        verbose_name_plural = "present illness"
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"Present illness for {self.visit}"


class ReviewOfSystems(TimeStampedModel):
    """data = {system_key: {"positives": [...], "negatives": [...], "notes": "..."}} for ROS_SYSTEMS."""

    visit = models.OneToOneField(Visit, on_delete=models.CASCADE, related_name="review_of_systems")
    data = models.JSONField(default=default_ros_data)

    class Meta:
        verbose_name_plural = "reviews of systems"
        ordering = ["-created_at"]

    def clean(self) -> None:
        """Validate the JSON structure."""
        try:
            validate_ros_data(self.data)
        except ValidationError as exc:
            raise ValidationError({"data": exc.messages}) from exc

    def __str__(self) -> str:
        return f"ROS for {self.visit}"


class Examination(TimeStampedModel):
    """General + systemic examination and a body map of marked points."""

    visit = models.OneToOneField(Visit, on_delete=models.CASCADE, related_name="examination")
    general_examination = models.TextField(blank=True, max_length=TEXT_MAX)
    general_findings = models.JSONField(default=dict, blank=True, help_text='{"pallor": false, "oedema": true}')
    systemic_examination = models.JSONField(default=dict, blank=True, help_text='{"cardiovascular": "S1 S2 heard"}')
    body_map = models.JSONField(
        default=list, blank=True, help_text='[{"view": "front", "x": 0.5, "y": 0.3, "label": "", "pain": 6}]'
    )

    class Meta:
        ordering = ["-created_at"]

    def clean(self) -> None:
        """Validate the body map points and the general signs."""
        try:
            validate_body_map(self.body_map)
        except ValidationError as exc:
            raise ValidationError({"body_map": exc.messages}) from exc
        try:
            validate_general_findings(self.general_findings)
        except ValidationError as exc:
            raise ValidationError({"general_findings": exc.messages}) from exc

    def __str__(self) -> str:
        return f"Examination for {self.visit}"


class Diagnosis(TimeStampedModel):
    class Kind(models.TextChoices):
        PROVISIONAL = "PROVISIONAL", "Provisional"
        FINAL = "FINAL", "Final"

    visit = models.ForeignKey(Visit, on_delete=models.CASCADE, related_name="diagnoses")
    description = models.CharField(max_length=255)
    icd10_code = models.CharField(max_length=10, blank=True)
    kind = models.CharField(max_length=12, choices=Kind.choices, default=Kind.PROVISIONAL)

    class Meta:
        verbose_name_plural = "diagnoses"
        ordering = ["visit", "created_at"]

    def __str__(self) -> str:
        code = f" [{self.icd10_code}]" if self.icd10_code else ""
        return f"{self.description}{code}"


class ComplaintProgress(TimeStampedModel):
    """On a follow-up: how each earlier complaint has changed."""

    class Status(models.TextChoices):
        IMPROVED = "IMPROVED", "Improved"
        SAME = "SAME", "Same"
        WORSE = "WORSE", "Worse"
        RESOLVED = "RESOLVED", "Resolved"
        NEW = "NEW", "New"

    visit = models.ForeignKey(Visit, on_delete=models.CASCADE, related_name="complaint_progress")
    complaint_text = models.CharField(max_length=200)
    status = models.CharField(max_length=10, choices=Status.choices)
    note = models.TextField(blank=True, max_length=TEXT_MAX)

    class Meta:
        verbose_name_plural = "complaint progress"
        ordering = ["visit", "created_at"]

    def __str__(self) -> str:
        return f"{self.complaint_text}: {self.get_status_display()}"
