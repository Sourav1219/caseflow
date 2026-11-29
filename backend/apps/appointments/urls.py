"""Appointment routes."""
from django.urls import path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.include_root_view = False
router.register("appointments", views.AppointmentViewSet, basename="appointment")

urlpatterns = [
    path("queue/today/", views.QueueTodayView.as_view(), name="queue-today"),
    *router.urls,
]
