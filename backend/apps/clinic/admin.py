"""Admin for clinic settings (edit-only singleton)."""
from django.contrib import admin
from django.http import HttpRequest
from unfold.admin import ModelAdmin

from .models import ClinicSettings


@admin.register(ClinicSettings)
class ClinicSettingsAdmin(ModelAdmin):
    list_display = ("name", "phone", "email", "open_time", "close_time", "slot_minutes")
    search_fields = ("name",)
    list_filter = ("slot_minutes",)

    def has_add_permission(self, request: HttpRequest) -> bool:
        return not ClinicSettings.objects.exists()

    def has_delete_permission(self, request: HttpRequest, obj: ClinicSettings | None = None) -> bool:
        return False
