"""Query and response shapes for the analytics endpoint (the response is built by services.py)."""
import datetime
from typing import Any

from django.utils import timezone
from rest_framework import serializers

MAX_DAYS = 366
DEFAULT_DAYS = 30


class OverviewQuerySerializer(serializers.Serializer[Any]):
    """?from=2026-11-01&to=2026-11-30 (clinic dates, inclusive). Defaults to the last 30 days."""

    # "from" is a Python keyword, so the fields are declared under other names and renamed.
    start = serializers.DateField(required=False)
    end = serializers.DateField(required=False)

    def to_internal_value(self, data: Any) -> Any:
        renamed = {"start": data.get("from"), "end": data.get("to")}
        return super().to_internal_value({k: v for k, v in renamed.items() if v})

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        end = attrs.get("end") or timezone.localdate()
        start = attrs.get("start") or end - datetime.timedelta(days=DEFAULT_DAYS - 1)
        if start > end:
            raise serializers.ValidationError({"from": ["Must be on or before 'to'."]})
        if (end - start).days + 1 > MAX_DAYS:
            raise serializers.ValidationError({"from": [f"The period can be at most {MAX_DAYS} days."]})
        return {"start": start, "end": end}


class LabelCount(serializers.Serializer[Any]):
    label = serializers.CharField()
    count = serializers.IntegerField()


class Totals(serializers.Serializer[Any]):
    patients = serializers.IntegerField(help_text="Distinct patients seen in the period")
    new_patients = serializers.IntegerField(
        help_text="Clinic: registered in the period. Doctor: first seen by this doctor in the period")
    first_time_patients = serializers.IntegerField(
        help_text="Patients seen with no completed visit before the period (with this doctor, for a doctor)")
    visits = serializers.IntegerField(help_text="Completed visits")
    follow_up_rate = serializers.FloatField(help_text="0-1, share of visits that were follow-ups")
    no_show_rate = serializers.FloatField(help_text="0-1, no-shows / (no-shows + completed appointments)")
    avg_consultation_minutes = serializers.FloatField(allow_null=True, help_text="started_at → completed_at")
    visits_today = serializers.IntegerField()
    active_staff = serializers.IntegerField(allow_null=True, help_text="Clinic scope only")


class PreviousTotals(serializers.Serializer[Any]):
    """The same totals for the period of equal length just before the requested one."""

    patients = serializers.IntegerField()
    new_patients = serializers.IntegerField()
    first_time_patients = serializers.IntegerField()
    visits = serializers.IntegerField()
    follow_up_rate = serializers.FloatField()
    no_show_rate = serializers.FloatField()
    avg_consultation_minutes = serializers.FloatField(allow_null=True)


class Day(serializers.Serializer[Any]):
    date = serializers.DateField()
    visits = serializers.IntegerField()
    new = serializers.IntegerField(help_text="Visits of type NEW (a new problem, not a new patient)")
    follow_up = serializers.IntegerField()
    new_patients = serializers.IntegerField(
        help_text="Clinic: patients registered that day. Doctor: patients first seen by this doctor that day")


class GenderCount(serializers.Serializer[Any]):
    gender = serializers.CharField()
    count = serializers.IntegerField()


class AgeBand(serializers.Serializer[Any]):
    band = serializers.CharField()
    count = serializers.IntegerField()


class GenderCounts(serializers.Serializer[Any]):
    MALE = serializers.IntegerField()
    FEMALE = serializers.IntegerField()
    OTHER = serializers.IntegerField()


class AgeGender(serializers.Serializer[Any]):
    """Distinct patients seen in one age band, by gender."""

    band = serializers.CharField()
    counts = GenderCounts()


class ClinicFacts(serializers.Serializer[Any]):
    working_days = serializers.ListField(child=serializers.IntegerField(), help_text="0 = Monday ... 6 = Sunday")
    slot_minutes = serializers.IntegerField()


class DoctorRow(serializers.Serializer[Any]):
    doctor = serializers.IntegerField()
    name = serializers.CharField()
    visits = serializers.IntegerField()
    patients = serializers.IntegerField()
    follow_up_rate = serializers.FloatField()
    avg_consultation_minutes = serializers.FloatField(allow_null=True)


class ComplaintLink(serializers.Serializer[Any]):
    """How often a chief complaint and a diagnosis were recorded on the same visit. null = "other"."""

    complaint = serializers.CharField(allow_null=True)
    diagnosis = serializers.CharField(allow_null=True)
    count = serializers.IntegerField()


class OverviewSerializer(serializers.Serializer[Any]):
    """Schema of GET /api/analytics/overview/."""

    range = serializers.DictField(child=serializers.DateField())
    previous_range = serializers.DictField(child=serializers.DateField())
    scope = serializers.ChoiceField(choices=["clinic", "doctor"])
    totals = Totals()
    previous = PreviousTotals()
    per_day = Day(many=True)
    top_complaints = LabelCount(many=True)
    top_diagnoses = LabelCount(many=True)
    previous_top_complaints = LabelCount(many=True)
    previous_top_diagnoses = LabelCount(many=True)
    complaint_links = ComplaintLink(many=True)
    gender = GenderCount(many=True)
    age_bands = AgeBand(many=True)
    age_gender = AgeGender(many=True)
    per_doctor = DoctorRow(many=True)
    clinic = ClinicFacts()
