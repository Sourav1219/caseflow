"""Visit serializers. Nested sections are written with explicit code (no drf-writable-nested).

PATCH semantics (used by autosave):
- one-to-one sections (vitals, present_illness, review_of_systems, examination): created if missing,
  otherwise only the sent fields change; null deletes the section. review_of_systems.data is merged
  per system, so sending {"data": {"respiratory": {...}}} leaves the other systems alone.
- list sections (chief_complaints, diagnoses, complaint_progress): the sent list replaces the old one.
"""
from typing import Any

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Model
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.core.permissions import is_clinical
from apps.patients.models import (
    FamilyHistory,
    Medication,
    PastMedicalCondition,
    Patient,
    SocialHistory,
    SurgicalHistory,
)
from apps.patients.serializers import (
    FamilyHistorySerializer,
    MedicationSerializer,
    PastMedicalConditionSerializer,
    SocialHistorySerializer,
    SurgicalHistorySerializer,
)
from apps.prescriptions.serializers import PrescriptionItemSerializer

from . import services

from .models import (
    ChiefComplaint,
    ComplaintProgress,
    Diagnosis,
    Examination,
    PresentIllness,
    ReviewOfSystems,
    Visit,
    Vitals,
    validate_body_map,
    validate_general_findings,
    validate_ros_data,
)

BASE_READ_ONLY = ["id", "created_at", "updated_at"]


def require(attrs: dict[str, Any], *names: str) -> None:
    """List items are validated with partial=True during PATCH, so enforce required keys by hand."""
    missing = {name: ["This field is required."] for name in names if not attrs.get(name)}
    if missing:
        raise serializers.ValidationError(missing)


class VitalsSerializer(serializers.ModelSerializer[Vitals]):
    """BMI is computed on save; recorded_by is the user who saved."""

    recorded_by_name = serializers.SerializerMethodField()

    class Meta:
        model = Vitals
        fields = ["id", "bp_systolic", "bp_diastolic", "pulse", "temperature_c", "respiratory_rate", "spo2",
                  "weight_kg", "height_cm", "bmi", "recorded_by", "recorded_by_name", "created_at", "updated_at"]
        read_only_fields = [*BASE_READ_ONLY, "bmi", "recorded_by"]

    def get_recorded_by_name(self, vitals: Vitals) -> str | None:
        user = vitals.recorded_by
        return (user.get_full_name() or user.username) if user else None


class ChiefComplaintSerializer(serializers.ModelSerializer[ChiefComplaint]):
    class Meta:
        model = ChiefComplaint
        fields = ["id", "complaint", "duration_value", "duration_unit", "order"]
        read_only_fields = ["id"]

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        require(attrs, "complaint")
        return attrs


class PresentIllnessSerializer(serializers.ModelSerializer[PresentIllness]):
    class Meta:
        model = PresentIllness
        exclude = ["visit"]
        read_only_fields = BASE_READ_ONLY


class ReviewOfSystemsSerializer(serializers.ModelSerializer[ReviewOfSystems]):
    class Meta:
        model = ReviewOfSystems
        fields = ["id", "data", "updated_at"]
        read_only_fields = ["id", "updated_at"]

    def validate_data(self, value: Any) -> Any:
        try:
            validate_ros_data(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages) from exc
        return value


class ExaminationSerializer(serializers.ModelSerializer[Examination]):
    class Meta:
        model = Examination
        fields = ["id", "general_examination", "general_findings", "systemic_examination", "body_map", "updated_at"]
        read_only_fields = ["id", "updated_at"]

    def validate_general_findings(self, value: Any) -> Any:
        try:
            validate_general_findings(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages) from exc
        return value

    def validate_body_map(self, value: Any) -> Any:
        try:
            validate_body_map(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages) from exc
        return value

    def validate_systemic_examination(self, value: Any) -> Any:
        if not isinstance(value, dict):
            raise serializers.ValidationError("Must be an object keyed by system.")
        return value


class DiagnosisSerializer(serializers.ModelSerializer[Diagnosis]):
    class Meta:
        model = Diagnosis
        fields = ["id", "description", "icd10_code", "kind"]
        read_only_fields = ["id"]

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        require(attrs, "description")
        return attrs


