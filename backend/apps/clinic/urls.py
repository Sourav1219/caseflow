"""Clinic settings route."""
from django.urls import path

from .views import ClinicLogoView, ClinicSettingsView

urlpatterns = [
    path("clinic-settings/", ClinicSettingsView.as_view(), name="clinic-settings"),
    path("clinic-settings/logo/", ClinicLogoView.as_view(), name="clinic-logo"),
]
