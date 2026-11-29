"""Root URL configuration. Every API route lives under /api/."""
from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

api_patterns = [
    path("", include("apps.core.urls")),
    path("", include("apps.accounts.urls")),
    path("", include("apps.patients.urls")),
    path("", include("apps.cases.urls")),
    path("", include("apps.prescriptions.urls")),
    path("", include("apps.documents.urls")),
    path("", include("apps.appointments.urls")),
    path("", include("apps.clinic.urls")),
    path("", include("apps.portal.urls")),
    path("", include("apps.audit.urls")),
    path("schema/", SpectacularAPIView.as_view(), name="schema"),
    path("docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
]

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include(api_patterns)),
]

if settings.DEBUG:
    # Serve uploaded files in development only. Patient documents are NOT linked from the API by
    # /media/ URL; they are downloaded via /api/documents/{id}/download/ after a permission check.
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
