# CaseFlow — viva notes

CaseFlow is a clinic web app for general-medicine **patient case taking**: structured history,
visits and follow-ups, prescriptions with a QR check, appointments and a queue, and a patient portal.
Django is the backend (models, Django REST Framework API, Django admin); Next.js is the frontend.

## Architecture

```mermaid
flowchart LR
    subgraph Browser
        UI["Next.js pages<br/>React 19 · Tailwind · shadcn/ui<br/>React Query · motion"]
    end

    subgraph Vercel["Vercel (frontend)"]
        NEXT["Next.js 16 server<br/>proxy.ts: cookie check<br/>server layouts: role gates<br/>rewrite /api/* → Django"]
    end

    subgraph Render["Render (backend)"]
        GUNI["gunicorn + WhiteNoise"]
        DJ["Django 6 + DRF<br/>JWT in httpOnly cookies · CSRF<br/>role permissions on every request<br/>audit log · WeasyPrint PDFs"]
        ADMIN["Django admin (Unfold)<br/>Swagger /api/docs/"]
        MEDIA[("media/<br/>photos · documents · logo")]
    end

    DB[("PostgreSQL 16")]

    UI -- "same origin: /api/..." --> NEXT
    NEXT -- "HTTPS rewrite (server side)" --> GUNI
    GUNI --> DJ
    GUNI --> ADMIN
    DJ --> DB
    DJ --> MEDIA
```

- The browser only ever calls `/api/...` on the Next.js origin; Next.js forwards it to Django, so the
  JWT cookies are first-party and never readable by JavaScript.
- **Every permission is enforced in Django** (`apps/core/permissions.py`); the frontend only hides
  buttons. Four roles: ADMIN, DOCTOR, RECEPTIONIST, PATIENT.
- The admin runs the clinic (staff, patient details, settings, analytics, audit log) but sees **no
  medical data**; receptionists see demographics, vitals and the allergy alert, never clinical notes;
  patients see only their own records (anyone else's are 404).
- Apps: `accounts`, `patients`, `cases` (visits and the case wizard), `prescriptions`, `documents`,
  `appointments`, `clinic`, `portal`, `audit`, `analytics`, `search`, `core`.

**ER diagram:** [`backend/docs/erd.md`](../backend/docs/erd.md) (Mermaid; GitHub renders it).

## Demo logins

Load the demo data once with `python manage.py seed_demo` (locally; the Render deployment loads it by itself, see `docs/DEPLOY.md`). Every password is **`Demo@1234`**.

| Role | Username | Lands on |
|---|---|---|
| Admin | `admin_demo` (also Django admin at `:8000/admin/`) | `/admin` |
| Doctor | `dr_mehta`, `dr_iyer` | `/doctor` |
| Receptionist | `reception` | `/reception` |
| Patient | `PCT-2026-0002` | `/portal` |
| Patient (must change password) | `PCT-2026-0003` | `/change-password` |

Start both servers first: `cd backend && python manage.py runserver` and `cd frontend && pnpm dev`,
then open http://localhost:3000. Use two browser profiles (or one private window) so two roles can
be signed in at once.

## 10-minute demo script

| Time | Who | What to show | What to say |
|---|---|---|---|
| 0:00 | Public | **Landing page** `/`: hero with the 3D heart, how-it-works timeline, features; toggle dark mode (circular reveal). | Public pages carry the heavy animation; inside the app motion is subtle and respects reduced motion. |
| 1:00 | Reception | Log in as `reception`. Dashboard: today's queue figures, upcoming appointments. **Register a patient** (live duplicate warning, photo resize) → patient ID and one-time portal password + printable slip. | Patient ID `PCT-YYYY-NNNN` comes from the backend; the temporary password is shown once, only its hash is stored. |
| 2:00 | Reception | **Appointments** → book a free slot for the new patient with Dr. Mehta (today). Open **Queue** → check the patient in → record vitals. | Slots = the doctor's weekly schedule minus bookings; status changes follow a transition map enforced in Django. |
| 3:00 | Doctor | Log in as `dr_mehta`. **Ctrl K** → type the patient's name → **Start case** (Ctrl ↵). Walk the 8-step wizard: vitals (BMI), complaints, present illness with the body map, history, review of systems, examination, diagnosis and plan. | Autosave per section (debounced, retries, offline chip). Completion needs vitals, a chief complaint and a diagnosis (Django returns 400 with `missing`). |
| 5:00 | Doctor | In the plan step add medicines from a template → **Complete** → **Prescription ready**: open the **PDF**; scan the QR on a phone → `/verify/...`. | WeasyPrint renders the A4 PDF; the QR only signs the prescription id, and the verify page shows nothing medical. Every PDF download is audited as an export. |
| 6:00 | Patient | Log in as the patient (`PCT-2026-0002`). Portal: home, visits, **prescriptions** (download), documents, **book an appointment**. | Portal queries start from the signed-in patient's own row, so other patients' records are 404, and private notes never leave the server. |
| 7:00 | Admin | Log in as `admin_demo`. **Dashboard analytics**: KPI counters, period picker (7/30/90 days, custom), visits per day (new vs follow-up), top complaints/diagnoses, gender, age bands, per doctor. | One endpoint, a fixed number of ORM aggregation queries (a test asserts the count does not grow with data). Aggregates only. |
| 8:00 | Admin | **Audit log**: filter by user / patient / action / date, expand a row for its JSON. **Staff**: add a receptionist (temporary password), the doctor schedule editor. **Patients**: archive vs safe delete. | Accounts that were used are deactivated, never deleted, so the audit trail keeps who did what. Medical records can only be archived. |
| 9:00 | Dev | **Swagger** http://localhost:8000/api/docs/ (grouped endpoints, cookie auth). Then run the permission tests (below). | 197 backend tests; one Playwright smoke test per role. |

### Running the tests live

```bash
# Backend: the permission tests (roles, admin privacy, portal isolation, search/analytics rules)
cd backend && source .venv/bin/activate
python manage.py test apps.core apps.patients.tests_admin apps.patients.tests_api apps.portal apps.search apps.analytics

# Everything
python manage.py test

# Frontend smoke tests (both servers running, demo data loaded; sign-ins are limited to 5 a minute)
cd frontend && pnpm test:e2e            # PW_CHANNEL=chrome to use the installed Chrome browser
```

## Likely questions

- **Why cookies and not localStorage for the JWT?** httpOnly cookies can't be read by injected
  scripts; CSRF is handled with Django's token (`X-CSRFToken`) and SameSite=Lax.
- **How do you stop a patient seeing someone else's record?** Portal querysets are built from the
  signed-in patient's own Patient row, so other records don't exist for them (404, not 403).
- **What if someone calls the API directly as admin?** Medical endpoints answer 403 and patient
  responses drop allergies, blood group and visit dates: the rule lives in Django, not the UI.
- **Why archive instead of delete?** Indian rules ask clinics to keep medical records for at least
  three years; only records without visits or documents (e.g. duplicates) can be deleted.
- **How is the analytics endpoint efficient?** `annotate`/`aggregate` with `Count(filter=...)`,
  `TruncDate` and `Avg` of `completed_at - started_at`; about a dozen queries whatever the data size.
- **Deployment?** See [`docs/DEPLOY.md`](DEPLOY.md): Render (Docker, PostgreSQL) + Vercel; the free
  disk is temporary, so uploads need a persistent disk or object storage.
