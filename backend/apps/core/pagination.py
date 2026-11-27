"""Default pagination for list endpoints."""
from rest_framework.pagination import PageNumberPagination


class CaseFlowPagination(PageNumberPagination):
    """?page=2&page_size=50 (default 20, max 100)."""

    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100
