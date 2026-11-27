"""Patient routes, including nested history: /api/patients/{patient_pk}/allergies/ ..."""
from django.urls import include, path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.include_root_view = False
router.register("patients", views.PatientViewSet, basename="patient")

NESTED = r"patients/(?P<patient_pk>\d+)"
router.register(f"{NESTED}/allergies", views.AllergyViewSet, basename="patient-allergy")
router.register(f"{NESTED}/conditions", views.ConditionViewSet, basename="patient-condition")
router.register(f"{NESTED}/surgeries", views.SurgeryViewSet, basename="patient-surgery")
router.register(f"{NESTED}/family-history", views.FamilyHistoryViewSet, basename="patient-family-history")
router.register(f"{NESTED}/medications", views.MedicationViewSet, basename="patient-medication")
router.register(f"{NESTED}/immunizations", views.ImmunizationViewSet, basename="patient-immunization")

urlpatterns = [
    path("patients/<int:patient_pk>/social-history/", views.SocialHistoryView.as_view(),
         name="patient-social-history"),
    path("", include(router.urls)),
]
