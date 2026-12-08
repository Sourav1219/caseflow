"""GET /api/analytics/overview/: dashboard numbers for the admin (clinic) or a doctor (their own)."""
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.permissions import ADMIN, DOCTOR, role_access, user_role

from . import services
from .serializers import OverviewQuerySerializer, OverviewSerializer


class OverviewView(APIView):
    """Admin: the whole clinic. Doctor: only their own visits and appointments. Aggregates only."""

    permission_classes = [role_access(read=(ADMIN, DOCTOR), write=())]

    @extend_schema(
        tags=["Analytics"],
        summary="Dashboard analytics for a period",
        parameters=[
            OpenApiParameter("from", str, description="YYYY-MM-DD, default 29 days before 'to'"),
            OpenApiParameter("to", str, description="YYYY-MM-DD, default today (clinic time)"),
        ],
        responses={200: OverviewSerializer},
    )
    def get(self, request: Request) -> Response:
        """Totals, visits per day (new vs follow-up), top complaints and diagnoses, gender, age bands
        and visits per doctor. A fixed number of queries, however much data there is."""
        query = OverviewQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        doctor_id = request.user.pk if user_role(request) == DOCTOR else None
        scope = services.Scope(query.validated_data["start"], query.validated_data["end"], doctor_id)
        return Response(services.overview(scope))
