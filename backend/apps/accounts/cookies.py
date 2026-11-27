"""Setting and clearing the JWT cookies."""
from django.conf import settings
from rest_framework.response import Response
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.tokens import RefreshToken


def set_token_cookies(response: Response, access: str, refresh: str) -> None:
    """httpOnly, SameSite=Lax, Secure in production; path "/" so Next.js page routes see them too."""
    common = {
        "httponly": True,
        "secure": settings.AUTH_COOKIE_SECURE,
        "samesite": settings.AUTH_COOKIE_SAMESITE,
        "path": "/",
    }
    response.set_cookie(
        settings.AUTH_COOKIE_ACCESS,
        access,
        max_age=int(api_settings.ACCESS_TOKEN_LIFETIME.total_seconds()),
        **common,
    )
    response.set_cookie(
        settings.AUTH_COOKIE_REFRESH,
        refresh,
        max_age=int(api_settings.REFRESH_TOKEN_LIFETIME.total_seconds()),
        **common,
    )


def set_auth_cookies(response: Response, refresh: RefreshToken) -> None:
    set_token_cookies(response, str(refresh.access_token), str(refresh))


def clear_auth_cookies(response: Response) -> None:
    for name in (settings.AUTH_COOKIE_ACCESS, settings.AUTH_COOKIE_REFRESH):
        response.delete_cookie(name, path="/", samesite=settings.AUTH_COOKIE_SAMESITE)
