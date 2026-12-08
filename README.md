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
- WeasyPrint needs system libraries (Pango) for prescription PDFs and their tests. macOS: `brew install pango`. Windows: see the WeasyPrint docs.

## Setup

### 1. Database (once)
Run it as a PostgreSQL superuser, choosing the database password on the command line (it is never stored in the file):
```bash
psql -U postgres -v db_password='choose-a-password' -f backend/create_db.sql
```
It creates user `caseflow_user`, database `caseflow_db`, and the grants Django needs (including on schema `public`, required on PostgreSQL 15+).

### 2. Backend
```bash
cd backend
python3.13 -m venv .venv
source .venv/bin/activate          # macOS / Linux
# .venv\Scripts\Activate.ps1       # Windows PowerShell
pip install -r requirements.txt
```
Create `backend/.env` (never commit it) with your own secret key and the database password you chose above:
```
DJANGO_SECRET_KEY=a-long-random-string
DJANGO_DEBUG=True
DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1
DB_NAME=caseflow_db
DB_USER=caseflow_user
DB_PASSWORD=your-database-password
DB_HOST=localhost
DB_PORT=5432
CORS_ALLOWED_ORIGINS=http://localhost:3000
CSRF_TRUSTED_ORIGINS=http://localhost:3000
FRONTEND_URL=http://localhost:3000
TRUSTED_PROXY_COUNT=1
```
Then:
```bash
python manage.py migrate
python manage.py createsuperuser
```

### 3. Frontend
```bash
cd frontend
pnpm install
```
Create `frontend/.env.local`:
```
BACKEND_URL=http://localhost:8000
NEXT_PUBLIC_SITE_URL=http://localhost:3000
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
Password for every account: `Demo@1234`.

| Role | Username | Notes |
|---|---|---|
| Admin | `admin_demo` | also signs in to Django admin (`:8000/admin/`) |
| Doctor | `dr_mehta`, `dr_iyer` | |
| Receptionist | `reception` | |
| Patient | `PCT-<year>-0002` | portal, ready to use (e.g. `PCT-2026-0002`) |
| Patient | `PCT-<year>-0003` | asked to change the password at first login |

To create or reset these logins without touching any patient data (for example after changing a demo
password), run inside `backend/` with the venv active (works only with `DEBUG=True`):
```bash
python manage.py seed_demo --logins
```
Other seeded patients have no portal login until reception or admin uses **Create portal login**.
To try the forced password change for staff:
```bash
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
6. While an account still has a temporary password (`must_change_password`), Django answers `403` to
   everything except `auth/me/`, `auth/change-password/`, `auth/logout/` (and login/refresh).

### Patient portal logins
Registering a patient (`POST patients/`) also creates their portal account: the username is the
patient ID and the response carries `temp_password` **once** (only its hash is stored). Allergies can
be sent with that first request; afterwards only doctors change them. Reception or admin can issue a
new temporary password (not for archived patients). Apart from the two demo patient logins below, seeded patients have none until one is issued.

Every error has the shape `{"detail": "message", "errors": {"field": ["message"]}}`. Nested fields
use dotted paths, e.g. `chief_complaints.0.complaint`.

### Endpoints
R = read, W = create/update, — = no access. Lists are paginated (`?page=`, `?page_size=` up to 100).

