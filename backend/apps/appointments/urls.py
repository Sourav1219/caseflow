"""Appointment routes."""
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.include_root_view = False
router.register("appointments", views.AppointmentViewSet, basename="appointment")

urlpatterns = router.urls
