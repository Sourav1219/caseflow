"""Production settings (Render). Everything secret or host-specific comes from the environment.

Checked with `DJANGO_SETTINGS_MODULE=config.settings.prod python manage.py check --deploy`.
"""
from decouple import config
from django.utils.csp import CSP

from .base import *  # noqa: F401,F403
from .base import ALLOWED_HOSTS, DATABASE_URL, DATABASES, MIDDLEWARE, SPECTACULAR_SETTINGS, STORAGES

DEBUG = False

# The database connection is encrypted, never plain text, even on Render's private network where TLS
# is optional (audit D08). DATABASE_SSLMODE=disable only for a database on the same machine.
if DATABASE_URL:
    DATABASES["default"].setdefault("OPTIONS", {})["sslmode"] = config("DATABASE_SSLMODE", default="require")

# One cache for every gunicorn worker (the database), so the sign-in and sign-up limits count per
# address across the whole service, not per worker (audit D06). Its table is made at start-up
# (`createcachetable`, in the Dockerfile's command). It also keeps rendered prescription PDFs a day.
CACHES = {"default": {"BACKEND": "django.core.cache.backends.db.DatabaseCache", "LOCATION": "django_cache"}}

# Render tells the service its own public hostname; accept it without listing it by hand.
RENDER_EXTERNAL_HOSTNAME = config("RENDER_EXTERNAL_HOSTNAME", default="")
if RENDER_EXTERNAL_HOSTNAME:
    ALLOWED_HOSTS = [*ALLOWED_HOSTS, RENDER_EXTERNAL_HOSTNAME]
# ALLOWED_HOSTS, CSRF_TRUSTED_ORIGINS and CORS_ALLOWED_ORIGINS are read from the environment in base.py.

# HTTPS everywhere. Render terminates TLS and forwards X-Forwarded-Proto.
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_SSL_REDIRECT = config("DJANGO_SECURE_SSL_REDIRECT", default=True, cast=bool)
SECURE_REDIRECT_EXEMPT = [r"^api/health/$"]  # Render's health check calls plain HTTP
SECURE_HSTS_SECONDS = config("DJANGO_HSTS_SECONDS", default=60 * 60 * 24 * 365, cast=int)
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "same-origin"
SECURE_CROSS_ORIGIN_OPENER_POLICY = "same-origin"
X_FRAME_OPTIONS = "DENY"
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
AUTH_COOKIE_SECURE = True

# Static files: hashed, compressed and cached for a year by WhiteNoise.
STORAGES = {
    **STORAGES,
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"},
}

# Uploads (patient photos, documents, the clinic logo, signatures) in a private Supabase Storage bucket
# through its S3 protocol, because Render's free disk is wiped on every restart. Files are still only
# served through the permission-checked API endpoints (`.open()`), never by bucket URL. Without
# S3_BUCKET the uploads stay on the local disk.
S3_BUCKET = config("S3_BUCKET", default="")
if S3_BUCKET:
    STORAGES["default"] = {
        "BACKEND": "storages.backends.s3.S3Storage",
        "OPTIONS": {
            "bucket_name": S3_BUCKET,
            "endpoint_url": config("S3_ENDPOINT_URL"),  # https://<project>.storage.supabase.co/storage/v1/s3
            "region_name": config("S3_REGION"),
            "access_key": config("S3_ACCESS_KEY_ID"),
            "secret_key": config("S3_SECRET_ACCESS_KEY"),
            # Supabase's session-token sign-in: key id = project ref, secret = anon key, token = the
            # service_role key. Leave empty when using an access key pair made in the dashboard.
            "security_token": config("S3_SESSION_TOKEN", default="") or None,
            "default_acl": None,
            "querystring_auth": True,
            "file_overwrite": False,
            "addressing_style": "path",
            "signature_version": "s3v4",
        },
    }

# Content-Security-Policy (Django 6) for the pages Django itself renders: the admin (Unfold) and
# Swagger UI. The API's JSON responses carry it too, harmlessly. Unfold uses Alpine.js, which needs
# 'unsafe-eval', and both use inline scripts/styles; Swagger UI loads from jsDelivr.
MIDDLEWARE = [*MIDDLEWARE, "django.middleware.csp.ContentSecurityPolicyMiddleware"]
SECURE_CSP = {
    "default-src": [CSP.SELF],
    "script-src": [CSP.SELF, CSP.UNSAFE_INLINE, CSP.UNSAFE_EVAL, "https://cdn.jsdelivr.net"],
    "style-src": [CSP.SELF, CSP.UNSAFE_INLINE, "https://cdn.jsdelivr.net"],
    "font-src": [CSP.SELF, "data:"],
    "img-src": [CSP.SELF, "data:", "blob:", "https://cdn.jsdelivr.net"],
    "connect-src": [CSP.SELF],
    "object-src": [CSP.NONE],
    "base-uri": [CSP.SELF],
    "form-action": [CSP.SELF],
    "frame-ancestors": [CSP.NONE],
}

# API docs are public only in development; in production only admins can open them.
SPECTACULAR_SETTINGS = {**SPECTACULAR_SETTINGS, "SERVE_PERMISSIONS": ["apps.core.permissions.IsAdmin"]}

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "handlers": {"console": {"class": "logging.StreamHandler"}},
    "root": {"handlers": ["console"], "level": config("DJANGO_LOG_LEVEL", default="INFO")},
}