class ComplaintProgressSerializer(serializers.ModelSerializer[ComplaintProgress]):
    class Meta:
        model = ComplaintProgress
        fields = ["id", "complaint_text", "status", "note"]
        read_only_fields = ["id"]

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        require(attrs, "complaint_text", "status")
        return attrs


class PatientBriefSerializer(serializers.Serializer[Any]):
    id = serializers.IntegerField()
    patient_id = serializers.CharField()
    full_name = serializers.CharField()
    age = serializers.IntegerField()
    gender = serializers.CharField()


ONE_TO_ONE: dict[str, type[Model]] = {
    "vitals": Vitals,
    "present_illness": PresentIllness,
    "review_of_systems": ReviewOfSystems,
    "examination": Examination,
}
LISTS: dict[str, type[Model]] = {
    "chief_complaints": ChiefComplaint,
    "diagnoses": Diagnosis,
    "complaint_progress": ComplaintProgress,
}


class PrivateNotesMixin:
    """doctor_private_notes is removed from the output unless the user is a doctor or admin."""

    context: dict[str, Any]

    def strip_private(self, data: dict[str, Any]) -> dict[str, Any]:
        request = self.context.get("request")
        if request is None or not is_clinical(request):
            data.pop("doctor_private_notes", None)
        return data


class VisitListSerializer(serializers.ModelSerializer[Visit]):
    """Compact rows for visit lists and patient timelines."""

    patient = PatientBriefSerializer(read_only=True)
    doctor_name = serializers.SerializerMethodField()
    diagnoses = DiagnosisSerializer(many=True, read_only=True)

    class Meta:
        model = Visit
        fields = ["id", "patient", "doctor", "doctor_name", "visit_type", "follow_up_form", "status", "started_at",
                  "completed_at", "follow_up_date", "diagnoses", "created_at"]

    def get_doctor_name(self, visit: Visit) -> str:
        return visit.doctor.get_full_name() or visit.doctor.username


class MissingItemSerializer(serializers.Serializer[Any]):
    section = serializers.CharField()
    step = serializers.IntegerField()
    message = serializers.CharField()


class DraftVisitSerializer(VisitListSerializer):
    """A draft in the doctor's Drafts list: what it's about and how far it got."""

    complaints = serializers.SerializerMethodField()
    steps_done = serializers.SerializerMethodField()

    class Meta(VisitListSerializer.Meta):
        fields = [*VisitListSerializer.Meta.fields, "updated_at", "complaints", "steps_done"]

    def get_complaints(self, visit: Visit) -> list[str]:
        return [complaint.complaint for complaint in visit.chief_complaints.all()][:3]

    def get_steps_done(self, visit: Visit) -> list[int]:
        return services.steps_done(visit)


