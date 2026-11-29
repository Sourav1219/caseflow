"""JWT-in-httpOnly-cookie authentication with CSRF protection."""
from typing import Any

from django.conf import settings
from django.middleware.csrf import CsrfViewMiddleware
from django.http import HttpRequest, HttpResponse
from rest_framework import exceptions
from rest_framework.permissions import SAFE_METHODS
from rest_framework.request import Request
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.tokens import Token

from .models import User


class _CSRFCheck(CsrfViewMiddleware):
    def _reject(self, request: HttpRequest, reason: str) -> str:  # type: ignore[override]
        return reason


def _no_response(request: HttpRequest) -> HttpResponse:
    return HttpResponse()


def enforce_csrf(request: Request) -> None:
    """Run Django's CSRF check (X-CSRFToken header vs csrftoken cookie) on unsafe methods.

    Cookies are sent automatically by the browser, so cookie auth must be paired with CSRF protection.
    """
    if request.method in SAFE_METHODS:
        return
    check = _CSRFCheck(_no_response)
    check.process_request(request)  # type: ignore[arg-type]
    reason = check.process_view(request, None, (), {})  # type: ignore[arg-type]
    if reason:
        raise exceptions.PermissionDenied(f"CSRF failed: {reason}. Send the X-CSRFToken header.")


class CookieJWTAuthentication(JWTAuthentication):
    """Reads the access token from the httpOnly `access` cookie (no Authorization header).

    A user who still has a temporary password (must_change_password) is refused everywhere except
    views marked `allow_temporary_password = True` (me, change password, logout).
    """

    def authenticate(self, request: Request) -> tuple[User, Token] | None:  # type: ignore[override]
        raw = request.COOKIES.get(settings.AUTH_COOKIE_ACCESS)
        if not raw:
            return None
        validated = self.get_validated_token(raw.encode())
        user: Any = self.get_user(validated)  # rejects deleted and inactive users
        enforce_csrf(request)
        view = (request.parser_context or {}).get("view")
        if user.must_change_password and not getattr(view, "allow_temporary_password", False):
            raise exceptions.PermissionDenied("Change your temporary password to continue.")
        return user, validated

    def authenticate_header(self, request: Request) -> str:
        """Makes DRF answer 401 (not 403) so the frontend knows to call /api/auth/refresh/."""
        return 'Cookie realm="api"'
