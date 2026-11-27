"""Admin for drugs, prescriptions and templates."""
from django.contrib import admin
from unfold.admin import ModelAdmin, TabularInline

from .models import Drug, Prescription, PrescriptionItem, PrescriptionTemplate


@admin.register(Drug)
class DrugAdmin(ModelAdmin):
    list_display = ("name", "generic_name", "form", "strength")
    search_fields = ("name", "generic_name")
    list_filter = ("form",)


class PrescriptionItemInline(TabularInline):
    model = PrescriptionItem
    extra = 0
    autocomplete_fields = ("drug",)
    fields = ("order", "drug", "drug_name", "dose", "frequency", "timing", "duration_days", "instructions")


@admin.register(Prescription)
class PrescriptionAdmin(ModelAdmin):
    list_display = ("visit", "created_by", "created_at")
    search_fields = ("visit__patient__patient_id", "visit__patient__first_name", "visit__patient__last_name")
    list_filter = ("created_at",)
    autocomplete_fields = ("visit", "created_by")
    list_select_related = ("visit__patient", "created_by")
    inlines = [PrescriptionItemInline]


@admin.register(PrescriptionItem)
class PrescriptionItemAdmin(ModelAdmin):
    list_display = ("drug_name", "dose", "frequency", "timing", "duration_days", "prescription")
    search_fields = ("drug_name", "prescription__visit__patient__patient_id")
    list_filter = ("timing",)
    autocomplete_fields = ("prescription", "drug")


@admin.register(PrescriptionTemplate)
class PrescriptionTemplateAdmin(ModelAdmin):
    list_display = ("name", "doctor", "updated_at")
    search_fields = ("name", "doctor__first_name", "doctor__last_name")
    list_filter = ("doctor",)
    autocomplete_fields = ("doctor",)
