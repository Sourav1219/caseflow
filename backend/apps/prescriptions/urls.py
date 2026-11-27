"""Drug, prescription and template routes."""
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.include_root_view = False
router.register("drugs", views.DrugViewSet, basename="drug")
router.register("prescriptions", views.PrescriptionViewSet, basename="prescription")
router.register("prescription-templates", views.PrescriptionTemplateViewSet, basename="prescription-template")

urlpatterns = router.urls
