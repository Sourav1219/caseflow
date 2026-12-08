"""Core views."""
from django.db import connection
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView


HEALTH = inline_serializer("Health", {"status": serializers.CharField(), "db": serializers.BooleanField()})


class HealthView(APIView):
    """GET /api/health/ -> {"status": "ok", "db": true}, or 503 {"status": "unavailable", "db": false}
    when the database can't answer, so Render's health check and uptime monitors see the outage
    (audit D04: it used to say 200 either way)."""

    authentication_classes: list[type] = []
    permission_classes = [AllowAny]

    @extend_schema(
        tags=["System"],
        summary="Health check",
        responses={200: HEALTH, 503: HEALTH},  # one serializer: two with one name break the schema
    )
    def get(self, request: Request) -> Response:
        """Return service health including a live database check."""
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
                cursor.fetchone()
            db_ok = True
        except Exception:
            db_ok = False
        if not db_ok:
            return Response({"status": "unavailable", "db": False}, status=503)
        return Response({"status": "ok", "db": True})
