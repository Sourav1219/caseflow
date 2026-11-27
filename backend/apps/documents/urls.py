"""Document routes."""
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.include_root_view = False
router.register("documents", views.PatientDocumentViewSet, basename="document")

urlpatterns = router.urls