class VisitDetailSerializer(PrivateNotesMixin, serializers.ModelSerializer[Visit]):
    """Full visit with every case-taking section nested. See module docstring for PATCH rules."""

    patient_detail = PatientBriefSerializer(source="patient", read_only=True)
    doctor_name = serializers.SerializerMethodField()
    prescription_id = serializers.SerializerMethodField()
    prescription_items = serializers.SerializerMethodField()
    missing_for_completion = serializers.SerializerMethodField()
    vitals = VitalsSerializer(required=False, allow_null=True)
    chief_complaints = ChiefComplaintSerializer(many=True, required=False)
    present_illness = PresentIllnessSerializer(required=False, allow_null=True)
    review_of_systems = ReviewOfSystemsSerializer(required=False, allow_null=True)
    examination = ExaminationSerializer(required=False, allow_null=True)
    diagnoses = DiagnosisSerializer(many=True, required=False)
    complaint_progress = ComplaintProgressSerializer(many=True, required=False)

    class Meta:
        model = Visit
        fields = [
            "id", "patient", "patient_detail", "doctor", "doctor_name", "appointment", "visit_type",
            "previous_visit", "follow_up_form", "status", "started_at", "completed_at", "investigations_advised", "advice",
            "follow_up_date", "doctor_private_notes", "prescription_id", "prescription_items", "vitals", "chief_complaints",
            "present_illness", "review_of_systems", "examination", "diagnoses", "complaint_progress",
            "history_snapshot", "history_reviewed_at", "missing_for_completion", "created_at", "updated_at",
        ]
        read_only_fields = ["doctor", "follow_up_form", "status", "started_at", "completed_at", "history_snapshot",
                            "history_reviewed_at", "created_at", "updated_at"]
        extra_kwargs = {"appointment": {"required": False}, "previous_visit": {"required": False}}

    def get_doctor_name(self, visit: Visit) -> str:
        return visit.doctor.get_full_name() or visit.doctor.username

    @extend_schema_field(serializers.IntegerField(allow_null=True))
    def get_prescription_id(self, visit: Visit) -> int | None:
        from apps.prescriptions.models import Prescription

        return Prescription.objects.filter(visit=visit).values_list("id", flat=True).first()

    @extend_schema_field(PrescriptionItemSerializer(many=True))
    def get_prescription_items(self, visit: Visit) -> list[dict[str, Any]]:
        """The medicines, so the record, review and comparison don't need a second request. They are
        written through /api/prescriptions/."""
        from apps.prescriptions.models import PrescriptionItem

        items = PrescriptionItem.objects.filter(prescription__visit=visit).select_related("drug").order_by("order")
        return PrescriptionItemSerializer(items, many=True).data

    @extend_schema_field(MissingItemSerializer(many=True))
    def get_missing_for_completion(self, visit: Visit) -> list[dict[str, Any]]:
        """Empty once the visit can be completed (same check as POST /complete/)."""
        if visit.status == Visit.Status.COMPLETED:
            return []
        return services.missing_for_completion(visit)

    def to_representation(self, instance: Visit) -> dict[str, Any]:
        return self.strip_private(super().to_representation(instance))

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if self.instance is not None:
            # Patient and appointment are fixed once the visit exists.
            for name in ("patient", "appointment"):
                if name in attrs and attrs[name] != getattr(self.instance, name):
                    raise serializers.ValidationError({name: "Can't be changed after the visit is created."})
        patient = attrs.get("patient") or (self.instance.patient if self.instance else None)
        appointment = attrs.get("appointment")
        if self.instance is None and appointment is not None:
            if appointment.patient_id != patient.pk:
                raise serializers.ValidationError({"appointment": "Appointment belongs to another patient."})
            existing = Visit.objects.filter(appointment=appointment).values_list("id", flat=True).first()
            if existing:
                raise serializers.ValidationError({"appointment": f"This appointment already has visit {existing}."})
        previous = attrs.get("previous_visit")
        if previous is not None and previous.patient_id != patient.pk:
            raise serializers.ValidationError({"previous_visit": "Previous visit belongs to another patient."})
        request = self.context.get("request")
        if request is not None and not is_clinical(request):
            attrs.pop("doctor_private_notes", None)
        return attrs

    @transaction.atomic
    def create(self, validated_data: dict[str, Any]) -> Visit:
        sections = self.pop_sections(validated_data)
        visit = Visit.objects.create(**validated_data)
        self.write_sections(visit, sections)
        return Visit.objects.get(pk=visit.pk)

    @transaction.atomic
    def update(self, instance: Visit, validated_data: dict[str, Any]) -> Visit:
        sections = self.pop_sections(validated_data)
        for name in ("patient", "appointment"):
            validated_data.pop(name, None)
        for key, value in validated_data.items():
            setattr(instance, key, value)
        instance.save()
        self.write_sections(instance, sections)
        return Visit.objects.get(pk=instance.pk)  # fresh copy: nested caches are stale now

    @staticmethod
    def pop_sections(validated_data: dict[str, Any]) -> dict[str, Any]:
        return {name: validated_data.pop(name) for name in [*ONE_TO_ONE, *LISTS] if name in validated_data}

    def write_sections(self, visit: Visit, sections: dict[str, Any]) -> None:
        request = self.context.get("request")
        for name, model in ONE_TO_ONE.items():
            if name not in sections:
                continue
            data = sections[name]
            if data is None:
                model.objects.filter(visit=visit).delete()
                continue
            obj = model.objects.filter(visit=visit).first() or model(visit=visit)
            if name == "review_of_systems" and "data" in data and obj.pk:
                data = {**data, "data": {**obj.data, **data["data"]}}  # merge per system
            for key, value in data.items():
                setattr(obj, key, value)
            if name == "vitals" and request is not None:
                obj.recorded_by = request.user
            obj.save()
        for name, model in LISTS.items():
            if name not in sections:
                continue
            model.objects.filter(visit=visit).delete()
            rows = []
            for index, item in enumerate(sections[name]):
                if name == "chief_complaints":
                    item = {"order": index, **item}
                rows.append(model(visit=visit, **item))
            model.objects.bulk_create(rows)


