"""Audit log endpoint (admin, read-only)."""
import django_filters
from django.db.models import QuerySet
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import viewsets

from apps.core.permissions import IsAdmin

from .models import AuditLog
from .serializers import AuditLogSerializer


class AuditLogFilter(django_filters.FilterSet):
    """?user=3&patient=12&action=VIEW&date_after=2026-11-01&date_before=2026-11-30"""

    date_after = django_filters.DateFilter(field_name="timestamp", lookup_expr="date__gte")
    date_before = django_filters.DateFilter(field_name="timestamp", lookup_expr="date__lte")

    class Meta:
        model = AuditLog
        fields = ["user", "patient", "action", "model_name"]


@extend_schema_view(
    list=extend_schema(tags=["Audit"], summary="List audit log entries"),
    retrieve=extend_schema(tags=["Audit"], summary="Get one audit log entry"),
)
class AuditLogViewSet(viewsets.ReadOnlyModelViewSet[AuditLog]):
    """Admins only. Nothing here can be changed or deleted."""

    serializer_class = AuditLogSerializer
    permission_classes = [IsAdmin]
    filterset_class = AuditLogFilter
    search_fields = ["user__username", "patient__patient_id", "object_id", "ip_address"]
    ordering_fields = ["timestamp"]
    ordering = ["-timestamp"]

    def get_queryset(self) -> QuerySet[AuditLog]:
        return AuditLog.objects.select_related("user", "patient")
