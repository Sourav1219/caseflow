"""Core views."""
from django.db import connection
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView


class HealthView(APIView):
    """GET /api/health/ -> {"status": "ok", "db": bool}; db is true only if a real query succeeded."""

    authentication_classes: list[type] = []
    permission_classes = [AllowAny]

    @extend_schema(
        tags=["System"],
        summary="Health check",
        responses=inline_serializer("Health", {"status": serializers.CharField(), "db": serializers.BooleanField()}),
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
        return Response({"status": "ok", "db": db_ok})
