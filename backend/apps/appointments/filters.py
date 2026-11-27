"""Query filters for appointments."""
import django_filters

from .models import Appointment


class AppointmentFilter(django_filters.FilterSet):
    """?date=2026-11-28&doctor=2&status=CHECKED_IN&status__in=CONFIRMED,CHECKED_IN"""

    date_after = django_filters.DateFilter(field_name="date", lookup_expr="gte")
    date_before = django_filters.DateFilter(field_name="date", lookup_expr="lte")
    status__in = django_filters.BaseInFilter(field_name="status")

    class Meta:
        model = Appointment
        fields = ["date", "doctor", "status", "source", "patient"]
