# CaseFlow API for Render (or any Docker host). WeasyPrint needs Pango/HarfBuzz, which Render's
# native Python runtime doesn't ship, so the image installs them.
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    DJANGO_SETTINGS_MODULE=config.settings.prod

RUN apt-get update \
    && apt-get install -y --no-install-recommends libpango-1.0-0 libpangoft2-1.0-0 libharfbuzz-subset0 fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt
COPY . .

# collectstatic never connects to the database, but the settings need a key and a database address
# to load. Both are placeholders for this one step; the real ones come from the environment at run time.
RUN DJANGO_SECRET_KEY=build-only DATABASE_URL=postgres://build:build@localhost:5432/build \
    python manage.py collectstatic --noinput

RUN useradd --create-home caseflow && chown -R caseflow /app
USER caseflow

# Render sets $PORT. Migrations and the cache table are made on every start (both idempotent).
# SEED_DEMO=1 (demo deployments only): load the demo data when the database is empty, since Render's
# free plan has no shell to run seed_demo by hand. It does nothing once patients exist.
CMD python manage.py migrate --noinput && python manage.py createcachetable && \
    if [ "$SEED_DEMO" = "1" ]; then python manage.py seed_demo --demo-site --if-empty; fi && \
    gunicorn config.wsgi:application --bind 0.0.0.0:${PORT:-8000} --workers ${WEB_CONCURRENCY:-2} --timeout 60 --access-logfile -
