"""Base settings shared by dev and prod. Secrets are read from backend/.env."""
from datetime import timedelta
from pathlib import Path

import dj_database_url
from decouple import Csv, config

BASE_DIR = Path(__file__).resolve().parent.parent.parent

SECRET_KEY = config("DJANGO_SECRET_KEY")
DEBUG = config("DJANGO_DEBUG", default=False, cast=bool)
ALLOWED_HOSTS = config("DJANGO_ALLOWED_HOSTS", default="localhost,127.0.0.1", cast=Csv())

INSTALLED_APPS = [
    "unfold",  # must be before django.contrib.admin
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    # Third party
    "rest_framework",
    "rest_framework_simplejwt.token_blacklist",
    "corsheaders",
    "django_filters",
    "drf_spectacular",
    # Local
    "apps.core",
    "apps.accounts",
    "apps.clinic",
    "apps.patients",
    "apps.appointments",
    "apps.cases",
    "apps.prescriptions",
    "apps.documents",
    "apps.portal",
    "apps.audit",
    "apps.analytics",
    "apps.search",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",  # serves /static/ (admin, Swagger) under gunicorn
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

# DATABASE_URL (e.g. Render PostgreSQL's internal URL) wins; otherwise the DB_* values from .env.
DATABASE_URL = config("DATABASE_URL", default="")
if DATABASE_URL:
    DATABASES = {"default": dj_database_url.parse(DATABASE_URL, conn_max_age=600, conn_health_checks=True)}
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": config("DB_NAME", default="caseflow_db"),
            "USER": config("DB_USER", default="caseflow_user"),
            "PASSWORD": config("DB_PASSWORD"),
            "HOST": config("DB_HOST", default="localhost"),
            "PORT": config("DB_PORT", default="5432"),
        }
    }

AUTH_USER_MODEL = "accounts.User"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "en-in"
TIME_ZONE = "Asia/Kolkata"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
}
MEDIA_URL = "media/"
MEDIA_ROOT = BASE_DIR / "media"

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

REST_FRAMEWORK = {
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_AUTHENTICATION_CLASSES": ["apps.accounts.authentication.CookieJWTAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_PAGINATION_CLASS": "apps.core.pagination.CaseFlowPagination",
    "PAGE_SIZE": 20,
    "DEFAULT_FILTER_BACKENDS": [
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ],
    # password: change-password per user, so a stolen session can't guess the current password.
    "DEFAULT_THROTTLE_RATES": {"login": "5/min", "signup": "10/hour", "password": "5/min"},
    # How many proxies sit in front of Django and append to X-Forwarded-For (Next.js dev server = 1;
    # production behind Vercel + Render's load balancer = 2). Used for throttling and audit IPs.
    "NUM_PROXIES": config("TRUSTED_PROXY_COUNT", default=1, cast=int),
    "EXCEPTION_HANDLER": "apps.core.exceptions.custom_exception_handler",
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "TEST_REQUEST_DEFAULT_FORMAT": "json",
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=15),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=7),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "UPDATE_LAST_LOGIN": True,
    # Tokens carry a hash of the password, so changing or resetting it ends every other session at once
    # (not only when their 15-minute access cookie runs out; audit P-08).
    "CHECK_REVOKE_TOKEN": True,
}

# JWTs live in httpOnly cookies (never in localStorage). Both use path "/" so Next.js server code
# can see them on page routes too.
AUTH_COOKIE_ACCESS = "access"
AUTH_COOKIE_REFRESH = "refresh"
AUTH_COOKIE_SECURE = not DEBUG
AUTH_COOKIE_SAMESITE = "Lax"

# The frontend reads csrftoken from document.cookie and sends it back as X-CSRFToken.
CSRF_COOKIE_HTTPONLY = False
CSRF_COOKIE_SAMESITE = "Lax"

MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB per document

# Where the web app is reached from outside: the QR code on a prescription links here.
FRONTEND_URL = config("FRONTEND_URL", default="http://localhost:3000")


SPECTACULAR_SETTINGS = {
    "TITLE": "CaseFlow API",
    "DESCRIPTION": (
        "Patient case taking API.\n\n"
        "**Authentication**: call `GET /api/auth/csrf/`, then `POST /api/auth/login/`. The server sets "
        "httpOnly cookies `access` (15 min) and `refresh` (7 days); the browser sends them automatically. "
        "Every POST/PUT/PATCH/DELETE must include the header `X-CSRFToken` with the value of the "
        "`csrftoken` cookie (Swagger UI adds it for you)."
    ),
    "VERSION": "0.3.0",
    "SERVE_INCLUDE_SCHEMA": False,
    "COMPONENT_SPLIT_REQUEST": True,
    "SERVE_PERMISSIONS": ["rest_framework.permissions.AllowAny"],
    "SWAGGER_UI_SETTINGS": {"persistAuthorization": True, "withCredentials": True},
    # Several models have a "status"/"role" field with different choices; give each enum a clear name.
    "ENUM_NAME_OVERRIDES": {
        "UserRoleEnum": "apps.accounts.models.User.Role",
        "StaffRoleEnum": "apps.accounts.serializers.STAFF_ROLE_CHOICES",
        "AppointmentStatusEnum": "apps.appointments.models.Appointment.Status",
        "VisitStatusEnum": "apps.cases.models.Visit.Status",
        "ComplaintProgressStatusEnum": "apps.cases.models.ComplaintProgress.Status",
        "ConditionStatusEnum": "apps.patients.models.PastMedicalCondition.Status",
    },
    "TAGS": [
        {"name": "Auth", "description": "Login, logout, token refresh, current user"},
        {"name": "Patients", "description": "Patient demographics"},
        {"name": "Patient history", "description": "Allergies, conditions, surgeries, family/social history"},
        {"name": "Visits", "description": "Consultations and structured case taking"},
        {"name": "Prescriptions", "description": "Prescriptions and templates"},
        {"name": "Drugs", "description": "Drug catalogue"},
        {"name": "Documents", "description": "Uploaded reports and files"},
        {"name": "Appointments", "description": "Bookings, queue tokens, doctors"},
        {"name": "Staff", "description": "Doctor and receptionist accounts (admin)"},
        {"name": "Clinic", "description": "Clinic settings"},
        {"name": "Portal", "description": "The signed-in patient's own record"},
        {"name": "Audit", "description": "Audit trail (admin)"},
        {"name": "Analytics", "description": "Dashboard numbers (admin: clinic, doctor: own)"},
        {"name": "Search", "description": "Global search for the command palette (staff)"},
        {"name": "System", "description": "Health check"},
    ],
}

CORS_ALLOWED_ORIGINS = config("CORS_ALLOWED_ORIGINS", default="http://localhost:3000", cast=Csv())
CORS_ALLOW_CREDENTIALS = True
CSRF_TRUSTED_ORIGINS = config("CSRF_TRUSTED_ORIGINS", default="http://localhost:3000", cast=Csv())

UNFOLD = {
    "SITE_TITLE": "CaseFlow Admin",
    "SITE_HEADER": "CaseFlow Admin",
}
