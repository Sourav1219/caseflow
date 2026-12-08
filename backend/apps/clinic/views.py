"""Clinic settings endpoint: any logged-in user reads, admin writes."""
from django.http import FileResponse
from drf_spectacular.utils import extend_schema
from rest_framework import exceptions
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import SAFE_METHODS, BasePermission, IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit.mixins import log_action
from apps.audit.models import AuditLog
from apps.core.permissions import IsAdmin

from .models import ClinicSettings
from .serializers import ClinicSettingsSerializer


@extend_schema(tags=["Clinic"])
class ClinicSettingsView(APIView):
    """GET for everyone logged in; PUT/PATCH for admins (multipart for the logo)."""

    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get_permissions(self) -> list[BasePermission]:
        return [IsAuthenticated()] if self.request.method in SAFE_METHODS else [IsAdmin()]

    @extend_schema(summary="Get clinic settings", responses=ClinicSettingsSerializer)
    def get(self, request: Request) -> Response:
        """Returns the single settings row (created with defaults if missing)."""
        return Response(ClinicSettingsSerializer(ClinicSettings.load()).data)

    @extend_schema(summary="Replace clinic settings", request=ClinicSettingsSerializer,
                   responses=ClinicSettingsSerializer)
    def put(self, request: Request) -> Response:
        """Admin only."""
        return self.save(request, partial=False)

    @extend_schema(summary="Update part of clinic settings", request=ClinicSettingsSerializer,
                   responses=ClinicSettingsSerializer)
    def patch(self, request: Request) -> Response:
        """Admin only."""
        return self.save(request, partial=True)

    def save(self, request: Request, partial: bool) -> Response:
        settings = ClinicSettings.load()
        old_logo = settings.logo.name if settings.logo else ""
        serializer = ClinicSettingsSerializer(settings, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        if old_logo and "logo" in serializer.validated_data and settings.logo.name != old_logo:
            settings.logo.storage.delete(old_logo)  # replaced or removed: don't keep the old file
        log_action(request, AuditLog.Action.UPDATE, instance=settings, details={"fields": sorted(serializer.validated_data)})
        return Response(serializer.data)


@extend_schema(tags=["Clinic"])
class ClinicLogoView(APIView):
    """The clinic logo image, for anyone signed in (letterhead preview, settings page)."""

    permission_classes = [IsAuthenticated]

    @extend_schema(summary="The clinic logo", responses={(200, "image/*"): bytes})
    def get(self, request: Request) -> FileResponse:
        """404 when no logo is set."""
        logo = ClinicSettings.load().logo
        if not logo or not logo.storage.exists(logo.name):
            raise exceptions.NotFound("No logo has been uploaded.")
        response = FileResponse(logo.open("rb"))
        response["Cache-Control"] = "private, max-age=86400"
        return response
