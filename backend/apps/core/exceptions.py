"""Uniform error responses: {"detail": str, "errors": {field: [msg]}}."""
import math
from typing import Any

from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import exceptions, status
from rest_framework.response import Response
from rest_framework.serializers import as_serializer_error
from rest_framework.views import exception_handler as drf_exception_handler

GENERIC_VALIDATION_MESSAGE = "Please correct the errors below."


class Conflict(exceptions.APIException):
    """409: the record is in a state that forbids this change (e.g. a completed visit)."""

    status_code = status.HTTP_409_CONFLICT
    default_detail = "This record can no longer be changed."
    default_code = "conflict"


def flatten_errors(data: Any, prefix: str = "") -> dict[str, list[str]]:
    """Turn nested DRF errors into {"field": [...], "chief_complaints.0.complaint": [...]}."""
    out: dict[str, list[str]] = {}
    if isinstance(data, dict):
        for key, value in data.items():
            out.update(flatten_errors(value, f"{prefix}.{key}" if prefix else str(key)))
    elif isinstance(data, list):
        if all(not isinstance(item, (dict, list)) for item in data):
            out[prefix or "non_field_errors"] = [str(item) for item in data]
        else:
            for index, item in enumerate(data):
                if item:  # list serializers return {} for valid items
                    out.update(flatten_errors(item, f"{prefix}.{index}" if prefix else str(index)))
    else:
        out[prefix or "non_field_errors"] = [str(data)]
    return out


def custom_exception_handler(exc: Exception, context: dict[str, Any]) -> Response | None:
    """Wrap DRF's handler so every error has the same shape."""
    if isinstance(exc, DjangoValidationError):  # e.g. raised by model.clean()
        exc = exceptions.ValidationError(detail=as_serializer_error(exc))

    response = drf_exception_handler(exc, context)
    if response is None:
        return None  # unhandled -> 500 (Django's debug page in development)

    if isinstance(exc, exceptions.ValidationError):
        errors = flatten_errors(response.data)
        general = errors.get("non_field_errors") or errors.get("detail")
        response.data = {"detail": general[0] if general else GENERIC_VALIDATION_MESSAGE, "errors": errors}
        return response

    if isinstance(exc, exceptions.Throttled):
        wait = math.ceil(exc.wait or 60)
        view = context.get("view")
        what = "login attempts" if getattr(view, "throttle_scope", "") == "login" else "requests"
        response.data = {"detail": f"Too many {what}. Try again in {wait} seconds.", "errors": {}}
        return response

    data = response.data
    detail = data.get("detail", "") if isinstance(data, dict) else data
    response.data = {"detail": str(detail), "errors": {}}
    return response