| Endpoint | Doctor | Receptionist | Admin | Patient |
|---|---|---|---|---|
| `POST auth/login/`, `auth/logout/`, `auth/refresh/`, `GET auth/csrf/` | ✓ | ✓ | ✓ | ✓ |
| `GET auth/me/`, `POST auth/change-password/` | ✓ | ✓ | ✓ | ✓ |
| `patients/` (search `patient_id`, name, phone; filter `gender`, `blood_group`, `age_min/max`, `created_after/before`; order incl. `last_visit`; the admin's responses leave out `allergies`, `blood_group`, `has_allergy`, `last_visit`, and the admin lists active records or `?archived=true`) | RW | RW | RW | — |
| `DELETE patients/{id}/` (only without visits or documents, else 409; bookings and portal login go too), `POST patients/{id}/archive/`, `POST patients/{id}/restore/` | — | — | W | — |
| `GET patients/check-duplicate/?phone=&name=&dob=` | R | R | R | — |
| `GET patients/{id}/last-vitals/` | R | R | — | — |
| `POST patients/{id}/reset-portal-password/` | — | W | W | — |
| `GET patients/{id}/photo/` (the only way to read a photo) | R | R | R | own |
| `patients/{id}/allergies/` | RW | R | — | — |
| `patients/{id}/conditions/`, `surgeries/`, `family-history/`, `medications/`, `immunizations/` | RW | — | — | — |
| `patients/{id}/social-history/` (GET / PUT / PATCH) | RW | — | — | — |
| `visits/` (filter `patient`, `doctor`, `status`, `date_after/before`; PATCH saves nested sections) | RW | — | — | — |
| `POST patients/{id}/visits/start/` (today's draft for this patient and doctor, else a new one: 200 / 201) | W | — | — | — |
| `GET visits/drafts/` (the signed-in doctor's open drafts, with `steps_done`) | R | — | — | — |
| `visits/{id}/history/` (GET / PUT: the patient's past, family, social history and medications; PUT also snapshots it on the visit) | RW | — | — | — |
| `POST visits/{id}/complete/` (needs vitals, a chief complaint and a diagnosis, else 400 with `missing`; then read-only, edits return 409) | W | — | — | — |
| `visits/{id}/vitals/` (GET / PUT / PATCH) | RW | RW | — | — |
| `GET patients/{id}/visits/` (completed visits, newest first, compact) | R | — | — | — |
| `POST patients/{id}/visits/follow-up/` (draft follow-up of the latest completed visit, complaints marked Same: 200 / 201; 400 if none) | W | — | — | — |
| `GET visits/compare/?a=&b=` (both visits and the differences, older first; 400 if different patients) | R | — | — | — |
| `GET patients/{id}/vitals-history/` (BP, pulse, weight, BMI, SpO₂ over time) | R | R | — | — |
| `prescriptions/` (items nested) | RW | — | — | — |
| `prescription-templates/` (own only) | RW | — | — | — |
| `GET prescriptions/{id}/pdf/` (A4 PDF; each request is audited as an export; patients only for completed visits) | R | — | — | own |
| `POST prescriptions/{id}/apply-template/` (adds the template's medicines not already there) | W | — | — | — |
| `GET verify/{token}/` (QR check: valid, clinic, date, patient initials, doctor; nothing medical) | public | public | public | public |
| `drugs/` (search `name`) | R | R | RW | — |
| `documents/` (multipart; pdf/jpg/jpeg/png/webp, max 10 MB), `documents/{id}/download/`, `documents/{id}/thumbnail/` (images) | RW | RW | — | — |
| `appointments/` (filter `date`, `date_after/before`, `doctor`, `status`, `patient`; no delete; status changes follow the transition map) | RW | RW | RW | — |
| `GET appointments/slots/?doctor=&date=` (free slots: schedule minus bookings and past times) | R | R | R | — |
| `POST appointments/{id}/transition/` `{to}` (REQUESTED→CONFIRMED/CANCELLED, CONFIRMED→CHECKED_IN/CANCELLED/NO_SHOW, CHECKED_IN→IN_CONSULTATION/CANCELLED/NO_SHOW, IN_CONSULTATION→COMPLETED; check-in only on the day; IN_CONSULTATION and COMPLETED by the patient's doctor; else 400/403) | W | W | W | — |
| `POST appointments/walk-in/` (checked in now with the next token) | — | W | — | — |
| `GET queue/today/?doctor=` (booked, waiting, in consultation, done, with wait times; a doctor gets their own) | R | R | R | — |
| `portal/me/` (GET; PATCH phone, email, address, city, emergency contact) | — | — | — | own |
| `GET portal/visits/`, `portal/visits/{id}/` (completed only; no private notes or examination details), `GET portal/prescriptions/` | — | — | — | own |
| `portal/documents/` (list, upload, delete own uploads only), `documents/{id}/download/`, `thumbnail/` | — | — | — | own |
| `portal/appointments/` (list, request → REQUESTED), `POST portal/appointments/{id}/cancel/` (before check-in), `GET portal/doctors/`, `GET portal/slots/` | — | — | — | own |
| `doctors/` (active doctors with schedules, for booking) | R | R | R | — |
| `staff/` (doctors carry `doctor_profile` and `schedules`: weekly shifts, replaced as a whole, no overlaps), `staff/{id}/deactivate/`, `staff/{id}/activate/`, `POST staff/{id}/reset-password/` (temporary password, shown once), `DELETE staff/{id}/` (only accounts never used, else 409) | — | — | RW | — |
| `clinic-settings/` (GET / PUT / PATCH; `logo` upload is multipart, `null` removes it) | R | R | RW | R |
| `GET clinic-settings/logo/` (the logo image; `logo_url` points here) | R | R | R | R |
| `audit-logs/` (filter `user`, `username`, `patient`, `patient_code`, `action`, `date_after/before`) | — | — | R | — |
| `GET analytics/overview/?from=&to=` (default last 30 days, max 366: totals, visits per day new/follow-up, top 10 complaints and diagnoses, gender, age bands, per doctor; aggregates only; a doctor gets only their own) | R (own) | — | R | — |
| `GET search/?q=` (at least 2 characters, 5 per group: patients by ID/name/phone, visits by diagnosis for doctors only, today's and upcoming appointments) | R | R | R | — |
| `health/` | public | public | public | public |

`doctor_private_notes` is only ever returned to doctors. The admin manages accounts, patient details, appointments, settings and the audit log, but gets no medical data (403 on every medical endpoint).
The `seed_demo` admin is also a Django superuser, so Django admin (`:8000/admin/`) still shows everything: that is the technical back office, not a clinic role.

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
pnpm test:e2e         # Playwright smoke test per role (needs both servers and seed_demo data; PW_CHANNEL=chrome for installed Chrome)
```
- **Design reference:** http://localhost:3000/ui (development only; a 404 in production). Switch Light / Dark and check every block.
- **Theme:** all colours live in `src/app/globals.css` ("Sage and paper", light + dark). Use Tailwind classes such as `bg-primary`, `bg-paper`, `text-ink-heading`, `bg-alert`; never hard-code a colour. Flat colour and 1px borders only (no gradients, glows or glass).
- **Motion:** `src/lib/motion.ts` (tokens, variants, `useReducedMotionSafe()`). Heavy animation (GSAP, Lenis, `components/fx`) is for the public pages (landing, about, login) only.
- **Calling the API:** `import { api } from "@/lib/api"`, e.g. `api.get<Patient[]>("/api/patients/")`. It sends cookies and the CSRF header, refreshes an expired session once, and throws `ApiError { status, detail, errors }`.
- **Folders:** `components/ui` (shadcn, generated), `components/fx` (animated components adapted from open libraries; each file names its source), `components/app` (our own components).
- **Landing page:** sections live in `src/components/landing/` (copy in `content.ts`), about-page details in `src/content/about.ts` (team and college are placeholders to fill in). The 3D heart loads only on screens of 768px and up, after the page has loaded, and never with reduced motion.
- Route groups: `(marketing)` landing/about, `(auth)` login/change-password, `(app)` doctor/reception/admin, `(portal)` patient portal.
- **Signing in:** `src/proxy.ts` sends visitors without auth cookies to `/login?next=…`; the signed-in layouts then ask Django who the user is (`src/components/auth/session-guard.tsx`) and send the wrong role to `/403`. Client components use `useAuth()` for `{ user, role, logout }`.
- **Navigation:** sidebar items, page titles and the placeholder pages all come from `src/config/nav.ts`. A later screen is a new `page.tsx` at the same path (mark its nav item `built`).
- **Patient screens:** `src/components/patients/` is shared by reception, doctors and (read-only) admins; what each role sees comes from `src/lib/patients/access.ts`.
- **Case wizard:** `/doctor/visits/{id}` (`src/components/visits/`, reference data in `src/lib/visits/clinical.ts`). Start it from a patient's profile ("Start case") or resume from Drafts. Each step autosaves its own section 1.5 s after the last change (Ctrl+S saves now; Ctrl+→ / Ctrl+← change step). Voice dictation needs a browser with the Web Speech API (Chrome, Edge, Safari); elsewhere the mic button is hidden.
- **Visits and follow-ups:** a patient's **Visits** tab is a timeline; tick two visits to compare them. "Open record" shows the read-only case sheet, which prints cleanly (private notes are not printed). **Start follow-up** opens a five-step wizard (Vitals, Progress, Examination, Diagnosis, Review). The Overview tab charts blood pressure, weight and SpO₂.
- **Prescriptions:** built in the plan step of both wizards (catalogue search or free text, frequency and duration chips, templates, allergy name warnings). After completing a visit the PDF opens with Download and Print. The printed QR code opens `/verify/<token>`; set `FRONTEND_URL` in `backend/.env` to the address the app is reached at, otherwise it points to `localhost`.
- **Documents:** a patient's **Documents** tab takes drag-and-drop uploads (PDF/JPG/PNG/WEBP, 10 MB), with preview and delete. Logo and doctor signature on the PDF are uploaded in Django admin.
- **Appointments and queue:** reception's **Appointments** page has a day view (a column per doctor; dashed cells are free, click to book) and a week view, with portal requests listed under "To confirm". The **Queue** board (Booked → Waiting → In consultation → Done) refreshes every 15 s, takes walk-ins and vitals. Doctors use **Queue** → "Call next", which starts the consultation and opens the case.
- **Patient portal:** home with the next appointment and the last visit, visits, prescriptions (PDF), documents (upload your own), booking (doctor → day → time → reason, confirmed by the clinic) and profile. Another patient's records are always "not found".
- **Client IP:** `src/instrumentation.ts` removes any `X-Forwarded-For` sent by a client, so Django's audit log and login limit see the real address. Behind your own reverse proxy that sets the header, set `TRUST_FORWARDED_FOR=1`.

## Tests
```bash
cd backend && python manage.py test apps
```

## Database diagram
The models and their relations are listed in the Django admin and in Swagger at `/api/docs/`.

## Deployment
- Production: Next.js on Vercel, Django on Render (Docker, `render.yaml`, `backend/Dockerfile`), PostgreSQL and
  uploaded files on Supabase. Live at https://caseflow-health.vercel.app.
  `DJANGO_SETTINGS_MODULE=config.settings.prod python manage.py check --deploy` is clean.
