"""Admin for patients and their background history."""
from django.contrib import admin
from django.http import HttpRequest
from unfold.admin import ModelAdmin, TabularInline

from .models import (
    Allergy,
    FamilyHistory,
    Immunization,
    Medication,
    PastMedicalCondition,
    Patient,
    PatientIdSequence,
    SocialHistory,
    SurgicalHistory,
)


class AllergyInline(TabularInline):
    model = Allergy
    extra = 0


class MedicationInline(TabularInline):
    model = Medication
    extra = 0


@admin.register(Patient)
class PatientAdmin(ModelAdmin):
    list_display = ("patient_id", "first_name", "last_name", "gender", "age", "phone", "city", "created_at")
    search_fields = ("patient_id", "first_name", "last_name", "phone", "email")
    list_filter = ("gender", "blood_group", "marital_status", "city")
    readonly_fields = ("patient_id", "created_at", "updated_at")
    autocomplete_fields = ("user", "created_by")
    inlines = [AllergyInline, MedicationInline]
    fieldsets = (
        (None, {"fields": ("patient_id", "user", "first_name", "last_name", "date_of_birth", "gender")}),
        ("Contact", {"fields": ("phone", "email", "address", "city")}),
        ("Details", {"fields": ("blood_group", "marital_status", "occupation", "photo")}),
        ("Emergency contact", {"fields": ("emergency_contact_name", "emergency_contact_phone")}),
        ("Record", {"fields": ("created_by", "created_at", "updated_at")}),
    )


class PatientChildAdmin(ModelAdmin):
    """Shared settings for history models that belong to one patient."""

    autocomplete_fields = ("patient",)
    list_select_related = ("patient",)


@admin.register(Allergy)
class AllergyAdmin(PatientChildAdmin):
    list_display = ("patient", "substance", "reaction", "severity")
    search_fields = ("substance", "patient__patient_id", "patient__first_name", "patient__last_name")
    list_filter = ("severity",)


@admin.register(PastMedicalCondition)
class PastMedicalConditionAdmin(PatientChildAdmin):
    list_display = ("patient", "condition", "diagnosed_year", "status")
    search_fields = ("condition", "patient__patient_id", "patient__first_name", "patient__last_name")
    list_filter = ("status",)


@admin.register(SurgicalHistory)
class SurgicalHistoryAdmin(PatientChildAdmin):
    list_display = ("patient", "procedure", "year", "hospital")
    search_fields = ("procedure", "hospital", "patient__patient_id", "patient__first_name")
    list_filter = ("year",)


@admin.register(FamilyHistory)
class FamilyHistoryAdmin(PatientChildAdmin):
    list_display = ("patient", "relation", "condition", "age_at_onset", "is_deceased")
    search_fields = ("condition", "patient__patient_id", "patient__first_name", "patient__last_name")
    list_filter = ("relation", "is_deceased")


@admin.register(Medication)
class MedicationAdmin(PatientChildAdmin):
    list_display = ("patient", "name", "dose", "frequency", "started_on", "is_current")
    search_fields = ("name", "patient__patient_id", "patient__first_name", "patient__last_name")
    list_filter = ("is_current",)


@admin.register(SocialHistory)
class SocialHistoryAdmin(PatientChildAdmin):
    list_display = ("patient", "smoking_status", "alcohol", "diet", "exercise", "sleep_hours")
    search_fields = ("patient__patient_id", "patient__first_name", "patient__last_name")
    list_filter = ("smoking_status", "alcohol", "diet", "exercise")


@admin.register(Immunization)
class ImmunizationAdmin(PatientChildAdmin):
    list_display = ("patient", "vaccine", "date_given")
    search_fields = ("vaccine", "patient__patient_id", "patient__first_name", "patient__last_name")
    list_filter = ("vaccine",)


@admin.register(PatientIdSequence)
class PatientIdSequenceAdmin(ModelAdmin):
    """Read-only view of the yearly patient ID counters."""

    list_display = ("year", "last_number")
    search_fields = ("year",)
    list_filter = ("year",)

    def has_add_permission(self, request: HttpRequest) -> bool:
        return False

    def has_change_permission(self, request: HttpRequest, obj: PatientIdSequence | None = None) -> bool:
        return False

    def has_delete_permission(self, request: HttpRequest, obj: PatientIdSequence | None = None) -> bool:
        return False