# ---------- Timeline, comparison and trends ----------


class KeyVitalsSerializer(serializers.ModelSerializer[Vitals]):
    class Meta:
        model = Vitals
        fields = ["bp_systolic", "bp_diastolic", "pulse", "temperature_c", "spo2", "weight_kg", "bmi"]


class VisitSummarySerializer(serializers.ModelSerializer[Visit]):
    """One card on the patient's visit timeline."""

    doctor_name = serializers.SerializerMethodField()
    complaints = serializers.SerializerMethodField()
    diagnoses = DiagnosisSerializer(many=True, read_only=True)
    vitals = serializers.SerializerMethodField()

    class Meta:
        model = Visit
        fields = ["id", "visit_type", "started_at", "completed_at", "doctor", "doctor_name", "follow_up_date",
                  "complaints", "diagnoses", "vitals"]

    def get_doctor_name(self, visit: Visit) -> str:
        return visit.doctor.get_full_name() or visit.doctor.username

    def get_complaints(self, visit: Visit) -> list[str]:
        return services.active_complaints(visit)

    @extend_schema_field(KeyVitalsSerializer(allow_null=True))
    def get_vitals(self, visit: Visit) -> dict[str, Any] | None:
        vitals = getattr(visit, "vitals", None)
        return KeyVitalsSerializer(vitals).data if vitals else None


class VitalsPointSerializer(serializers.Serializer[Any]):
    visit = serializers.IntegerField()
    date = serializers.DateTimeField()
    bp_systolic = serializers.IntegerField(allow_null=True)
    bp_diastolic = serializers.IntegerField(allow_null=True)
    pulse = serializers.IntegerField(allow_null=True)
    weight_kg = serializers.FloatField(allow_null=True)
    bmi = serializers.FloatField(allow_null=True)
    spo2 = serializers.IntegerField(allow_null=True)


class CompareQuerySerializer(serializers.Serializer[Any]):
    a = serializers.IntegerField(min_value=1)
    b = serializers.IntegerField(min_value=1)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if attrs["a"] == attrs["b"]:
            raise serializers.ValidationError({"b": "Choose two different visits."})
        return attrs


class VitalChangeSerializer(serializers.Serializer[Any]):
    field = serializers.CharField()
    a = serializers.FloatField(allow_null=True)
    b = serializers.FloatField(allow_null=True)
    delta = serializers.FloatField(allow_null=True)
    trend = serializers.ChoiceField(choices=["better", "worse", "same"], allow_null=True)


class PersistingComplaintSerializer(serializers.Serializer[Any]):
    complaint = serializers.CharField()
    status = serializers.CharField(allow_null=True)


class ComplaintsDiffSerializer(serializers.Serializer[Any]):
    new = serializers.ListField(child=serializers.CharField())
    resolved = serializers.ListField(child=serializers.CharField())
    persisting = PersistingComplaintSerializer(many=True)


class DiagnosesDiffSerializer(serializers.Serializer[Any]):
    added = DiagnosisSerializer(many=True)
    removed = DiagnosisSerializer(many=True)
    unchanged = DiagnosisSerializer(many=True)


class VisitDiffSerializer(serializers.Serializer[Any]):
    vitals = VitalChangeSerializer(many=True)
    complaints = ComplaintsDiffSerializer()
    diagnoses = DiagnosesDiffSerializer()


