"""Query filters for patients."""
import django_filters

from .models import Patient


class PatientFilter(django_filters.FilterSet):
    """?gender=FEMALE&blood_group=O%2B&created_after=2026-01-01&created_before=2026-06-30"""

    created_after = django_filters.DateFilter(field_name="created_at", lookup_expr="date__gte")
    created_before = django_filters.DateFilter(field_name="created_at", lookup_expr="date__lte")

    class Meta:
        model = Patient
        fields = ["gender", "blood_group", "city"]
