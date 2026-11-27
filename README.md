# CaseFlow — Patient Case Taking Software

CaseFlow is a clinic web app for general-medicine patient case taking (structured history taking), visits and follow-ups, prescriptions, appointments and a patient portal. It is a college project with role-based access for admins, doctors, receptionists and patients.

## Tech stack
- Backend: Django 6 + Django REST Framework + PostgreSQL
- Frontend: Next.js 16 + Tailwind CSS + Motion

## Planned folders
- `backend/` — Django project
- `frontend/` — Next.js app

## Prerequisites
- Python 3.13
- Node.js 20+ and pnpm
- PostgreSQL 16+ (with `psql`)
- WeasyPrint needs system libraries (Pango). macOS: `brew install pango`. Windows: see the WeasyPrint docs. Not needed until PDFs are generated.

## Setup

### 1. Database (once)
Edit the password in `backend/create_db.sql`, then run it as a PostgreSQL superuser:
```bash
psql -U postgres -f backend/create_db.sql
```
It creates user `caseflow_user`, database `caseflow_db`, and the grants Django needs (including on schema `public`, required on PostgreSQL 15+).

### 2. Backend
```bash
cd backend
python3.13 -m venv .venv
source .venv/bin/activate          # macOS / Linux
# .venv\Scripts\Activate.ps1       # Windows PowerShell
pip install -r requirements.txt
cp .env.example .env               # Windows: Copy-Item .env.example .env
```
Edit `backend/.env`: set `DJANGO_SECRET_KEY` and `DB_PASSWORD` (same password as in `create_db.sql`). Then:
```bash
python manage.py migrate
python manage.py createsuperuser
```

### 3. Frontend
```bash
cd frontend
pnpm install
cp .env.local.example .env.local   # Windows: Copy-Item .env.local.example .env.local
```

## Run
Two terminals:
```bash
# backend (venv active)           -> http://localhost:8000
cd backend && python manage.py runserver

# frontend                        -> http://localhost:3000
cd frontend && pnpm dev
```
- App: http://localhost:3000 (should show "Backend: ok / DB: connected")
- Django admin: http://localhost:8000/admin/ (log in with the superuser)
- Health check: http://localhost:8000/api/health/

## Creating a superuser
`python manage.py createsuperuser` (inside `backend/` with the venv active). Superusers are given the ADMIN role automatically.

## Demo data
With the venv active, inside `backend/`:
```bash
python manage.py seed_demo          # first time
python manage.py seed_demo --reset  # wipe clinical data + demo users, then reseed (DEBUG only)
```
It creates 2 doctors, a receptionist, a demo admin, clinic settings, 80 drugs, 30 patients with
histories, 60 past visits and today's appointments. Every demo login uses the password `Demo@1234`
(the usernames are printed at the end). `--reset` never deletes your own superuser.

## Tests
```bash
cd backend && python manage.py test apps
```

## Database diagram
See [backend/docs/erd.md](backend/docs/erd.md) (Mermaid, renders on GitHub).
