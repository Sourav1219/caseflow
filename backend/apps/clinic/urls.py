"""Clinic settings route."""
from django.urls import path

from .views import ClinicSettingsView

urlpatterns = [path("clinic-settings/", ClinicSettingsView.as_view(), name="clinic-settings")]
