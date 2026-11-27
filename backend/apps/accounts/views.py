"""Auth endpoints (cookie JWT), staff management and the doctor list."""
from typing import Any

from django.contrib.auth.models import update_last_login
from django.db.models import QuerySet
from django.middleware.csrf import get_token
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import ensure_csrf_cookie
from django_filters.rest_framework import DjangoFilterBackend
from django.conf import settings
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import exceptions, filters, mixins, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.settings import api_settings as jwt_settings
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken

from apps.audit.mixins import AuditedViewSetMixin, log_action
from apps.audit.models import AuditLog
from apps.core.permissions import IsAdmin, IsStaff
from apps.core.schema import crud_schema

from .authentication import CookieJWTAuthentication, enforce_csrf
from .cookies import clear_auth_cookies, set_auth_cookies, set_token_cookies
from .models import User
from .serializers import (
    ChangePasswordSerializer,
    DoctorListSerializer,
    LoginSerializer,
    MeSerializer,
    StaffCreatedSerializer,
    StaffSerializer,
)

DetailSerializer = inline_serializer("Detail", {"detail": serializers.CharField()})
ErrorSerializer = inline_serializer(
    "Error", {"detail": serializers.CharField(), "errors": serializers.DictField(child=serializers.ListField())}
)


def blacklist_all_tokens(user: User) -> None:
    """Invalidate every refresh token the user holds (log out all sessions)."""
    for token in OutstandingToken.objects.filter(user=user):
        BlacklistedToken.objects.get_or_create(token=token)


class PublicAuthView(APIView):
    """Auth endpoints that must work without a (valid) access cookie.

    No authentication classes, so a stale access cookie can't cause a 401 here; CSRF is checked
    explicitly instead.
    """

    authentication_classes: list[type] = []
    permission_classes = [AllowAny]

    def get_authenticate_header(self, request: Request) -> str:
        return 'Cookie realm="api"'  # makes AuthenticationFailed a 401, not 403


@extend_schema(tags=["Auth"])
class CsrfView(PublicAuthView):
    """Sets the csrftoken cookie. Call once when the frontend starts."""

    @extend_schema(
        summary="Get a CSRF cookie",
        responses=inline_serializer("CsrfToken", {"csrfToken": serializers.CharField()}),
    )
    @method_decorator(ensure_csrf_cookie)
    def get(self, request: Request) -> Response:
        """Returns the token too, though the frontend should read it from the cookie."""
        return Response({"csrfToken": get_token(request._request)})


@extend_schema(tags=["Auth"])
class LoginView(PublicAuthView):
    """Log in with username or email. Sets the access and refresh cookies."""

    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"

    @extend_schema(
        summary="Log in (sets httpOnly cookies)",
        request=LoginSerializer,
        responses={200: MeSerializer, 401: ErrorSerializer, 429: ErrorSerializer},
    )
    def post(self, request: Request) -> Response:
        """Validate credentials, set cookies, log LOGIN, return the /me payload."""
        enforce_csrf(request)
        serializer = LoginSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user: User = serializer.validated_data["user"]
        refresh = RefreshToken.for_user(user)
        update_last_login(None, user)
        response = Response(MeSerializer(user).data)
        set_auth_cookies(response, refresh)
        log_action(request, AuditLog.Action.LOGIN, instance=user, user=user)
        return response


@extend_schema(tags=["Auth"])
class RefreshView(PublicAuthView):
    """Rotate the refresh cookie and issue a new access cookie."""

    @extend_schema(summary="Refresh tokens (rotates refresh cookie)", request=None,
                   responses={200: DetailSerializer, 401: ErrorSerializer})
    def post(self, request: Request) -> Response:
        """Reads the refresh cookie; the old refresh token is blacklisted after rotation."""
        enforce_csrf(request)
        raw = request.COOKIES.get(settings.AUTH_COOKIE_REFRESH)
        if not raw:
            raise exceptions.NotAuthenticated("No refresh token. Please log in.")
        serializer = TokenRefreshSerializer(data={"refresh": raw})
        try:
            serializer.is_valid(raise_exception=True)
        except (TokenError, exceptions.AuthenticationFailed):
            response = Response({"detail": "Session expired. Please log in again.", "errors": {}},
                                status=status.HTTP_401_UNAUTHORIZED)
            clear_auth_cookies(response)
            return response
        data = serializer.validated_data
        response = Response({"detail": "Tokens refreshed."})
        set_token_cookies(response, data["access"], data["refresh"])
        return response


