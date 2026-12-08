"""Query filters and ordering for patients."""
import datetime
from typing import Any

import django_filters
from django.db.models import F, QuerySet
from django.utils import timezone
from rest_framework.filters import OrderingFilter
from rest_framework.request import Request
from rest_framework.views import APIView

from apps.core.permissions import is_admin

from .models import Patient


def years_ago(years: int) -> datetime.date:
    """The same calendar day `years` years back (29 February becomes 28 February)."""
    today = timezone.localdate()
    try:
        return today.replace(year=today.year - years)
    except ValueError:
        return today.replace(year=today.year - years, day=28)


class PatientFilter(django_filters.FilterSet):
    """?gender=FEMALE&blood_group=O%2B&age_min=18&age_max=40&created_after=2026-01-01"""

    created_after = django_filters.DateFilter(field_name="created_at", lookup_expr="date__gte")
    created_before = django_filters.DateFilter(field_name="created_at", lookup_expr="date__lte")
    age_min = django_filters.NumberFilter(method="filter_age_min", min_value=0, max_value=130)
    age_max = django_filters.NumberFilter(method="filter_age_max", min_value=0, max_value=130)

    blood_group = django_filters.CharFilter(method="filter_blood_group")

    class Meta:
        model = Patient
        fields = ["gender", "blood_group", "city"]

    def filter_blood_group(self, queryset: QuerySet[Patient], name: str, value: Any) -> QuerySet[Patient]:
        """Ignored for the admin, who doesn't see blood groups."""
        return queryset if is_admin(self.request) else queryset.filter(blood_group=value)

    def filter_age_min(self, queryset: QuerySet[Patient], name: str, value: Any) -> QuerySet[Patient]:
        """At least `value` completed years old."""
        return queryset.filter(date_of_birth__lte=years_ago(int(value)))

    def filter_age_max(self, queryset: QuerySet[Patient], name: str, value: Any) -> QuerySet[Patient]:
        """At most `value` completed years old (born after the day they would have turned value + 1)."""
        return queryset.filter(date_of_birth__gt=years_ago(int(value) + 1))


class PatientOrdering(OrderingFilter):
    """Like DRF's, but patients never seen sort last either way, and ties keep a stable order."""

    def filter_queryset(self, request: Request, queryset: QuerySet[Any], view: APIView) -> QuerySet[Any]:
        ordering = self.get_ordering(request, queryset, view) or []
        terms: list[Any] = []
        for term in ordering:
            if term.lstrip("-") == "last_visit" and is_admin(request):
                continue  # visit dates are medical information the admin doesn't see
            if term.lstrip("-") == "last_visit":
                column = F("last_visit")
                terms.append(column.desc(nulls_last=True) if term.startswith("-") else column.asc(nulls_last=True))
            else:
                terms.append(term)
        return queryset.order_by(*terms, "-pk")
