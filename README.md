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
- App: http://localhost:3000 (landing page). The backend check is on http://localhost:3000/about ("Live system check" should show "Backend: ok / DB: connected")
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

## API
Interactive docs: **http://localhost:8000/api/docs/** (Swagger UI; public only while `DEBUG=True`).
Raw OpenAPI schema: `/api/schema/`. In the browser the frontend always calls `/api/...` on
`localhost:3000`, and Next.js proxies it to Django, so the cookies stay first-party.

### Demo logins (after `python manage.py seed_demo`)
| Role | Username | Password |
|---|---|---|
| Admin | `admin_demo` | `Demo@1234` |
| Doctor | `dr_mehta`, `dr_iyer` | `Demo@1234` |
| Receptionist | `reception` | `Demo@1234` |

The demo data has no portal logins. To try the patient portal and the forced password change, create
two extra users (inside `backend/` with the venv active):
```bash
python manage.py shell -c "from apps.accounts.models import User; User.objects.create_user('patient_demo', password='Demo@1234', role='PATIENT', first_name='Asha')"
python manage.py shell -c "from apps.accounts.models import User; User.objects.create_user('newstaff_demo', password='Demo@1234', role='RECEPTIONIST', first_name='Neha', must_change_password=True)"
```

### How authentication works
1. `GET /api/auth/csrf/` sets the `csrftoken` cookie (readable by JavaScript).
2. `POST /api/auth/login/` with `{"username_or_email", "password"}` sets two **httpOnly** cookies:
   `access` (15 min) and `refresh` (7 days). Tokens never appear in JSON or in localStorage.
3. The browser sends the cookies automatically. Every POST/PUT/PATCH/DELETE must also send the
   header `X-CSRFToken: <value of the csrftoken cookie>`:
   ```ts
   const csrf = document.cookie.split("; ").find((c) => c.startsWith("csrftoken="))?.split("=")[1] ?? "";
   await fetch("/api/patients/", {
     method: "POST",
     credentials: "include",
     headers: { "Content-Type": "application/json", "X-CSRFToken": csrf },
     body: JSON.stringify(data),
   });
   ```
4. A `401` means the access token expired: call `POST /api/auth/refresh/` (rotates the refresh
   cookie) and retry once. If refresh also returns 401, send the user to the login page.
5. Login is limited to 5 attempts per minute per IP (`429` after that).

Every error has the shape `{"detail": "message", "errors": {"field": ["message"]}}`. Nested fields
use dotted paths, e.g. `chief_complaints.0.complaint`.

### Endpoints
R = read, W = create/update, — = no access. Lists are paginated (`?page=`, `?page_size=` up to 100).

| Endpoint | Doctor | Receptionist | Admin | Patient |
|---|---|---|---|---|
| `POST auth/login/`, `auth/logout/`, `auth/refresh/`, `GET auth/csrf/` | ✓ | ✓ | ✓ | ✓ |
| `GET auth/me/`, `POST auth/change-password/` | ✓ | ✓ | ✓ | ✓ |
| `patients/` (search `patient_id`, name, phone; filter `gender`, `blood_group`, `created_after/before`) | RW | RW | R | — |
| `patients/{id}/allergies/` | RW | R | R | — |
| `patients/{id}/conditions/`, `surgeries/`, `family-history/`, `medications/`, `immunizations/` | RW | — | R | — |
| `patients/{id}/social-history/` (GET / PUT / PATCH) | RW | — | R | — |
| `visits/` (filter `patient`, `doctor`, `status`, `date_after/before`; PATCH saves nested sections) | RW | — | R | — |
| `POST visits/{id}/complete/` (visit becomes read-only; edits then return 409) | W | — | — | — |
| `visits/{id}/vitals/` (GET / PUT / PATCH) | RW | RW | R | — |
| `prescriptions/` (items nested) | RW | — | R | — |
| `prescription-templates/` (own only) | RW | — | — | — |
| `drugs/` (search `name`) | R | R | RW | — |
| `documents/` (multipart; pdf/jpg/jpeg/png/webp, max 10 MB), `documents/{id}/download/` | RW | RW | RW | — |
| `appointments/` (filter `date`, `doctor`, `status`, `patient`; no delete, use status CANCELLED) | RW | RW | RW | — |
| `doctors/` (active doctors with schedules, for booking) | R | R | R | — |
| `staff/`, `staff/{id}/deactivate/`, `staff/{id}/activate/` | — | — | RW | — |
| `clinic-settings/` (GET / PUT / PATCH) | R | R | RW | R |
| `audit-logs/` (filter `user`, `patient`, `action`, `date_after/before`) | — | — | R | — |
| `health/` | public | public | public | public |

