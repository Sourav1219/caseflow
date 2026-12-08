# CaseFlow Site Audit — OpenAI Codex

**Audited on 30 November 2026**

This audit covered the working tree at the time, including the uncommitted Phase 12 and analytics work. Testing used a temporary copy, a separate PostgreSQL database, and synthetic patient records. The repository and Git index matched their starting state after the audit.

**The biggest findings are a production build blocker, publicly documented demo credentials that can create a production superuser, and a confirmed case-wizard bug that silently overwrites a doctor’s latest edit.**

## Release blockers and data integrity

| Priority | Finding |
| --- | --- |
| **Critical** | **The backend image’s `collectstatic` step fails in a clean build context.** The Dockerfile supplies a build-time secret key, but Django also requires `DB_PASSWORD` when `DATABASE_URL` is absent. The build context excludes `.env`. Running the exact management command under those conditions reproduced the failure. [Dockerfile](../backend/Dockerfile#L19) · [Django settings](../backend/config/settings/base.py#L75) · [Render Docker docs](https://render.com/docs/docker#environment-variable-translation) |
| **Critical** | **The deployment guide can create a public-password superuser.** It instructs operators to run `seed_demo` on Render. The normal seed command can run with `DEBUG=False` on an empty database and creates a Django superuser with the documented demo password. The debug restrictions apply to `--reset` and `--logins`. [Deployment guide](DEPLOY.md#L46) · [Seed command](../backend/apps/core/management/commands/seed_demo.py#L136) · [Superuser creation](../backend/apps/core/management/commands/seed_demo.py#L244) |
| **High** | **Autosave can overwrite the latest clinical edit.** In the browser, a simulated failed diagnosis save was followed by a correction and another save. The wizard sent the correction, then replayed the older value. The database ended up with the older diagnosis while the UI displayed **Saved**. [Autosave](../frontend/src/components/visits/autosave.tsx#L93) |
| **High** | **The completed-visit lock has a concurrency gap.** Source review shows that editing checks the visit status before saving, and the serializer writes the entire visit row. An overlapping edit and completion can therefore write stale status or timestamps. [Visit views](../backend/apps/cases/views.py#L89) · [Visit serializer](../backend/apps/cases/serializers.py#L314) |
| **High** | **A patient can qualify for permanent deletion while still having medical history.** The deletion guard checks visits and documents. A patient with allergies, conditions, or other history alone can still qualify, and those history rows are deleted with the patient. [Patient deletion](../backend/apps/patients/records.py#L29) |
| **High** | **The supplied hosting setup can lose uploaded files.** The blueprint uses Render’s free web service and local file storage. Photos, documents, logos, and signatures can disappear on restart, redeploy, or spin-down. The free PostgreSQL database also expires after 30 days. [Render blueprint](../render.yaml#L5) · [Render free-tier limits](https://render.com/docs/free#local-files-lost-on-redeploy) |

## Privacy, API, and usability findings

- **Clinic-admin responses include data beyond the stated role boundary.** The admin dashboard uses aggregate queue counts, but the API returns individual booking reasons, linked visit IDs, consultation timestamps, and whether vitals were recorded. Development mode also registers an unprotected media route alongside the permission-checked file endpoints. Both are visible in source. [Queue permissions](../backend/apps/appointments/views.py#L129) · [Queue response](../backend/apps/appointments/services.py#L179) · [Development URL configuration](../backend/config/urls.py#L30)
- **15 registered `.json` API aliases return HTTP 500.** Affected routes include visit comparison, drafts, history, vitals, patient photos, appointment slots, prescription PDFs, and document downloads and thumbnails. DRF passes a `format` argument that the custom handlers do not accept. The corresponding canonical URLs worked in the endpoint sweep. [Visit actions](../backend/apps/cases/views.py#L135) · [Document actions](../backend/apps/documents/views.py#L50)
- **Staff bookings and portal bookings enforce different scheduling rules.** Portal bookings check actual availability. Staff create and update check for an exact start-time conflict, so they can accept overlapping time ranges or bookings outside the schedule. The clinic admin has API access to appointments but no appointments screen. Staff rescheduling is also API-only. [Staff booking validation](../backend/apps/appointments/serializers.py#L43) · [Portal booking validation](../backend/apps/portal/serializers.py#L219) · [Navigation](../frontend/src/config/nav.ts#L79)
- **The health check reports success during a database outage.** With a simulated database connection failure, `/api/health/` returned HTTP `200` with `status: "ok"` and `db: false`. Render uses that route as its health check. [Health view](../backend/apps/core/views.py#L22) · [Render blueprint](../render.yaml#L18)
- **File lifecycle and historical exports have gaps.** Replacing an uploaded document left the old file in storage. The portal lists every document attached to the patient, with no staff-only sharing state. Completed prescription PDFs are rendered using current patient allergies, clinic details, and signatures, so a later download can differ from the original. [Document serializer](../backend/apps/documents/serializers.py#L39) · [Portal documents](../backend/apps/portal/views.py#L120) · [Prescription rendering](../backend/apps/prescriptions/pdf.py#L62)
- **There are measurable mobile and accessibility defects.** At 360 px, both appointment boards overflowed the viewport by 132 px when pending requests were present. The admin and doctor dashboards overflowed by 49 px. Automated accessibility checks also flagged the account menu’s visible label, skipped heading levels in registration, and invalid definition-list markup on the portal home. [Appointment board](../frontend/src/components/appointments/appointments-board.tsx#L149) · [Account menu](../frontend/src/components/shell/user-menu.tsx#L27) · [Portal home](../frontend/src/components/portal/portal-home.tsx#L149)
- **Analytics labels depend on PostgreSQL collation.** The same complaint counted correctly on both databases, but its display label changed from `Fever` to `fever` under `C` collation. That caused one test failure. The About page still contains team and college placeholders, and the notifications bell opens a placeholder panel. [Analytics aggregation](../backend/apps/analytics/services.py#L56) · [About content](../frontend/src/content/about.ts#L10) · [Notifications](../frontend/src/components/shell/notifications.tsx#L9)

## How the site is built

**Next.js renders the pages and handles navigation. Django owns authentication, permissions, business rules, and storage.** Browser calls to `/api/` are rewritten to Django. Django issues HTTP-only JWT cookies and checks CSRF on writes. Next’s protected layouts call Django’s `/api/auth/me/` before rendering. Django REST Framework handles APIs, PostgreSQL holds the records, and the Unfold Django admin has its own login and permissions. [Next configuration](../frontend/next.config.ts#L27) · [Session checks](../frontend/src/lib/auth/session.ts#L21) · [Django URLs](../backend/config/urls.py#L8)

| Site area | What was checked |
| --- | --- |
| **Public and authentication** | Landing page and section anchors, About, login, password change, shared staff profile, 403 and 404 screens, valid and invalid prescription verification, and site icons and share images. |
| **Clinic admin** | Dashboard and analytics, staff, clinic settings, audit log, patient registration, active and archived patient lists, profiles, and editing. |
| **Doctor** | Dashboard, queue, appointments, drafts, patient registration and editing, profile tabs, visit comparison, all eight full-wizard screens, the short follow-up entry, and completed records. |
| **Reception** | Dashboard, day and week appointment entry points, queue, patient list, registration, profiles, and editing. |
| **Patient portal** | Home, booking, appointments, visits, prescriptions, documents, and profile. Browser testing included completing a booking, downloading a real PDF, and verifying that the patient photo decoded. |
| **Developer and technical interfaces** | `/ui` and the three analytics lab pages, Swagger and its schema, and the Django admin’s generated model pages and links. The UI lab routes returned 404 in the production build as intended. |

The main clinical flow is **appointment → check-in → draft visit → vitals and case-taking → completion → patient portal**. Check-in creates the draft and starts the wait timer. A doctor records the case and completes it once the required fields exist. The patient portal then shows the completed visit and its prescription using separate patient-scoped queries. [Appointment services](../backend/apps/appointments/services.py#L83) · [Visit services](../backend/apps/cases/services.py#L86) · [Portal views](../backend/apps/portal/views.py#L43)

### API inventory

All paths below are under `/api/`. Collections, detail routes, and actions were checked with their registered methods.

| Area | Routes covered |
| --- | --- |
| **System and authentication** | `health/`, `schema/`, `docs/`, and `auth/` actions for CSRF, login, refresh, logout, current user, and password change. |
| **Staff and doctors** | Staff list, create, detail, update and delete, activate, deactivate, reset password, and doctor list and detail. |
| **Patients** | Collection and detail, duplicate lookup, archive and restore, portal-password reset, photo, latest vitals and vitals history, visit timeline, and start and follow-up actions. Also covered nested allergies, conditions, surgeries, family history, medications, immunizations, and social history. |
| **Visits** | Collection and detail, drafts, compare, complete, history, and vitals. |
| **Prescriptions and files** | Drug catalogue, prescriptions, prescription templates, apply-template, PDFs, public verification, and document collection, detail, download, and thumbnail. |
| **Appointments and clinic** | Appointment collection and detail, slots, walk-in, transition, today’s queue, clinic settings and logo, audit list and detail, analytics overview, and search. |
| **Portal** | Profile, doctors, slots, visit list and detail, prescriptions, document list and upload, document deletion, download and thumbnail, and appointment list, request, and cancel. |

## Verification results

- **Coverage** included 43 Next.js page patterns, 408 observed web link targets across the local builds and role sessions, 1,855 Django admin URL checks, 85 canonical API paths with 151 method/path entries, and 66 DRF format aliases. The observed product web links resolved. `/ui` contains seven illustrative `#` links.
- **Tests** included four passing Playwright role smoke tests. Django passed **198/198** with `en-US` ICU collation and **197/198** with `C` collation. The production frontend build, TypeScript, ESLint, formatting, schema validation, migration consistency, and Django’s deployment checks passed. The dependency scans reported zero known advisories.
- **Scope** covered local development and a locally served production frontend build, with browser checks at 360, 768, and 1280 px. The audit used representative records for dynamic links. Live Render/Vercel behavior, microphone dictation, physical printing, and WhatsApp delivery remain unverified.
