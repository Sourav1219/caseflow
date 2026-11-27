"""OpenAPI helpers: cookie auth description and one-line CRUD summaries."""
from collections.abc import Callable
from typing import Any, TypeVar

from drf_spectacular.extensions import OpenApiAuthenticationExtension
from drf_spectacular.openapi import AutoSchema
from drf_spectacular.utils import extend_schema, extend_schema_view

T = TypeVar("T")


class CookieJWTScheme(OpenApiAuthenticationExtension):
    """Describes CookieJWTAuthentication in the schema so Swagger shows a padlock per endpoint."""

    target_class = "apps.accounts.authentication.CookieJWTAuthentication"
    name = "cookieAuth"

    def get_security_definition(self, auto_schema: AutoSchema) -> dict[str, str]:
        return {
            "type": "apiKey",
            "in": "cookie",
            "name": "access",
            "description": (
                "httpOnly JWT cookie set by POST /api/auth/login/. Unsafe methods also need the "
                "X-CSRFToken header (value of the csrftoken cookie from GET /api/auth/csrf/)."
            ),
        }


def crud_schema(tag: str, singular: str, plural: str, **extra: Any) -> Callable[[T], T]:
    """Tag a ModelViewSet and give each standard action a readable summary."""
    actions = {
        "list": extend_schema(tags=[tag], summary=f"List {plural}"),
        "retrieve": extend_schema(tags=[tag], summary=f"Get one {singular}"),
        "create": extend_schema(tags=[tag], summary=f"Create a {singular}"),
        "update": extend_schema(tags=[tag], summary=f"Replace a {singular}"),
        "partial_update": extend_schema(tags=[tag], summary=f"Update part of a {singular}"),
        "destroy": extend_schema(tags=[tag], summary=f"Delete a {singular}"),
    }
    actions.update(extra)

    def decorator(view_cls: T) -> T:
        # Only describe actions the viewset really has (e.g. no destroy on read-only views).
        present = {name: schema for name, schema in actions.items() if hasattr(view_cls, name)}
        return extend_schema_view(**present)(view_cls)

    return decorator