`doctor_private_notes` is only ever returned to doctors and admins.

### Appointment status → visit
- **CHECKED_IN**: a DRAFT visit is created (its id appears as `visit_id` on the appointment), so
  the receptionist can record vitals at `visits/{visit_id}/vitals/`. `started_at` stays empty.
- **IN_CONSULTATION**, or a doctor opening the draft: `started_at` is set (waiting time isn't counted).
- **CANCELLED / NO_SHOW**: the draft is deleted if it holds nothing but vitals.
- `visits/{id}/complete/` marks the visit and its appointment COMPLETED.

## Frontend
```bash
cd frontend
pnpm dev              # http://localhost:3000
pnpm lint             # ESLint (no `any` allowed)
pnpm typecheck        # next typegen + tsc --noEmit
pnpm format           # Prettier (with Tailwind class sorting); pnpm format:check to only verify
pnpm gen:api          # regenerate src/types/api.d.ts from the running Django (http://localhost:8000/api/schema/)
```
- **Design reference:** http://localhost:3000/ui (development only; a 404 in production). Switch Light / Dark and check every block.
- **Theme:** all colours live in `src/app/globals.css` ("Sage and paper", light + dark). Use Tailwind classes such as `bg-primary`, `bg-paper`, `text-ink-heading`, `bg-alert`; never hard-code a colour. Flat colour and 1px borders only (no gradients, glows or glass).
- **Motion:** `src/lib/motion.ts` (tokens, variants, `useReducedMotionSafe()`). Heavy animation (GSAP, Lenis, `components/fx`) is for the public pages (landing, about, login) only.
- **Calling the API:** `import { api } from "@/lib/api"`, e.g. `api.get<Patient[]>("/api/patients/")`. It sends cookies and the CSRF header, refreshes an expired session once, and throws `ApiError { status, detail, errors }`.
- **Folders:** `components/ui` (shadcn, generated), `components/fx` (animated components adapted from open libraries; each file names its source), `components/app` (our own components).
- **Landing page:** sections live in `src/components/landing/` (copy in `content.ts`), about-page details in `src/content/about.ts` (team and college are placeholders to fill in). The 3D heart loads only on screens of 768px and up, after the page has loaded, and never with reduced motion.
- Route groups: `(marketing)` landing/about, `(auth)` login/change-password, `(app)` doctor/reception/admin, `(portal)` patient portal.
- **Signing in:** `src/proxy.ts` sends visitors without auth cookies to `/login?next=…`; the signed-in layouts then ask Django who the user is (`src/components/auth/session-guard.tsx`) and send the wrong role to `/403`. Client components use `useAuth()` for `{ user, role, logout }`.
- **Navigation:** sidebar items, page titles and the placeholder pages all come from `src/config/nav.ts`. A later screen is a new `page.tsx` at the same path.
- **Client IP:** `src/instrumentation.ts` removes any `X-Forwarded-For` sent by a client, so Django's audit log and login limit see the real address. Behind your own reverse proxy that sets the header, set `TRUST_FORWARDED_FOR=1`.

## Tests
```bash
cd backend && python manage.py test apps
```

## Database diagram
See [backend/docs/erd.md](backend/docs/erd.md) (Mermaid, renders on GitHub).
