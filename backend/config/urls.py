"""Root URL configuration. Every API route lives under /api/."""
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

from apps.core.admin_guard import limit_admin_login

# The admin's own login page gets the API's sign-in limit (apps/core/admin_guard.py).
admin.site.login = limit_admin_login(admin.site.login)  # type: ignore[method-assign]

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
    path("", include("apps.analytics.urls")),
    path("", include("apps.search.urls")),
    path("schema/", SpectacularAPIView.as_view(), name="schema"),
    # GET only: its HTML renderer has no template for OPTIONS, which answered 500 (audit P-11).
    path("docs/", SpectacularSwaggerView.as_view(url_name="schema", http_method_names=["get", "head"]),
         name="swagger-ui"),
]

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include(api_patterns)),
]

# Uploaded files are never served from /media/, not even in development (audit P-01): photos, documents,
# the logo and PDFs all go through endpoints that check who is asking.
