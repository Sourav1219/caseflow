"""Admin for visits and the case-taking records inside them."""
from django.contrib import admin
from unfold.admin import ModelAdmin, StackedInline, TabularInline

from .models import (
    ChiefComplaint,
    ComplaintProgress,
    Diagnosis,
    Examination,
    PresentIllness,
    ReviewOfSystems,
    Visit,
    Vitals,
)

VISIT_SEARCH = ("visit__patient__patient_id", "visit__patient__first_name", "visit__patient__last_name")


class VitalsInline(StackedInline):
    model = Vitals
    extra = 0
    readonly_fields = ("bmi",)
    autocomplete_fields = ("recorded_by",)


class ChiefComplaintInline(TabularInline):
    model = ChiefComplaint
    extra = 0


class DiagnosisInline(TabularInline):
    model = Diagnosis
    extra = 0


@admin.register(Visit)
class VisitAdmin(ModelAdmin):
    list_display = ("patient", "doctor", "visit_type", "status", "started_at", "follow_up_date")
    search_fields = ("patient__patient_id", "patient__first_name", "patient__last_name", "patient__phone")
    list_filter = ("status", "visit_type", "doctor")
    date_hierarchy = "started_at"
    autocomplete_fields = ("patient", "doctor", "appointment", "previous_visit")
    list_select_related = ("patient", "doctor")
    inlines = [VitalsInline, ChiefComplaintInline, DiagnosisInline]


class VisitChildAdmin(ModelAdmin):
    """Shared settings for records that belong to one visit."""

    autocomplete_fields = ("visit",)
    list_select_related = ("visit__patient",)
    search_fields = VISIT_SEARCH


@admin.register(Vitals)
class VitalsAdmin(VisitChildAdmin):
    list_display = ("visit", "bp_systolic", "bp_diastolic", "pulse", "temperature_c", "spo2", "bmi")
    list_filter = ("created_at",)
    readonly_fields = ("bmi",)
    autocomplete_fields = ("visit", "recorded_by")


@admin.register(ChiefComplaint)
class ChiefComplaintAdmin(VisitChildAdmin):
    list_display = ("visit", "complaint", "duration_value", "duration_unit", "order")
    list_filter = ("duration_unit",)
    search_fields = ("complaint", *VISIT_SEARCH)


@admin.register(PresentIllness)
class PresentIllnessAdmin(VisitChildAdmin):
    list_display = ("visit", "onset", "location", "severity")
    list_filter = ("severity",)


@admin.register(ReviewOfSystems)
class ReviewOfSystemsAdmin(VisitChildAdmin):
    list_display = ("visit", "updated_at")
    list_filter = ("updated_at",)


@admin.register(Examination)
class ExaminationAdmin(VisitChildAdmin):
    list_display = ("visit", "updated_at")
    list_filter = ("updated_at",)


@admin.register(Diagnosis)
class DiagnosisAdmin(VisitChildAdmin):
    list_display = ("visit", "description", "icd10_code", "kind")
    list_filter = ("kind",)
    search_fields = ("description", "icd10_code", *VISIT_SEARCH)


@admin.register(ComplaintProgress)
class ComplaintProgressAdmin(VisitChildAdmin):
    list_display = ("visit", "complaint_text", "status")
    list_filter = ("status",)
    search_fields = ("complaint_text", *VISIT_SEARCH)
