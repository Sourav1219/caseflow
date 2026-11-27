"""Admin for patient documents."""
from django.contrib import admin
from unfold.admin import ModelAdmin

from .models import PatientDocument


@admin.register(PatientDocument)
class PatientDocumentAdmin(ModelAdmin):
    list_display = ("title", "patient", "category", "uploaded_by", "uploaded_by_patient", "created_at")
    search_fields = ("title", "patient__patient_id", "patient__first_name", "patient__last_name")
    list_filter = ("category", "uploaded_by_patient")
    autocomplete_fields = ("patient", "visit", "uploaded_by")
    list_select_related = ("patient", "uploaded_by")