@extend_schema(tags=["Auth"])
class LogoutView(PublicAuthView):
    """Blacklist the refresh token and clear cookies. Works even if the access token expired."""

    @extend_schema(summary="Log out (clears cookies)", request=None, responses={200: DetailSerializer})
    def post(self, request: Request) -> Response:
        """Always succeeds; logs LOGOUT when the user can be identified."""
        enforce_csrf(request)
        user: User | None = None
        raw = request.COOKIES.get(settings.AUTH_COOKIE_REFRESH)
        if raw:
            try:
                token = RefreshToken(raw)  # type: ignore[arg-type]
                user = User.objects.filter(pk=token[jwt_settings.USER_ID_CLAIM]).first()
                token.blacklist()
            except TokenError:
                pass
        if user is None:
            try:
                result = CookieJWTAuthentication().authenticate(request)
                user = result[0] if result else None
            except exceptions.APIException:
                user = None
        response = Response({"detail": "Logged out."})
        clear_auth_cookies(response)
        if user is not None:
            log_action(request, AuditLog.Action.LOGOUT, instance=user, user=user)
        return response


@extend_schema(tags=["Auth"])
class MeView(APIView):
    """The logged-in user."""

    permission_classes = [IsAuthenticated]

    @extend_schema(summary="Current user", responses={200: MeSerializer, 401: ErrorSerializer})
    def get(self, request: Request) -> Response:
        """Role, profile and patient_id of the user owning the access cookie."""
        return Response(MeSerializer(request.user).data)


@extend_schema(tags=["Auth"])
class ChangePasswordView(APIView):
    """Change own password; logs out other sessions and issues fresh cookies."""

    permission_classes = [IsAuthenticated]

    @extend_schema(summary="Change password", request=ChangePasswordSerializer,
                   responses={200: MeSerializer, 400: ErrorSerializer})
    def post(self, request: Request) -> Response:
        """Validates the old password and Django's password rules, then clears must_change_password."""
        serializer = ChangePasswordSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user: User = request.user  # type: ignore[assignment]
        user.set_password(serializer.validated_data["new_password"])
        user.must_change_password = False
        user.save(update_fields=["password", "must_change_password"])
        blacklist_all_tokens(user)
        response = Response(MeSerializer(user).data)
        set_auth_cookies(response, RefreshToken.for_user(user))
        log_action(request, AuditLog.Action.UPDATE, instance=user, details={"event": "password_changed"})
        return response


@crud_schema("Staff", "staff member", "staff members")
class StaffViewSet(AuditedViewSetMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin,
                   mixins.CreateModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet[User]):
    """Admin only: doctors and receptionists. Deactivate instead of delete."""

    serializer_class = StaffSerializer
    permission_classes = [IsAdmin]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ["role", "is_active"]
    search_fields = ["username", "first_name", "last_name", "email", "phone"]
    ordering_fields = ["first_name", "last_name", "date_joined"]
    ordering = ["first_name", "last_name"]

    def get_queryset(self) -> QuerySet[User]:
        return User.objects.filter(role__in=[User.Role.DOCTOR, User.Role.RECEPTIONIST]).select_related(
            "doctor_profile"
        )

    @extend_schema(tags=["Staff"], summary="Create a staff member",
                   responses={201: StaffCreatedSerializer, 400: ErrorSerializer})
    def create(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Returns `temporary_password` once; the user must change it at first login."""
        return super().create(request, *args, **kwargs)

    @extend_schema(tags=["Staff"], summary="Deactivate a staff member", request=None,
                   responses={200: StaffSerializer})
    @action(detail=True, methods=["post"])
    def deactivate(self, request: Request, pk: str | None = None) -> Response:
        """Blocks login immediately (also invalidates their refresh tokens)."""
        user = self.get_object()
        user.is_active = False
        user.save(update_fields=["is_active"])
        blacklist_all_tokens(user)
        log_action(request, AuditLog.Action.UPDATE, instance=user, details={"fields": ["is_active"]})
        return Response(StaffSerializer(user).data)

    @extend_schema(tags=["Staff"], summary="Reactivate a staff member", request=None,
                   responses={200: StaffSerializer})
    @action(detail=True, methods=["post"])
    def activate(self, request: Request, pk: str | None = None) -> Response:
        """Allows the user to log in again."""
        user = self.get_object()
        user.is_active = True
        user.save(update_fields=["is_active"])
        log_action(request, AuditLog.Action.UPDATE, instance=user, details={"fields": ["is_active"]})
        return Response(StaffSerializer(user).data)


@crud_schema("Appointments", "doctor", "doctors", list=extend_schema(tags=["Appointments"], summary="List doctors"),
             retrieve=extend_schema(tags=["Appointments"], summary="Get one doctor"))
class DoctorViewSet(viewsets.ReadOnlyModelViewSet[User]):
    """Active doctors with profile and schedule, for booking appointments. Any staff member."""

    serializer_class = DoctorListSerializer
    permission_classes = [IsStaff]
    pagination_class = None
    search_fields = ["first_name", "last_name"]
    ordering = ["first_name"]

    def get_queryset(self) -> QuerySet[User]:
        return (
            User.objects.filter(role=User.Role.DOCTOR, is_active=True)
            .select_related("doctor_profile")
            .prefetch_related("schedules")
        )
