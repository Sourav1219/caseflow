"""Query filters for visits."""
import django_filters

from .models import Visit


class VisitFilter(django_filters.FilterSet):
    """?patient=5&doctor=2&status=DRAFT&date_after=2026-11-01&date_before=2026-11-30"""

    date_after = django_filters.DateFilter(field_name="started_at", lookup_expr="date__gte")
    date_before = django_filters.DateFilter(field_name="started_at", lookup_expr="date__lte")

    class Meta:
        model = Visit
        fields = ["patient", "doctor", "status", "visit_type"]
