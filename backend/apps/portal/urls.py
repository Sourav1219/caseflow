"""Patient portal routes: /api/portal/..."""
from django.urls import path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.include_root_view = False
router.register("portal/visits", views.VisitViewSet, basename="portal-visit")
router.register("portal/prescriptions", views.PrescriptionViewSet, basename="portal-prescription")
router.register("portal/documents", views.DocumentViewSet, basename="portal-document")
router.register("portal/appointments", views.AppointmentViewSet, basename="portal-appointment")

urlpatterns = [
    path("portal/me/", views.ProfileView.as_view(), name="portal-me"),
    path("portal/doctors/", views.DoctorListView.as_view(), name="portal-doctors"),
    path("portal/slots/", views.SlotsView.as_view(), name="portal-slots"),
    *router.urls,
]
