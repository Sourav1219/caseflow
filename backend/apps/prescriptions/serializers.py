"""Serializers for drugs, prescriptions and templates."""
import re
from typing import Any

from django.db import transaction
from rest_framework import serializers

from apps.cases.models import Visit
from apps.core.exceptions import Conflict
from apps.core.validators import LIST_LIMITS, too_many

from .models import Drug, Prescription, PrescriptionItem, PrescriptionTemplate

MAX_DURATION_DAYS = 365  # as the builder allows
# Doses for morning, afternoon and night (optionally bedtime): whole numbers or halves, e.g. 1-0-1, 1/2-0-1.
DOSE = r"(?:\d{1,2}(?:\.5)?|½|1/2)"
FREQUENCY_PATTERN = re.compile(rf"{DOSE}(?:-{DOSE}){{2,3}}")
FREQUENCY_WORDS = re.compile(r"[A-Za-z][A-Za-z0-9 ./-]{0,19}")


class DrugSerializer(serializers.ModelSerializer[Drug]):
    label = serializers.CharField(source="__str__", read_only=True)

    class Meta:
        model = Drug
        fields = ["id", "name", "generic_name", "form", "strength", "label"]


class PrescriptionItemSerializer(serializers.ModelSerializer[PrescriptionItem]):
    """drug is optional; drug_name is filled from the catalogue when a drug is chosen."""

    generic_name = serializers.SerializerMethodField()

    class Meta:
        model = PrescriptionItem
        fields = ["id", "drug", "drug_name", "generic_name", "dose", "frequency", "timing", "duration_days",
                  "instructions", "order"]
        read_only_fields = ["id"]
        extra_kwargs = {"order": {"required": False}}

    def get_generic_name(self, item: PrescriptionItem) -> str:
        """From the catalogue drug, so the allergy check can match it too."""
        return item.drug.generic_name if item.drug_id and item.drug else ""

    def validate_duration_days(self, value: int | None) -> int | None:
        if value is not None and not 1 <= value <= MAX_DURATION_DAYS:
            raise serializers.ValidationError(f"Enter 1 to {MAX_DURATION_DAYS} days, or leave it empty.")
        return value

    def validate_frequency(self, value: str) -> str:
        """Morning-afternoon-night doses (1-0-1, 1/2-0-1) or a short written schedule (SOS, weekly)."""
        value = " ".join(value.split())
        if value and not (FREQUENCY_PATTERN.fullmatch(value) or FREQUENCY_WORDS.fullmatch(value)):
            raise serializers.ValidationError(
                "Write it as morning-afternoon-night (e.g. 1-0-1) or in words (e.g. SOS, once a week)."
            )
        return value

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if not attrs.get("drug") and not (attrs.get("drug_name") or "").strip():
            raise serializers.ValidationError({"drug_name": ["Choose a drug or type a drug name."]})
        return attrs


class PrescriptionSerializer(serializers.ModelSerializer[Prescription]):
    """A visit's prescription with its items. Sending `items` replaces all lines."""

    items = PrescriptionItemSerializer(many=True, required=False)
    patient_id = serializers.CharField(source="visit.patient.patient_id", read_only=True)
    patient_name = serializers.CharField(source="visit.patient.full_name", read_only=True)
    created_by_name = serializers.SerializerMethodField()

    class Meta:
        model = Prescription
        fields = ["id", "visit", "patient_id", "patient_name", "notes", "items", "created_by", "created_by_name",
                  "created_at", "updated_at"]
        read_only_fields = ["created_by", "created_at", "updated_at"]

    def get_created_by_name(self, prescription: Prescription) -> str | None:
        user = prescription.created_by
        return (user.get_full_name() or user.username) if user else None

    def validate_items(self, value: list[dict[str, Any]]) -> list[dict[str, Any]]:
        if len(value) > LIST_LIMITS["prescription_items"]:
            raise serializers.ValidationError(too_many("prescription_items", "medicines"))
        return value

    def validate_visit(self, visit: Visit) -> Visit:
        if self.instance is not None and visit != self.instance.visit:
            raise serializers.ValidationError("Can't move a prescription to another visit.")
        if visit.status == Visit.Status.COMPLETED:
            raise Conflict("This visit is completed; its prescription can no longer be changed.")
        if self.instance is None and Prescription.objects.filter(visit=visit).exists():
            raise serializers.ValidationError("This visit already has a prescription; update it instead.")
        return visit

    @transaction.atomic
    def create(self, validated_data: dict[str, Any]) -> Prescription:
        items = validated_data.pop("items", [])
        prescription = Prescription.objects.create(**validated_data)
        self.write_items(prescription, items)
        return prescription

    @transaction.atomic
    def update(self, instance: Prescription, validated_data: dict[str, Any]) -> Prescription:
        items = validated_data.pop("items", None)
        validated_data.pop("visit", None)
        instance = super().update(instance, validated_data)
        if items is not None:
            instance.items.all().delete()
            self.write_items(instance, items)
        return Prescription.objects.get(pk=instance.pk)

    @staticmethod
    def write_items(prescription: Prescription, items: list[dict[str, Any]]) -> None:
        for index, item in enumerate(items):
            PrescriptionItem.objects.create(prescription=prescription, **{"order": index, **item})


class PrescriptionTemplateSerializer(serializers.ModelSerializer[PrescriptionTemplate]):
    """A doctor's reusable set of lines; items mirror PrescriptionItem fields."""

    class Meta:
        model = PrescriptionTemplate
        fields = ["id", "name", "items", "created_at", "updated_at"]
        read_only_fields = ["created_at", "updated_at"]

    def validate_items(self, value: Any) -> Any:
        """Each line must be a valid prescription line; unknown keys are dropped."""
        if not isinstance(value, list) or any(not isinstance(i, dict) or not i.get("drug_name") for i in value):
            raise serializers.ValidationError("Use a list of objects, each with at least drug_name.")
        if len(value) > LIST_LIMITS["prescription_items"]:
            raise serializers.ValidationError(too_many("prescription_items", "medicines"))
        lines = PrescriptionItemSerializer(data=value, many=True)
        if not lines.is_valid():
            raise serializers.ValidationError("Some lines have invalid values.")
        cleaned = []
        for line in lines.validated_data:
            drug = line.pop("drug", None)
            line.pop("order", None)
            cleaned.append({**line, **({"drug": drug.pk} if drug else {})})
        return cleaned

    def validate_name(self, value: str) -> str:
        doctor = self.context["request"].user
        taken = PrescriptionTemplate.objects.filter(doctor=doctor, name__iexact=value)
        if self.instance:
            taken = taken.exclude(pk=self.instance.pk)
        if taken.exists():
            raise serializers.ValidationError("You already have a template with this name.")
        return value


class ApplyTemplateSerializer(serializers.Serializer[Any]):
    template = serializers.IntegerField()


class VerificationSerializer(serializers.Serializer[Any]):
    """The public answer to a scanned QR code. Only `valid` is present when it isn't."""

    valid = serializers.BooleanField()
    clinic = serializers.CharField(required=False)
    date = serializers.DateField(required=False)
    patient_initials = serializers.CharField(required=False)
    doctor_name = serializers.CharField(required=False)
