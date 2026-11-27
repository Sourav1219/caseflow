"""Admin for appointments and doctor schedules."""
from django.contrib import admin
from unfold.admin import ModelAdmin

from .models import Appointment, DoctorSchedule


@admin.register(Appointment)
class AppointmentAdmin(ModelAdmin):
    list_display = ("date", "start_time", "token_number", "patient", "doctor", "status", "source")
    search_fields = ("patient__patient_id", "patient__first_name", "patient__last_name", "patient__phone", "reason")
    list_filter = ("status", "source", "date", "doctor")
    date_hierarchy = "date"
    readonly_fields = ("token_number", "created_at", "updated_at")
    autocomplete_fields = ("patient", "doctor", "created_by")
    list_select_related = ("patient", "doctor")


@admin.register(DoctorSchedule)
class DoctorScheduleAdmin(ModelAdmin):
    list_display = ("doctor", "weekday", "start_time", "end_time")
    search_fields = ("doctor__first_name", "doctor__last_name", "doctor__username")
    list_filter = ("weekday", "doctor")
    autocomplete_fields = ("doctor",)