class VisitCompareSerializer(serializers.Serializer[Any]):
    """`a` is the older of the two visits, `b` the newer."""

    a = VisitDetailSerializer()
    b = VisitDetailSerializer()
    diff = VisitDiffSerializer()


# ---------- Step 4: the patient's past, family and social history, edited inside a visit ----------


class ConditionItemSerializer(PastMedicalConditionSerializer):
    id = serializers.IntegerField(required=False)


class SurgeryItemSerializer(SurgicalHistorySerializer):
    id = serializers.IntegerField(required=False)


class FamilyItemSerializer(FamilyHistorySerializer):
    id = serializers.IntegerField(required=False)


class MedicationItemSerializer(MedicationSerializer):
    id = serializers.IntegerField(required=False)


HISTORY_LISTS: dict[str, type[Model]] = {
    "conditions": PastMedicalCondition,
    "surgeries": SurgicalHistory,
    "family_history": FamilyHistory,
    "medications": Medication,
}


class VisitHistorySerializer(serializers.Serializer[Any]):
    """Patient-level history as seen and edited in step 4 of the case wizard.

    PUT semantics per list that is sent: rows with an id (of this patient) are updated, rows without
    one are added and the patient's other rows are removed. Lists that aren't sent are left alone.
    social_history is upserted. `unchanged: true` ("No change since last visit") writes nothing.
    Every save also stores a snapshot on the visit and stamps history_reviewed_at.
    """

    conditions = ConditionItemSerializer(many=True, required=False)
    surgeries = SurgeryItemSerializer(many=True, required=False)
    family_history = FamilyItemSerializer(many=True, required=False)
    medications = MedicationItemSerializer(many=True, required=False)
    social_history = SocialHistorySerializer(required=False, allow_null=True)
    unchanged = serializers.BooleanField(required=False, write_only=True)
    reviewed_at = serializers.DateTimeField(read_only=True, allow_null=True)

    @staticmethod
    def read(patient: Patient, reviewed_at: Any = None) -> dict[str, Any]:
        """The patient's current history in this serializer's output shape."""
        social = SocialHistory.objects.filter(patient=patient).first()
        return {
            "conditions": PastMedicalConditionSerializer(patient.past_conditions.all(), many=True).data,
            "surgeries": SurgicalHistorySerializer(patient.surgeries.all(), many=True).data,
            "family_history": FamilyHistorySerializer(patient.family_history.all(), many=True).data,
            "medications": MedicationSerializer(patient.medications.all(), many=True).data,
            "social_history": SocialHistorySerializer(social).data if social else None,
            "reviewed_at": reviewed_at,
        }

    @transaction.atomic
    def save_for(self, visit: Visit) -> dict[str, Any]:
        """Write the validated history to the patient and snapshot it on the visit."""
        from django.utils import timezone

        data = self.validated_data
        patient = visit.patient
        if not data.get("unchanged"):
            for name, model in HISTORY_LISTS.items():
                if name not in data:
                    continue
                rows = model.objects.filter(patient=patient)
                keep = {item["id"] for item in data[name] if item.get("id")}
                unknown = keep - set(rows.values_list("id", flat=True))
                if unknown:
                    raise serializers.ValidationError({name: [f"Unknown ids for this patient: {sorted(unknown)}."]})
                rows.exclude(id__in=keep).delete()
                for item in data[name]:
                    values = {key: value for key, value in item.items() if key != "id"}
                    row = rows.get(pk=item["id"]) if item.get("id") else model(patient=patient)
                    for key, value in values.items():
                        setattr(row, key, value)
                    row.save()
            if "social_history" in data:
                social = data["social_history"]
                if social is None:
                    SocialHistory.objects.filter(patient=patient).delete()
                else:
                    SocialHistory.objects.update_or_create(patient=patient, defaults=social)
        snapshot = self.read(patient)
        snapshot.pop("reviewed_at")
        visit.history_snapshot = snapshot
        visit.history_reviewed_at = timezone.now()
        visit.save(update_fields=["history_snapshot", "history_reviewed_at", "updated_at"])
        return self.read(patient, visit.history_reviewed_at)
