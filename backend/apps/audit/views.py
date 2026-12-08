"""Audit log endpoint (admin, read-only)."""
import django_filters
from django.db.models import QuerySet
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.request import Request
from rest_framework.response import Response

from apps.core.permissions import IsAdmin

from .models import AuditLog
from .serializers import ActivityQuerySerializer, ActivitySummarySerializer, AuditLogSerializer
from .summary import ATTENTION, activity_summary, with_event


class AuditLogFilter(django_filters.FilterSet):
    """?user=3&patient=12&action=VIEW&date_after=2026-11-01&date_before=2026-11-30&flagged=true
    (or ?username=mehta&patient_code=PCT-2026-0042, matched in part, case ignored)"""

    username = django_filters.CharFilter(field_name="user__username", lookup_expr="icontains")
    patient_code = django_filters.CharFilter(field_name="patient__patient_id", lookup_expr="icontains")
    date_after = django_filters.DateFilter(field_name="timestamp", lookup_expr="date__gte")
    date_before = django_filters.DateFilter(field_name="timestamp", lookup_expr="date__lte")
    flagged = django_filters.BooleanFilter(method="filter_flagged", label="Only entries worth a look")

    def filter_flagged(self, queryset: QuerySet[AuditLog], name: str, value: bool | None) -> QuerySet[AuditLog]:
        """?flagged=true: deletions, downloads, staff-account and settings changes (summary.ATTENTION)."""
        if value is None:
            return queryset
        marked = with_event(queryset)
        return marked.filter(ATTENTION) if value else marked.exclude(ATTENTION)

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

    @extend_schema(
        tags=["Audit"],
        summary="Activity summary for the admin dashboard",
        parameters=[OpenApiParameter("hours", int, description="How far back, 1-168 (default 24)")],
        responses={200: ActivitySummarySerializer},
    )
    @action(detail=False, methods=["get"])
    def summary(self, request: Request, format: str | None = None) -> Response:
        """What is worth a look (deletions, downloads, staff-account and settings changes) and the
        routine folded into counts per hour. Admins only, like the rest of the log."""
        query = ActivityQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        return Response(ActivitySummarySerializer(activity_summary(query.validated_data["hours"])).data)
