# CaseFlow pre-launch audit

**Audit window** 3–4 December 2026, Asia/Kolkata

**Scope** The local working copy, including pre-existing uncommitted changes. The audit used isolated PostgreSQL 18.7 databases and fictional records. No application source, project settings, migrations or fixtures were edited. No commit, push or deployment was made.

## 1. Summary

**Real-patient launch is blocked.** This review recorded **40 findings** across confirmed behavior and suspected code paths.

| Critical | High | Medium | Low |
|---:|---:|---:|---:|
| 5 | 12 | 14 | 9 |

Critical findings identify suspected exposure of patient data. High findings block core workflows or deployment, allow incorrect data to enter a clinical record, or weaken protections the app promises. “Observed” marks live local evidence. “Suspected (code reading)” marks source review, including cases with partial supporting observations. Provider limits were checked against primary documentation.

### Five launch priorities

1. Fix patient-data boundaries across duplicate lookup, archived records, shared-patient draft vitals, admin analytics and the development media routes (P-01–P-05).
2. Make Docker build without database secrets at image build time. Block ordinary demo seeding in clinical production and remove it from the release runbook (D01, D03).
3. Use durable PostgreSQL and private file storage. Require DB TLS and prove a joint backup restore before receiving patient data (D02, D08).
4. Preserve clinical edits and enforce numeric and appointment boundaries in both the browser and Django (VAL-01, VAL-02, VAL-04–VAL-06, P-10).
5. Establish the clinic’s approved privacy notice, consent records, retention and patient rights process, then validate the hosted cookie, IP, health and monitoring controls (D04–D07).

## 2. Findings

| ID | Severity | Area | Finding | Role(s) | Evidence, expected and actual | Cause | Suggested fix |
|---|---|---|---|---|---|---|---|
| P-01 | Critical | Permissions | Development serves the private media directory without authentication | Anonymous, all roles | Suspected (code reading). The debug URLconf mounts the entire filesystem media root as a static route, outside the JWT and object permission views. That contradicts the rule that patient photos and documents can be obtained only through checked endpoints. The shared doctor profile serializer also exposes a raw signature URL when a signature is present. Production disables the debug mount. | `backend/config/urls.py:30-33`, `backend/config/settings/base.py:105-112`, `backend/apps/documents/models.py:10-12`, `backend/apps/patients/serializers.py:44-48`, `backend/apps/accounts/serializers.py:41-47,341-350` | Remove the debug media mount and provide permission-checked routes for private assets. Keep the development backend restricted to fictional data. |
| P-02 | Critical | Permissions | Duplicate search reads patient records outside the doctor's care and outside the active register | Doctor, receptionist | Suspected (code reading). The normal duplicate-check endpoint is staff-readable. Its lookup uses the unscoped patient manager and serializes the matching record's ID, name, phone and DOB. A doctor should only receive identifying results for their own active patients. Archived records should stay hidden from reception. | `backend/apps/patients/views.py:82-87,239-245`, `backend/apps/patients/duplicates.py:20-39`, `backend/apps/patients/serializers.py:246-255` | Scope returned rows by role and archive state. Handle clinic-wide uniqueness separately with a generic conflict and front desk referral. |
| P-03 | Critical | Permissions | Archived patients remain in specialist API querysets | Doctor, receptionist | Suspected (code reading). Staff document list/detail/download/thumbnail and doctor prescription list/detail/PDF omit archive-state predicates. The staff appointments queryset omits the same predicate. Today's queue can still include an archived patient's checked-in, in-consultation or completed booking because archive cancels requested and confirmed bookings only. Archive should hide those rows from doctors and reception without deleting them. | `backend/apps/documents/views.py:39-42,53-66`, `backend/apps/prescriptions/views.py:71-77,108-116`, `backend/apps/appointments/views.py:51-55`, `backend/apps/appointments/services.py:158-173,194-203`, `backend/apps/patients/records.py:21-22,37-52` | Apply archive scope consistently to staff child querysets and queue input, with explicit admin access where intended. Test established clinical records across archive and restore. |
| P-04 | Critical | Permissions | Clinic analytics exposes clinical free text and permits single-visit cohorts | Admin | Suspected (code reading). The admin overview and dashboard accept arbitrary date ranges and include the original recorded complaint and diagnosis strings in rankings and linked counts. There is no minimum cohort. Admin analytics is specified, but an admin should not receive individual clinical text or a cohort narrow enough to link it to a booking. The matrix requests the overview with no clinical labels in the fixture and checks only status. | `backend/apps/analytics/views.py:13-34`, `backend/apps/analytics/serializers.py:15-30`, `backend/apps/analytics/services.py:58-69,76-95,299-307` | Give admins a separate operational response. If clinical aggregates are explicitly authorized, use approved categories and enforce minimum cohort and reporting periods. |
| P-05 | Critical | Permissions | Shared-patient vital summaries can include another doctor's draft | Doctor | Suspected (code reading). The patient last-vitals/history actions check access to the patient, then read vitals from every visit unconditionally. The trend includes the underlying visit ID. A colleague's completed visit is readable for shared patients and their draft should remain hidden. | `backend/apps/patients/views.py:217-223,252-259`, `backend/apps/cases/compare.py:114-125`, `backend/apps/cases/care.py:50-58` | Apply the visit visibility policy to both vitals queries for doctors. Preserve reception's approved vitals workflow. |
| P-06 | Low | Permissions | Audit details retain the private-note field name | Doctor, admin | Suspected (code reading). A normal visit update logs validated field names, and the admin audit serializer displays that JSON directly. `doctor_private_notes` can appear in the field-name list. The stored note text is excluded, but the brief excludes the field itself from audit entries. | `backend/apps/cases/views.py:90-93`, `backend/apps/audit/mixins.py:14-28,87-93`, `backend/apps/audit/serializers.py:19-23` | Replace clinical update details with approved audit categories and redact the field name from historical details served to admin. |
| P-07 | High | Permissions | HEAD on two visit sections falls into the write handler | Doctor, receptionist where authorized | Suspected (code reading). DRF binds HEAD to the GET action. Both history and vitals check only for a literal GET before branching into saves. Cookie authentication skips CSRF for safe verbs. A HEAD request should return no body and leave the section and audit trail untouched. Intentional verification of this behavior was outside the audit boundary. | `backend/apps/cases/views.py:176-191,197-214`, `backend/apps/accounts/authentication.py:25-36` | Branch on safe methods or define separate read/write handlers. Cover HEAD, audit writes and CSRF in regression tests. |
| P-08 | High | Permissions | Password change does not immediately revoke other access cookies | All account roles | Suspected (code reading). A normal password change issues fresh cookies and blacklists other refresh tokens. The signed access cookie from an existing session does not check the password version, so the old access authorization can last through the configured 15-minute lifetime. This contradicts the change-password endpoint's claim that other sessions end. | `backend/apps/accounts/views.py:292-311`, `backend/apps/accounts/tokens.py:7-10`, `backend/apps/accounts/authentication.py:46-56`, `backend/config/settings/base.py:136-142` | Enforce a password or session version on access tokens and test revocation of sessions on a second device. |
| P-09 | Medium | Permissions | Public registration reveals an existing clinic relationship | Anonymous | Suspected (code reading). Signup explicitly states when a mobile is already registered at the clinic or an email already belongs to an account. Unverified callers should not be able to distinguish existing patient registrations from other signup outcomes. Password login uses a common error. | `backend/apps/accounts/signup.py:58-73`, `backend/apps/accounts/serializers.py:24-37` | Verify ownership before revealing registration state and use a generic public outcome with neutral recovery guidance. |
| P-10 | High | Validation | The staff booking schema can mark a booking as a walk-in outside the receptionist action | Admin, doctor, receptionist | Suspected (code reading). Ordinary staff bookings accept writable `source`, and `WALK_IN` skips both the slot checks and the partial database uniqueness constraint. The `walk-in/` action is receptionist-only. A booking arriving through ordinary create or edit should not acquire the walk-in exception from caller-supplied metadata. | `backend/apps/appointments/views.py:44,57-60,120-131`, `backend/apps/appointments/serializers.py:45-49,104-122`, `backend/apps/appointments/models.py:77-83` | Make source server-assigned and reserve walk-ins for the dedicated action. Keep all non-walk-in booking operations subject to the same slot checks. |
| P-11 | Low | Links | Swagger UI returns 500 on an ordinary OPTIONS request | Anyone allowed to open dev Swagger | Observed. Send `OPTIONS /api/docs/` in the development Django client with `Accept: text/html`, no body. Expected a safe metadata response or 405. Anonymous and all four active roles received 500 with `TemplateDoesNotExist: No template names provided`. `GET` worked. | `backend/config/urls.py:22`, installed `drf_spectacular/views.py:122-149` (HTML renderer, template only supplied by GET), installed `rest_framework/views.py:532-539` (default OPTIONS response) | Answer OPTIONS with a renderer that can serialize metadata, or disable the unsupported method for the docs view. |
| P-12 | Low | Permissions | Temporary-password sessions can refresh their tokens | Temporary-password account | Observed. After ordinary temporary-password sign-in, `POST /api/auth/refresh/` with its refresh cookie, matching CSRF header, and `{}` returned 200. The spec lists me, change-password and logout as the only exceptions. Normal protected endpoints in the matrix returned 403 with the temporary session, so this did not produce application data access. | `backend/apps/accounts/views.py:56-65,205-228`, `backend/apps/accounts/authentication.py:46-56` | Apply the same rule to refresh or document this exception explicitly, including the 15-minute access-cookie expiry in the password-change flow. |
| VAL-01 | High | Validation | Shorter clinic hours leave existing doctor shifts bookable outside opening hours | Admin, reception, doctor, patient | On 3 Dec 2026, admin `PATCH /api/staff/2/` with `{"schedules":[{"weekday":4,"start_time":"09:00","end_time":"12:00"}]}` saved the Friday shift. Admin `PATCH /api/clinic-settings/` with `{"close_time":"10:00"}` returned 200 and the existing shift still ended at 12:00 in PostgreSQL. Reception then requested `GET /api/appointments/slots/?doctor=2&date=2026-12-04` and still saw ten available slots, the last 11:45–12:00. Expected either an actionable conflict or availability confined to the new hours. | `backend/apps/clinic/models.py:61`, `backend/apps/appointments/services.py:55`, `backend/apps/appointments/services.py:67` | Clinic validation checks the hours themselves, and slots are cut directly from shift bounds. Validate existing schedules when changing clinic hours and intersect clinic and shift windows when generating slots. |
| VAL-02 | High | Validation | Appointment duration can disagree with the available slot | Staff | Suspected (code reading). The staff booking screen selects an advertised start/end pair. Expected Django to require that same pair. The staff serializer accepts any later explicit end, and its slot test compares starts only. The database enforces single occupancy for equal start times, leaving interval overlap unprotected for differently sized or concurrent bookings. Normal 15-minute create and move were observed, with one successful request when two front-desk requests targeted the same start. | `backend/apps/appointments/serializers.py:43`, `backend/apps/appointments/serializers.py:95`, `backend/apps/appointments/serializers.py:121`, `backend/apps/appointments/services.py:81`, `backend/apps/appointments/models.py:74` | Make booked ends server-derived or validate the exact advertised interval, then serialize writes for the relevant doctor/day or add a database interval exclusion constraint. |
| VAL-03 | Medium | Validation | Staff registration rejects some people aged 120 | Admin, reception, doctor | On 3 Dec 2026, reception `POST /api/patients/` with `{"first_name":"Audit","last_name":"Testpatient","gender":"OTHER","date_of_birth":"1906-12-02","phone":"6012300002"}` returned 201. Django uses completed years, so this person is 120. Isolated Chrome at `/reception/new-patient` rejected the same date with “Check the year of birth (at most 120 years ago).” Expected both interfaces to accept age 120. | `frontend/src/lib/patients/form-schema.ts:11`, `frontend/src/lib/patients/form-schema.ts:20`, `backend/apps/patients/serializers.py:157`, `backend/apps/core/dates.py:7` | Use the same completed-years calculation for registration and sign-up, including leap-day treatment. |
| VAL-04 | High | Validation | Two open wizard tabs can overwrite unrelated changes within the same step | Doctor | In two isolated Chrome tabs at `/doctor/visits/2?step=1`, both initially showed saved pulse 81 and empty temperature. Set pulse 82 in tab 1 and temperature 37.4 in tab 2 shortly afterwards. Both PATCHes returned 200. The first stored pulse 82. The second sent its stale pulse 81 with temperature 37.4 and restored pulse 81. An API GET confirmed final pulse 81 and temperature 37.4. Expected both edits to survive. | `frontend/src/components/visits/steps/vitals-step.tsx:46`, `backend/apps/cases/serializers.py:385`, `backend/apps/cases/serializers.py:406` | Send a patch for the changed vital only, revalidate the merged vital set under the visit lock, and detect same-field conflicts where appropriate. |
| VAL-05 | High | Validation | Numeric handling can silently change chart values | Doctor | Doctor `PUT /api/visits/1/vitals/` with `{"pulse":72.5}` returned 400 on `pulse` and with `{"temperature_c":"37.22"}` returned 400 on `temperature_c`. In isolated Chrome at `/doctor/visits/2?step=1`, typing pulse 72.5 left that value in the input while the resulting `PATCH /api/visits/2/` returned 200 and stored 73. On `/doctor/visits/2?step=2`, entering duration 0 left 0 in the input and generated a 200 PATCH saving `duration_value:null` and empty unit. A direct API PATCH sending 0 with unit DAYS returned 400. Expected invalid values to stay visible with errors and save after correction. Missing client decimal-precision checks and prescription-duration coercion are suspected (code reading). | `frontend/src/lib/visits/clinical.ts:151`, `frontend/src/components/visits/steps/vitals-step.tsx:46`, `frontend/src/components/visits/steps/complaints-step.tsx:54`, `frontend/src/components/prescriptions/prescription-builder.tsx:86`, `backend/apps/cases/serializers.py:89`, `backend/apps/prescriptions/serializers.py:44` | Validate integer and decimal precision explicitly and prevent autosave from altering input. Attach messages to the affected fields. |
| VAL-06 | High | Validation | Invalid local edit can be dropped when leaving a wizard step, even just before completion | Doctor | In isolated Chrome, at `/doctor/visits/2?step=1` the doctor replaced the stored pulse 73 with 19. The field error appeared. Clicking Review still left Complete visit enabled and `GET /api/visits/2/` returned the saved value 73. Expected the unresolved value to keep the step dirty and block completion until corrected or explicitly discarded. The corresponding prescription and plan behavior is suspected (code reading). | `frontend/src/components/visits/steps/vitals-step.tsx:46`, `frontend/src/components/visits/steps/plan-step.tsx:80`, `frontend/src/components/prescriptions/prescription-builder.tsx:136`, `frontend/src/components/visits/visit-wizard.tsx:97`, `frontend/src/components/visits/visit-wizard.tsx:181`, `frontend/src/components/visits/steps/review-step.tsx:227` | Keep per-step validation and dirty state separate from network work. Block completion while invalid edits remain and make the affected fields reachable from review. |
| VAL-07 | Medium | Validation | Follow-up input uses today while a draft can have an earlier visit day | Doctor | Suspected (code reading). For a draft started yesterday, expected an entered follow-up date of today to be accepted consistently because it is after the visit date. The plan step uses clinic today plus one day. Django uses the draft’s `started_at` or `created_at`. | `frontend/src/components/visits/steps/plan-step.tsx:74`, `backend/apps/cases/serializers.py:367` | Derive the first available follow-up date and quick choices from the same clinic-local visit date on both sides. |
| VAL-08 | Medium | Validation | History date/year validation and error placement vary by editor | Doctor | Doctor `POST /api/patients/5/surgeries/` with `{"procedure":"Audit fictional","year":1980}` returned 400 on `year` (patient born 1990). `POST /api/patients/5/medications/` with `{"name":"Audit fictional","started_on":"1980-02-29"}` returned 400 on `started_on`. The profile dialog only checks years from 1900 through the browser’s current year and dates no later than today. The wizard has no patient-aware limits on its year inputs and submits them to autosave, whose error is presented generically. Expected both UI paths to highlight invalid history fields with the same rule. UI portions suspected (code reading). | `frontend/src/lib/patients/history-config.ts:56`, `frontend/src/lib/patients/history-config.ts:181`, `frontend/src/components/visits/steps/history-step.tsx:53`, `frontend/src/components/visits/steps/history-step.tsx:191`, `frontend/src/components/visits/autosave.tsx:58`, `backend/apps/patients/serializers.py:275` | Use the patient’s birth date and clinic date in both editors and send the nested server errors to the matching row. |
| VAL-09 | Low | Validation | Cross-field validation messages differ at API and form boundaries | Staff, patient | Reception `POST /api/patients/` with `{}` returned `This field is required.` and a whitespace-only first name produced `This field may not be blank.`. The form uses `Enter the first name.`, with similar DRF pre-validation for blank mobile. Under-18 signup returned `You need to be 18 or older to make an account. A parent or guardian can register a child at the front desk.` · the signup form omits `to make an account`. The patient signup form only mirrors minimum length and numeric-only password checks, so Django provides common-password and similarity checks on submit. | `frontend/src/lib/validation.ts:41`, `frontend/src/lib/validation.ts:70`, `frontend/src/components/auth/signup-form.tsx:63`, `frontend/src/components/auth/signup-form.tsx:89`, `backend/apps/patients/serializers.py:98`, `backend/apps/accounts/signup.py:44`, `backend/apps/accounts/signup.py:98` | Align field text at the API boundary and keep Django’s more context-dependent password rules on the server with field feedback on the signup form. |
| D01 | High | Deployment | Docker static collection requires missing build-time database configuration | All | **Verified in an equivalent clean local settings run.** The Dockerfile runs `DJANGO_SECRET_KEY=build-only python manage.py collectstatic --noinput` under production settings. Disabling local `.env` loading, as `.dockerignore` does, led to `UndefinedValueError: DB_PASSWORD not found` before static collection. Static collection should need zero live credentials. An explicit synthetic database URL allowed 182 files to be copied and 856 to be post-processed locally. | `backend/Dockerfile:5–8,19–20`, `backend/.dockerignore:4`, `backend/config/settings/base.py:75–87` | Give collectstatic a dedicated build settings module or a synthetic database setting confined to that Docker layer. Add a clean image build check. |
| D02 | High | Deployment | The proposed free stack cannot retain uploads and database backups | All | **Provider documentation and repository configuration.** The proposed blueprint selects free compute and free PostgreSQL. Uploads are stored on the web service's local filesystem, which Render discards on restart, spin-down or deploy. Render's free PostgreSQL expires in 30 days and has no managed backup. Clinical records and original uploads need durable, restorable storage. [Render free-instance limits](https://render.com/docs/free). | `render.yaml:4–18`, `backend/config/settings/base.py:105–112` | Fund durable PostgreSQL with recovery, durable private media, and a tested joint restore. Use free services only for an isolated synthetic demo. |
| D03 | High | Deployment | The production runbook permits loading accounts with public demo credentials | Deployment operator | **Suspected (code reading).** On a newly migrated database, `python manage.py seed_demo` is documented as a production step and the normal command path proceeds even with `DEBUG=False`. Only `--reset` and `--logins` have a production guard. `seed()` creates four staff logins, including a Django superuser, and two portal logins with the public demo password. A live clinical environment should refuse demo user and patient creation. | `docs/DEPLOY.md:47–49,91–95`, `backend/apps/core/management/commands/seed_demo.py:62–85,136–164,195–205,228–266` | Require an explicit demo-only configuration for any seed operation, segregate the demo database and media, and remove seeding and demo login from the live runbook. |
| D04 | Medium | Deployment | The readiness endpoint reports HTTP 200 when the database is down | Operations | **Verified locally under production settings.** Anonymous `GET /api/health/` with a reachable database returned `200 {"status":"ok","db":true}`. Pointing that audit process at a deliberately absent local database returned `200 {"status":"ok","db":false}`. Render treats the HTTP 200 as healthy in both cases. [Render health check criteria](https://render.com/docs/health-checks). | `backend/apps/core/views.py:22–31`, `render.yaml:18` | Return 503 on database readiness failure and teach the monitor to alert on it. Use a separate shallow liveness probe if desired. |
| D05 | High | Deployment | Sign-up and records lack a clinic-approved privacy and retention workflow | Patient, clinic operator | **Suspected (code reading).** `/signup` step 2 shows one generic checkbox. The server enforces `accept_terms`, then creates the account without preserving accepted text/version or timestamp. The route and footer offer no published clinic privacy notice or terms, and the patient deletion service protects records with visits/documents indefinitely without a retention/rights handling workflow. Real-patient launch needs clinic-approved purposes, notices and patient-rights procedures. | `frontend/src/components/auth/signup-form.tsx:479–501`, `frontend/src/components/app/site-footer.tsx:38–69`, `backend/apps/accounts/signup.py:28–36,75–78,107–132`, `backend/apps/patients/records.py:69–82` | Have the clinic approve and publish the notice and terms. Record consent when applicable and establish correction, withdrawal, retention, erasure and grievance procedures with documented exceptions. |
| D06 | Medium | Deployment | Production throttling is process-local | Anonymous, operations | **Suspected (code reading), cache backend confirmed through local settings.** Production has two Gunicorn workers and Django uses `LocMemCache`. DRF throttle state for login and sign-up is therefore process-local. The documented rates are intended per address across the deployed service. No repeated sign-in attempts were run for this finding. [DRF throttle and cache documentation](https://www.django-rest-framework.org/api-guide/throttling/). | `render.yaml:36–39`, `backend/Dockerfile:25–27`, `backend/config/settings/base.py:116–134`, `backend/apps/accounts/views.py:86–90,124–128,178–182` | Configure a shared cache or edge limiter with an audited trusted-client identity and verify the configured rates across workers. |
| D07 | Medium | Deployment | Transactional pages have no explicit indexing controls | Anonymous, staff and patients | **Observed locally and reviewed in source.** `GET /robots.txt` returned 404 and `/admin`, `/login` and `/signup` returned 200 without a robots directive. The app and portal page layouts have cookie/role gates but no no-index metadata. The only robots metadata found was on public prescription verification, and there is no `/robots.txt` implementation. Public `/login` and `/signup` inherit site-wide metadata and are indexable by default. Staff and portal UI should be excluded from indexing, with marketing pages allowed. | `frontend/src/app/layout.tsx:22–36`, `frontend/src/app/(app)/layout.tsx:1–21`, `frontend/src/app/(portal)/layout.tsx:1–20`, `frontend/src/app/verify/[token]/page.tsx:8–12` | Set `noindex` on private and auth layouts and `X-Robots-Tag` where applicable to non-page endpoints. Publish robots guidance for the marketing routes. Retain the sign-in gates. |
| D08 | Medium | Deployment | The production database connection does not require TLS | Deployment operator | **Suspected (code reading), local settings confirmed.** The blueprint supplies Render's internal `connectionString` directly to `DATABASE_URL`, and a synthetic URL with that form resolved to empty Django database `OPTIONS` without an SSL requirement. Render documents that internal TLS is optional unless `sslmode=require` is set. Expected production connections require TLS without plaintext fallback. [Render Postgres SSL modes](https://render.com/docs/postgresql-creating-connecting#ssl-modes-for-internal-connections). | `render.yaml:24–27`, `backend/config/settings/base.py:75–88` | Explicitly require TLS for the live connection, restrict external database access, and verify the negotiated session with `pg_stat_ssl`. |
| D09 | Medium | Deployment | The active local database password appears in tracked SQL and history | Local database operator | **Verified by a redacted exact-value comparison.** The current local `DB_PASSWORD` value matches a password literal in tracked PostgreSQL bootstrap SQL and in reachable history dating to the setup commit (`b501a1b`). The repository specifies that environment files hold secrets. The value is deliberately omitted. No production reuse was established. | `backend/create_db.sql:2–3`, `README.md:22–37`, `AGENTS.md:318–319` | Replace the literal with a prompt or environment-fed bootstrap. Rotate the local credential and any environment where it was reused before exposing the service. |
| L01 | Medium | Links | Admin has no product appointment screen | Admin | Observed. Log in, open `/admin` and inspect the sidebar and command search for “appointments”. Neither provides a route to manage bookings. The frontend has doctor, reception and portal appointment pages, while `GET /api/appointments/` is available to the admin. The role specification assigns appointments to the admin. | `frontend/src/config/nav.ts:96–127`, `backend/apps/appointments/views.py:44–55` | Add the admin appointment page with the existing redacted API response and role-scoped controls. |
| L02 | Medium | Links | The reception interface advertises rescheduling without a control | Reception, doctor | Suspected (code reading). In `/reception/appointments`, the appointment details offer status actions and Open profile. The board can create a booking, and Django accepts moves through PATCH. The reception navigation promises “Book and reschedule”, but the details dialog exposes no move action. | `frontend/src/config/nav.ts:91–94`, `frontend/src/components/appointments/appointment-dialog.tsx:59–70,115–134`, `backend/apps/appointments/serializers.py:95–125` | Add a slot-based Reschedule action that keeps the server's duration and transition rules. |
| L03 | Low | Links | About page still shows editable placeholders | Public | Observed. Open `/about` and scroll to the project and team sections. The rendered page includes “Your college name” and “Team member 1”. The live page should use approved public project details or omit unknown fields. | `frontend/src/content/about.ts:10–23` | Fill the approved college and contributor details or remove the unfinished text before publishing. |
| L04 | Low | Links | Landing describes a 12-step wizard while the normal wizard has eight screens | Public, doctor | Observed. `/` advertises “12-step case wizard”. An ordinary draft renders a numbered eight-step rail and a `1/8` counter. The dedicated follow-up wizard has five steps by design. | `frontend/src/components/landing/content.ts:30–44,55–60,126–130`, `frontend/src/lib/visits/clinical.ts:28–53` | Describe the eight standard screens and five follow-up screens. List the clinical sections where helpful. |
| L05 | Medium | Links | A session ending can drop unsaved registration or booking input | Staff, patient | Observed for reception registration. Enter fictional registration fields, end the session through normal `POST /api/auth/logout/`, then click Register patient. `POST /api/patients/` returned 401 and the browser went to `/login?next=%2Freception%2Fnew-patient`. After login the route reopened with the name blank. The booking form uses the same fallback (suspected from source). The form should retain unsent data during reauthentication. | `frontend/src/lib/api.ts:137–165`, `frontend/src/components/auth/session-expired-dialog.tsx:27–64`, `frontend/src/components/patients/patient-form.tsx`, `frontend/src/components/appointments/booking-dialog.tsx` | Extend in-place reauthentication to vulnerable forms and preserve unsent state in memory without storing patient data on the device. |
| L06 | Low | Links | Dashboard lab returns HTTP 200 in a production build | Admin | Observed. With an Admin cookie, `GET /admin/lab/activity` and `/admin/lab/profile` returned HTTP 200 and a streamed not-found result with `noindex`. `/admin/lab` also returned HTTP 200. The anonymous proxy redirects lab URLs to `/login` (307). `/ui` and its five lab pages returned HTTP 404. The requested production behavior is genuine 404 on all lab paths. | `frontend/src/app/(app)/admin/lab/layout.tsx:13–14`, `frontend/src/proxy.ts:11–26`, `frontend/next.config.ts:6–11` | Apply the production gate before authentication or streamed rendering, or omit the lab routes from production builds. |
| L07 | Low | Quality | Notification bell leads to a placeholder | Staff, patient | Suspected (code reading). In a signed-in page, the Notifications bell opens a panel whose only message states alerts will appear in a later update. It does not reflect appointment confirmations or other events. | `frontend/src/components/shell/notifications.tsx:3–20` | Hide the bell until an actual notification source exists, or supply real appointment and queue events. |
| Q01 | Medium | Quality | Shared search and account controls fail label-in-name checks | All signed-in roles | Observed. Open a role home in Chrome and run axe. At all three widths the account button's visible initials are absent from its accessible name. At 768 and 1280 px the search trigger also fails because its visible label/shortcut differs from its accessible name. This affects voice command discovery. | `frontend/src/components/shell/user-menu.tsx:32–36`, `frontend/src/components/shell/command-menu.tsx:442–455` | Make the spoken name include the visible control label and keep shortcuts and decorative initials out of the visible label pattern where appropriate. |
| Q02 | Low | Quality | Last visit uses invalid definition-list markup | Patient | Observed. Open `/portal` with a completed visit and run axe. In both themes at 360, 768 and 1280 px, it reports a paragraph directly inside a `dl`. Assistive technology needs a valid structure for the terms and descriptions. | `frontend/src/components/portal/portal-home.tsx:150–160` | Put the date and doctor above the definition list or express them as a valid term and description. |
| Q03 | Medium | Quality | Admin dashboard overflows by 25 px at 768 px | Admin | Observed. Open `/admin` in a 768 px viewport with the fictional dataset. In both themes `document.documentElement.scrollWidth` was 793 px. The rightmost analytics doctor-row cells reach x=793. At 360 and 1280 px no overflow was observed on the admin home. | `frontend/src/components/analytics/doctor-rows.tsx:17–33,69–80` | Keep the doctor-row grid within its available width or stack the columns at the tablet breakpoint. |

## 3. API permissions

For the matrix, Django's CSRF-enforcing test client exercised the real URLconf, middleware, CookieJWTAuthentication and serializers in an isolated PostgreSQL 18.7 database. The 90 canonical routes contained 158 declared primary operations and 159 HEAD/OPTIONS entries. OpenAPI listed 88 paths and 154 operations. Schema and docs are outside OpenAPI, and the Django method declarations include two disabled methods. DRF's `.json` suffix aliases share the same view actions. Non-registered methods were sampled for audit-log mutability. In the matrix, 400 means the role reached validation, 409 means an allowed role reached a state guard, 401 means no usable session, 403 means refused, 405 means the method is disabled, and NR means the probe was not run. The permission column applies to each tested fixture, with object scope and response fields checked separately below. The five account columns used ordinary CSRF-protected logins with the fixture usernames and password, and reused those sessions. For the public login row, the anonymous case submitted `{}` and the account cases describe their actual sign-ins. Later checks reused the test database's existing login refresh sessions. Throttle counts and the reverse proxy are outside this matrix.

All matrix write bodies were `{}` unless specified here. Auth login sent `username_or_email` and `password`. Password change sent `old_password` and `new_password` with disposable fixture passwords. Appointment transition sent `{"to":"CANCELLED"}`, prescription apply-template sent `{"template":1}`, and clinic-settings `PUT` sent `{"name":"Audit Clinic","working_days":[0,1,2,3,4,5],"open_time":"09:00","close_time":"20:00","slot_minutes":15}`. Slots used `doctor=2` and the next clinic date, compare used `a=2&b=3`, search used `q=Audit`, and duplicate-check used `name=Nevermatchesfixture`. Verification used the real signed synthetic completed prescription token. The known HEAD fall-through requests were left unrun. `/api/docs/` OPTIONS was sent with `Accept: text/html` and returned 500 to callers admitted by the development policy (P-11).

Local Chrome used the Next.js rewrite. Each role and the temporary-password patient received HTTP 200 from `POST /api/auth/login/`. Both JWT cookies were HttpOnly, `SameSite=Lax`, scoped to `/` and host-only, with `Secure` off on the development Django process. The separate CSRF cookie was JavaScript-readable. No token was found in local or session storage on sign-in. Local production cookie flags are recorded in section 6.

| Endpoint and method | Anon | Admin | Doctor | Reception | Patient | Temp | Expected access and comparison |
|---|---:|---:|---:|---:|---:|---:|---|
| `GET /api/health/` | 200 | 200 | 200 | 200 | 200 | 200 | Public. |
| `GET /api/auth/csrf/` | 200 | 200 | 200 | 200 | 200 | 200 | Public. |
| `POST /api/auth/login/` | 400 | 200 | 200 | 200 | 200 | 200 | Public, with CSRF on writes. |
| `GET /api/auth/providers/` | 200 | 200 | 200 | 200 | 200 | 200 | Public. |
| `POST /api/auth/signup/` | 400 | 400 | 400 | 400 | 400 | 400 | Public, with CSRF on writes. |
| `POST /api/auth/refresh/` | 401 | 200 | 200 | 200 | 200 | 200 | Differs from spec for Temp. See P-12. |
| `POST /api/auth/logout/` | 200 | 200 | 200 | 200 | 200 | 200 | Public, with CSRF on writes. |
| `GET /api/auth/me/` | 401 | 200 | 200 | 200 | 200 | 200 | Matches. Admin, Doctor, Reception, Patient, Temp. |
| `PATCH /api/auth/me/` | 401 | 200 | 200 | 200 | 403 | 403 | Matches. Admin, Doctor, Reception. |
| `POST /api/auth/change-password/` | 401 | 200 | 200 | 200 | 200 | 200 | Matches. Admin, Doctor, Reception, Patient, Temp. |
| `GET /api/staff/` | 401 | 200 | 403 | 403 | 403 | 403 | Matches. Admin. |
| `POST /api/staff/` | 401 | 400 | 403 | 403 | 403 | 403 | Matches. Admin. |
| `GET /api/staff/3/` | 401 | 200 | 403 | 403 | 403 | 403 | Matches. Admin. |
| `PUT /api/staff/3/` | 401 | 400 | 403 | 403 | 403 | 403 | Matches. Admin. |
| `PATCH /api/staff/3/` | 401 | 200 | 403 | 403 | 403 | 403 | Matches. Admin. |
| `DELETE /api/staff/3/` | 401 | 409 | 403 | 403 | 403 | 403 | Matches. Admin. |
| `POST /api/staff/3/activate/` | 401 | 200 | 403 | 403 | 403 | 403 | Matches. Admin. |
| `POST /api/staff/3/deactivate/` | 401 | 200 | 403 | 403 | 403 | 403 | Matches. Admin. |
| `POST /api/staff/3/reset-password/` | 401 | 200 | 403 | 403 | 403 | 403 | Matches. Admin. |
| `GET /api/doctors/` | 401 | 200 | 200 | 200 | 403 | 403 | Matches. Admin, Doctor, Reception. |
| `GET /api/doctors/2/` | 401 | 200 | 200 | 200 | 403 | 403 | Matches. Admin, Doctor, Reception. |
| `GET /api/patients/1/social-history/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `PUT /api/patients/1/social-history/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `PATCH /api/patients/1/social-history/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `GET /api/patients/` | 401 | 200 | 200 | 200 | 403 | 403 | Matches. Admin, Doctor, Reception. |
| `POST /api/patients/` | 401 | 400 | 400 | 400 | 403 | 403 | Matches. Admin, Doctor, Reception. |
| `GET /api/patients/check-duplicate/` | 401 | 200 | 200 | 200 | 403 | 403 | Matches. Admin, Doctor, Reception. |
| `GET /api/patients/1/` | 401 | 200 | 200 | 200 | 403 | 403 | Matches. Admin, Doctor, Reception. |
| `PUT /api/patients/1/` | 401 | 400 | 400 | 400 | 403 | 403 | Matches. Admin, Doctor, Reception. |
| `PATCH /api/patients/1/` | 401 | 200 | 200 | 200 | 403 | 403 | Matches. Admin, Doctor, Reception. |
| `DELETE /api/patients/1/` | 401 | 409 | 403 | 403 | 403 | 403 | Matches. Admin. |
| `POST /api/patients/1/archive/` | 401 | 200 | 403 | 403 | 403 | 403 | Matches. Admin. |
| `POST /api/patients/1/visits/follow-up/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `GET /api/patients/1/last-vitals/` | 401 | 403 | 200 | 200 | 403 | 403 | Matches. Doctor, Reception. |
| `GET /api/patients/1/photo/` | 401 | 200 | 200 | 200 | 200 | 403 | Matches. Admin, Doctor, Reception, Patient. |
| `POST /api/patients/1/reset-portal-password/` | 401 | 200 | 403 | 200 | 403 | 403 | Matches. Admin, Reception. |
| `POST /api/patients/3/restore/` | 401 | 200 | 403 | 403 | 403 | 403 | Matches. Admin. |
| `POST /api/patients/1/visits/start/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `GET /api/patients/1/visits/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `GET /api/patients/1/vitals-history/` | 401 | 403 | 200 | 200 | 403 | 403 | Matches. Doctor, Reception. |
| `GET /api/patients/1/allergies/` | 401 | 403 | 200 | 200 | 403 | 403 | Matches. Doctor, Reception. |
| `POST /api/patients/1/allergies/` | 401 | 403 | 400 | 403 | 403 | 403 | Matches. Doctor. |
| `GET /api/patients/1/allergies/1/` | 401 | 403 | 200 | 200 | 403 | 403 | Matches. Doctor, Reception. |
| `PUT /api/patients/1/allergies/1/` | 401 | 403 | 400 | 403 | 403 | 403 | Matches. Doctor. |
| `PATCH /api/patients/1/allergies/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `DELETE /api/patients/1/allergies/1/` | 401 | 403 | 204 | 403 | 403 | 403 | Matches. Doctor. |
| `GET /api/patients/1/conditions/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `POST /api/patients/1/conditions/` | 401 | 403 | 400 | 403 | 403 | 403 | Matches. Doctor. |
| `GET /api/patients/1/conditions/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `PUT /api/patients/1/conditions/1/` | 401 | 403 | 400 | 403 | 403 | 403 | Matches. Doctor. |
| `PATCH /api/patients/1/conditions/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `DELETE /api/patients/1/conditions/1/` | 401 | 403 | 204 | 403 | 403 | 403 | Matches. Doctor. |
| `GET /api/patients/1/surgeries/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `POST /api/patients/1/surgeries/` | 401 | 403 | 400 | 403 | 403 | 403 | Matches. Doctor. |
| `GET /api/patients/1/surgeries/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `PUT /api/patients/1/surgeries/1/` | 401 | 403 | 400 | 403 | 403 | 403 | Matches. Doctor. |
| `PATCH /api/patients/1/surgeries/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `DELETE /api/patients/1/surgeries/1/` | 401 | 403 | 204 | 403 | 403 | 403 | Matches. Doctor. |
| `GET /api/patients/1/family-history/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `POST /api/patients/1/family-history/` | 401 | 403 | 400 | 403 | 403 | 403 | Matches. Doctor. |
| `GET /api/patients/1/family-history/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `PUT /api/patients/1/family-history/1/` | 401 | 403 | 400 | 403 | 403 | 403 | Matches. Doctor. |
| `PATCH /api/patients/1/family-history/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `DELETE /api/patients/1/family-history/1/` | 401 | 403 | 204 | 403 | 403 | 403 | Matches. Doctor. |
| `GET /api/patients/1/medications/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `POST /api/patients/1/medications/` | 401 | 403 | 400 | 403 | 403 | 403 | Matches. Doctor. |
| `GET /api/patients/1/medications/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `PUT /api/patients/1/medications/1/` | 401 | 403 | 400 | 403 | 403 | 403 | Matches. Doctor. |
| `PATCH /api/patients/1/medications/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `DELETE /api/patients/1/medications/1/` | 401 | 403 | 204 | 403 | 403 | 403 | Matches. Doctor. |
| `GET /api/patients/1/immunizations/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `POST /api/patients/1/immunizations/` | 401 | 403 | 400 | 403 | 403 | 403 | Matches. Doctor. |
| `GET /api/patients/1/immunizations/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `PUT /api/patients/1/immunizations/1/` | 401 | 403 | 400 | 403 | 403 | 403 | Matches. Doctor. |
| `PATCH /api/patients/1/immunizations/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `DELETE /api/patients/1/immunizations/1/` | 401 | 403 | 204 | 403 | 403 | 403 | Matches. Doctor. |
| `GET /api/visits/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `POST /api/visits/` | 401 | 403 | 400 | 403 | 403 | 403 | Matches. Doctor. |
| `GET /api/visits/compare/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `GET /api/visits/drafts/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `GET /api/visits/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `PUT /api/visits/1/` | 401 | 403 | 400 | 403 | 403 | 403 | Matches. Doctor. |
| `PATCH /api/visits/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `DELETE /api/visits/1/` | 401 | 403 | 204 | 403 | 403 | 403 | Matches. Doctor. |
| `POST /api/visits/1/complete/` | 401 | 403 | 400 | 403 | 403 | 403 | Matches. Doctor. |
| `GET /api/visits/1/history/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `PUT /api/visits/1/history/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `GET /api/visits/1/vitals/` | 401 | 403 | 200 | 200 | 403 | 403 | Matches. Doctor, Reception. |
| `PUT /api/visits/1/vitals/` | 401 | 403 | 200 | 200 | 403 | 403 | Matches. Doctor, Reception. |
| `PATCH /api/visits/1/vitals/` | 401 | 403 | 200 | 200 | 403 | 403 | Matches. Doctor, Reception. |
| `GET /api/verify/{valid-fixture-token}/` | 200 | 200 | 200 | 200 | 200 | 200 | Public. |
| `GET /api/drugs/` | 401 | 200 | 200 | 200 | 403 | 403 | Matches. Admin, Doctor, Reception. |
| `POST /api/drugs/` | 401 | 400 | 403 | 403 | 403 | 403 | Matches. Admin. |
| `GET /api/drugs/1/` | 401 | 200 | 200 | 200 | 403 | 403 | Matches. Admin, Doctor, Reception. |
| `PUT /api/drugs/1/` | 401 | 400 | 403 | 403 | 403 | 403 | Matches. Admin. |
| `PATCH /api/drugs/1/` | 401 | 200 | 403 | 403 | 403 | 403 | Matches. Admin. |
| `DELETE /api/drugs/1/` | 401 | 204 | 403 | 403 | 403 | 403 | Matches. Admin. |
| `GET /api/prescriptions/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `POST /api/prescriptions/` | 401 | 403 | 400 | 403 | 403 | 403 | Matches. Doctor. |
| `GET /api/prescriptions/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `PUT /api/prescriptions/1/` | 401 | 403 | 400 | 403 | 403 | 403 | Matches. Doctor. |
| `PATCH /api/prescriptions/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `DELETE /api/prescriptions/1/` | 401 | 403 | 204 | 403 | 403 | 403 | Matches. Doctor. |
| `POST /api/prescriptions/1/apply-template/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `GET /api/prescriptions/2/pdf/` | 401 | 403 | 200 | 403 | 200 | 403 | Matches. Doctor, Patient. |
| `GET /api/prescription-templates/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `POST /api/prescription-templates/` | 401 | 403 | 400 | 403 | 403 | 403 | Matches. Doctor. |
| `GET /api/prescription-templates/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `PUT /api/prescription-templates/1/` | 401 | 403 | 400 | 403 | 403 | 403 | Matches. Doctor. |
| `PATCH /api/prescription-templates/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Matches. Doctor. |
| `DELETE /api/prescription-templates/1/` | 401 | 403 | 204 | 403 | 403 | 403 | Matches. Doctor. |
| `GET /api/documents/` | 401 | 403 | 200 | 200 | 403 | 403 | Matches. Doctor, Reception. |
| `POST /api/documents/` | 401 | 403 | 400 | 400 | 403 | 403 | Matches. Doctor, Reception. |
| `GET /api/documents/1/` | 401 | 403 | 200 | 200 | 403 | 403 | Matches. Doctor, Reception. |
| `PUT /api/documents/1/` | 401 | 403 | 400 | 400 | 403 | 403 | Matches. Doctor, Reception. |
| `PATCH /api/documents/1/` | 401 | 403 | 200 | 200 | 403 | 403 | Matches. Doctor, Reception. |
| `DELETE /api/documents/1/` | 401 | 403 | 204 | 204 | 403 | 403 | Matches. Doctor, Reception. |
| `GET /api/documents/1/download/` | 401 | 403 | 200 | 200 | 403 | 403 | Matches. Doctor, Reception. |
| `GET /api/documents/1/thumbnail/` | 401 | 403 | 200 | 200 | 403 | 403 | Matches. Doctor, Reception. |
| `GET /api/queue/today/` | 401 | 200 | 200 | 200 | 403 | 403 | Matches. Admin, Doctor, Reception. |
| `GET /api/appointments/` | 401 | 200 | 200 | 200 | 403 | 403 | Matches. Admin, Doctor, Reception. |
| `POST /api/appointments/` | 401 | 400 | 400 | 400 | 403 | 403 | Matches. Admin, Doctor, Reception. |
| `GET /api/appointments/slots/` | 401 | 200 | 200 | 200 | 403 | 403 | Matches. Admin, Doctor, Reception. |
| `POST /api/appointments/walk-in/` | 401 | 403 | 403 | 400 | 403 | 403 | Matches. Reception. |
| `GET /api/appointments/1/` | 401 | 200 | 200 | 200 | 403 | 403 | Matches. Admin, Doctor, Reception. |
| `PUT /api/appointments/1/` | 401 | 400 | 400 | 400 | 403 | 403 | Matches. Admin, Doctor, Reception. |
| `PATCH /api/appointments/1/` | 401 | 200 | 200 | 200 | 403 | 403 | Matches. Admin, Doctor, Reception. |
| `DELETE /api/appointments/1/` | 401 | 405 | 405 | 405 | 403 | 403 | Method disabled (405 after authorization). |
| `POST /api/appointments/1/transition/` | 401 | 200 | 200 | 200 | 403 | 403 | Matches. Admin, Doctor, Reception. |
| `GET /api/clinic-settings/` | 401 | 200 | 200 | 200 | 200 | 403 | Matches. Admin, Doctor, Reception, Patient. |
| `PUT /api/clinic-settings/` | 401 | 200 | 403 | 403 | 403 | 403 | Matches. Admin. |
| `PATCH /api/clinic-settings/` | 401 | 200 | 403 | 403 | 403 | 403 | Matches. Admin. |
| `GET /api/clinic-settings/logo/` | 401 | 200 | 200 | 200 | 200 | 403 | Matches. Admin, Doctor, Reception, Patient. |
| `GET /api/portal/me/` | 401 | 403 | 403 | 403 | 200 | 403 | Matches. Patient. |
| `PUT /api/portal/me/` | 401 | 403 | 403 | 403 | 405 | 403 | Method disabled (405 after authorization). |
| `PATCH /api/portal/me/` | 401 | 403 | 403 | 403 | 200 | 403 | Matches. Patient. |
| `GET /api/portal/doctors/` | 401 | 403 | 403 | 403 | 200 | 403 | Matches. Patient. |
| `GET /api/portal/slots/` | 401 | 403 | 403 | 403 | 200 | 403 | Matches. Patient. |
| `GET /api/portal/visits/` | 401 | 403 | 403 | 403 | 200 | 403 | Matches. Patient. |
| `GET /api/portal/visits/2/` | 401 | 403 | 403 | 403 | 200 | 403 | Matches. Patient. |
| `GET /api/portal/prescriptions/` | 401 | 403 | 403 | 403 | 200 | 403 | Matches. Patient. |
| `GET /api/portal/documents/` | 401 | 403 | 403 | 403 | 200 | 403 | Matches. Patient. |
| `POST /api/portal/documents/` | 401 | 403 | 403 | 403 | 400 | 403 | Matches. Patient. |
| `DELETE /api/portal/documents/1/` | 401 | 403 | 403 | 403 | 204 | 403 | Matches. Patient. |
| `GET /api/portal/documents/1/download/` | 401 | 403 | 403 | 403 | 200 | 403 | Matches. Patient. |
| `GET /api/portal/documents/1/thumbnail/` | 401 | 403 | 403 | 403 | 200 | 403 | Matches. Patient. |
| `GET /api/portal/appointments/` | 401 | 403 | 403 | 403 | 200 | 403 | Matches. Patient. |
| `POST /api/portal/appointments/` | 401 | 403 | 403 | 403 | 400 | 403 | Matches. Patient. |
| `POST /api/portal/appointments/1/cancel/` | 401 | 403 | 403 | 403 | 200 | 403 | Matches. Patient. |
| `GET /api/audit-logs/` | 401 | 200 | 403 | 403 | 403 | 403 | Matches. Admin. |
| `GET /api/audit-logs/summary/` | 401 | 200 | 403 | 403 | 403 | 403 | Matches. Admin. |
| `GET /api/audit-logs/1/` | 401 | 200 | 403 | 403 | 403 | 403 | Matches. Admin. |
| `GET /api/analytics/overview/` | 401 | 200 | 200 | 403 | 403 | 403 | Matches. Admin, Doctor. |
| `GET /api/search/` | 401 | 200 | 200 | 200 | 403 | 403 | Matches. Admin, Doctor, Reception. |
| `GET /api/schema/` | 200 | 200 | 200 | 200 | 200 | 403 | Public in dev. Temporary JWT is refused first. |
| `GET /api/docs/` | 200 | 200 | 200 | 200 | 200 | 403 | Public in dev. Temporary JWT is refused first. |

<details>
<summary>HEAD and OPTIONS responses</summary>

| Endpoint and method | Anon | Admin | Doctor | Reception | Patient | Temp | Expected access and comparison |
|---|---:|---:|---:|---:|---:|---:|---|
| `HEAD /api/health/` | 200 | 200 | 200 | 200 | 200 | 200 | Framework safe method. |
| `OPTIONS /api/health/` | 200 | 200 | 200 | 200 | 200 | 200 | Framework safe method. |
| `HEAD /api/auth/csrf/` | 200 | 200 | 200 | 200 | 200 | 200 | Framework safe method. |
| `OPTIONS /api/auth/csrf/` | 200 | 200 | 200 | 200 | 200 | 200 | Framework safe method. |
| `OPTIONS /api/auth/login/` | 200 | 200 | 200 | 200 | 200 | 429 | Framework safe method. |
| `HEAD /api/auth/providers/` | 200 | 200 | 200 | 200 | 200 | 200 | Framework safe method. |
| `OPTIONS /api/auth/providers/` | 200 | 200 | 200 | 200 | 200 | 200 | Framework safe method. |
| `OPTIONS /api/auth/signup/` | 200 | 200 | 200 | 200 | 200 | 200 | Framework safe method. |
| `OPTIONS /api/auth/refresh/` | 200 | 200 | 200 | 200 | 200 | 200 | Framework safe method. |
| `OPTIONS /api/auth/logout/` | 200 | 200 | 200 | 200 | 200 | 200 | Framework safe method. |
| `HEAD /api/auth/me/` | 401 | 200 | 200 | 200 | 200 | 200 | Framework safe method. |
| `OPTIONS /api/auth/me/` | 401 | 200 | 200 | 200 | 200 | 200 | Framework safe method. |
| `OPTIONS /api/auth/change-password/` | 401 | 200 | 200 | 200 | 200 | 200 | Framework safe method. |
| `HEAD /api/staff/` | 401 | 200 | 403 | 403 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/staff/` | 401 | 200 | 403 | 403 | 403 | 403 | Framework safe method. |
| `HEAD /api/staff/3/` | 401 | 200 | 403 | 403 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/staff/3/` | 401 | 200 | 403 | 403 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/staff/3/activate/` | 401 | 200 | 403 | 403 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/staff/3/deactivate/` | 401 | 200 | 403 | 403 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/staff/3/reset-password/` | 401 | 200 | 403 | 403 | 403 | 403 | Framework safe method. |
| `HEAD /api/doctors/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/doctors/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `HEAD /api/doctors/2/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/doctors/2/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `HEAD /api/patients/1/social-history/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/patients/1/social-history/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `HEAD /api/patients/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/patients/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `HEAD /api/patients/check-duplicate/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/patients/check-duplicate/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `HEAD /api/patients/1/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/patients/1/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/patients/1/archive/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/patients/1/visits/follow-up/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `HEAD /api/patients/1/last-vitals/` | 401 | 403 | 200 | 200 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/patients/1/last-vitals/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `HEAD /api/patients/1/photo/` | 401 | 200 | 200 | 200 | 200 | 403 | Framework safe method. |
| `OPTIONS /api/patients/1/photo/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/patients/1/reset-portal-password/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/patients/3/restore/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/patients/1/visits/start/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `HEAD /api/patients/1/visits/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/patients/1/visits/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `HEAD /api/patients/1/vitals-history/` | 401 | 403 | 200 | 200 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/patients/1/vitals-history/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `HEAD /api/patients/1/allergies/` | 401 | 403 | 200 | 200 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/patients/1/allergies/` | 401 | 403 | 200 | 200 | 403 | 403 | Framework safe method. |
| `HEAD /api/patients/1/allergies/1/` | 401 | 403 | 200 | 200 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/patients/1/allergies/1/` | 401 | 403 | 200 | 200 | 403 | 403 | Framework safe method. |
| `HEAD /api/patients/1/conditions/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/patients/1/conditions/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `HEAD /api/patients/1/conditions/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/patients/1/conditions/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `HEAD /api/patients/1/surgeries/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/patients/1/surgeries/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `HEAD /api/patients/1/surgeries/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/patients/1/surgeries/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `HEAD /api/patients/1/family-history/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/patients/1/family-history/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `HEAD /api/patients/1/family-history/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/patients/1/family-history/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `HEAD /api/patients/1/medications/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/patients/1/medications/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `HEAD /api/patients/1/medications/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/patients/1/medications/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `HEAD /api/patients/1/immunizations/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/patients/1/immunizations/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `HEAD /api/patients/1/immunizations/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/patients/1/immunizations/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `HEAD /api/visits/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/visits/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `HEAD /api/visits/compare/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/visits/compare/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `HEAD /api/visits/drafts/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/visits/drafts/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `HEAD /api/visits/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/visits/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/visits/1/complete/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `HEAD /api/visits/1/history/` | NR | NR | NR | NR | NR | NR | NR, see P-07. Handler treats HEAD as a write. |
| `OPTIONS /api/visits/1/history/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `HEAD /api/visits/1/vitals/` | NR | NR | NR | NR | NR | NR | NR, see P-07. Handler treats HEAD as a write. |
| `OPTIONS /api/visits/1/vitals/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `HEAD /api/verify/{valid-fixture-token}/` | 200 | 200 | 200 | 200 | 200 | 200 | Framework safe method. |
| `OPTIONS /api/verify/{valid-fixture-token}/` | 200 | 200 | 200 | 200 | 200 | 200 | Framework safe method. |
| `HEAD /api/drugs/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/drugs/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `HEAD /api/drugs/1/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/drugs/1/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `HEAD /api/prescriptions/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/prescriptions/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `HEAD /api/prescriptions/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/prescriptions/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/prescriptions/1/apply-template/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `HEAD /api/prescriptions/2/pdf/` | 401 | 403 | 200 | 403 | 200 | 403 | Framework safe method. |
| `OPTIONS /api/prescriptions/2/pdf/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `HEAD /api/prescription-templates/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/prescription-templates/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `HEAD /api/prescription-templates/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/prescription-templates/1/` | 401 | 403 | 200 | 403 | 403 | 403 | Framework safe method. |
| `HEAD /api/documents/` | 401 | 403 | 200 | 200 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/documents/` | 401 | 403 | 200 | 200 | 403 | 403 | Framework safe method. |
| `HEAD /api/documents/1/` | 401 | 403 | 200 | 200 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/documents/1/` | 401 | 403 | 200 | 200 | 403 | 403 | Framework safe method. |
| `HEAD /api/documents/1/download/` | 401 | 403 | 200 | 200 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/documents/1/download/` | 401 | 403 | 200 | 200 | 403 | 403 | Framework safe method. |
| `HEAD /api/documents/1/thumbnail/` | 401 | 403 | 200 | 200 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/documents/1/thumbnail/` | 401 | 403 | 200 | 200 | 403 | 403 | Framework safe method. |
| `HEAD /api/queue/today/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/queue/today/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `HEAD /api/appointments/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/appointments/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `HEAD /api/appointments/slots/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/appointments/slots/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/appointments/walk-in/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `HEAD /api/appointments/1/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/appointments/1/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/appointments/1/transition/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `HEAD /api/clinic-settings/` | 401 | 200 | 200 | 200 | 200 | 403 | Framework safe method. |
| `OPTIONS /api/clinic-settings/` | 401 | 200 | 200 | 200 | 200 | 403 | Framework safe method. |
| `HEAD /api/clinic-settings/logo/` | 401 | 200 | 200 | 200 | 200 | 403 | Framework safe method. |
| `OPTIONS /api/clinic-settings/logo/` | 401 | 200 | 200 | 200 | 200 | 403 | Framework safe method. |
| `HEAD /api/portal/me/` | 401 | 403 | 403 | 403 | 200 | 403 | Framework safe method. |
| `OPTIONS /api/portal/me/` | 401 | 403 | 403 | 403 | 200 | 403 | Framework safe method. |
| `HEAD /api/portal/doctors/` | 401 | 403 | 403 | 403 | 200 | 403 | Framework safe method. |
| `OPTIONS /api/portal/doctors/` | 401 | 403 | 403 | 403 | 200 | 403 | Framework safe method. |
| `HEAD /api/portal/slots/` | 401 | 403 | 403 | 403 | 200 | 403 | Framework safe method. |
| `OPTIONS /api/portal/slots/` | 401 | 403 | 403 | 403 | 200 | 403 | Framework safe method. |
| `HEAD /api/portal/visits/` | 401 | 403 | 403 | 403 | 200 | 403 | Framework safe method. |
| `OPTIONS /api/portal/visits/` | 401 | 403 | 403 | 403 | 200 | 403 | Framework safe method. |
| `HEAD /api/portal/visits/2/` | 401 | 403 | 403 | 403 | 200 | 403 | Framework safe method. |
| `OPTIONS /api/portal/visits/2/` | 401 | 403 | 403 | 403 | 200 | 403 | Framework safe method. |
| `HEAD /api/portal/prescriptions/` | 401 | 403 | 403 | 403 | 200 | 403 | Framework safe method. |
| `OPTIONS /api/portal/prescriptions/` | 401 | 403 | 403 | 403 | 200 | 403 | Framework safe method. |
| `HEAD /api/portal/documents/` | 401 | 403 | 403 | 403 | 200 | 403 | Framework safe method. |
| `OPTIONS /api/portal/documents/` | 401 | 403 | 403 | 403 | 200 | 403 | Framework safe method. |
| `OPTIONS /api/portal/documents/1/` | 401 | 403 | 403 | 403 | 200 | 403 | Framework safe method. |
| `HEAD /api/portal/documents/1/download/` | 401 | 403 | 403 | 403 | 200 | 403 | Framework safe method. |
| `OPTIONS /api/portal/documents/1/download/` | 401 | 403 | 403 | 403 | 200 | 403 | Framework safe method. |
| `HEAD /api/portal/documents/1/thumbnail/` | 401 | 403 | 403 | 403 | 200 | 403 | Framework safe method. |
| `OPTIONS /api/portal/documents/1/thumbnail/` | 401 | 403 | 403 | 403 | 200 | 403 | Framework safe method. |
| `HEAD /api/portal/appointments/` | 401 | 403 | 403 | 403 | 200 | 403 | Framework safe method. |
| `OPTIONS /api/portal/appointments/` | 401 | 403 | 403 | 403 | 200 | 403 | Framework safe method. |
| `OPTIONS /api/portal/appointments/1/cancel/` | 401 | 403 | 403 | 403 | 200 | 403 | Framework safe method. |
| `HEAD /api/audit-logs/` | 401 | 200 | 403 | 403 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/audit-logs/` | 401 | 200 | 403 | 403 | 403 | 403 | Framework safe method. |
| `HEAD /api/audit-logs/summary/` | 401 | 200 | 403 | 403 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/audit-logs/summary/` | 401 | 200 | 403 | 403 | 403 | 403 | Framework safe method. |
| `HEAD /api/audit-logs/1/` | 401 | 200 | 403 | 403 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/audit-logs/1/` | 401 | 200 | 403 | 403 | 403 | 403 | Framework safe method. |
| `HEAD /api/analytics/overview/` | 401 | 200 | 200 | 403 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/analytics/overview/` | 401 | 200 | 200 | 403 | 403 | 403 | Framework safe method. |
| `HEAD /api/search/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `OPTIONS /api/search/` | 401 | 200 | 200 | 200 | 403 | 403 | Framework safe method. |
| `HEAD /api/schema/` | 200 | 200 | 200 | 200 | 200 | 403 | Framework safe method. |
| `OPTIONS /api/schema/` | 200 | 200 | 200 | 200 | 200 | 403 | Framework safe method. |
| `HEAD /api/docs/` | 200 | 200 | 200 | 200 | 200 | 403 | Framework safe method. |
| `OPTIONS /api/docs/` | 500 | 500 | 500 | 500 | 500 | 403 | HTML renderer error. See P-11. |

</details>

### Selected ownership, CSRF, PDF and audit-log checks

| Exact ordinary fixture check | Result |
|---|---|
| Doctor `GET /api/patients/`, `/api/visits/`, `/api/visits/drafts/`, `/api/documents/`, `/api/appointments/`, `/api/prescriptions/` | 200. Returned IDs respectively `[1]`, `[3,2,1]`, `[1]`, `[1]`, `[1]`, `[2,1]`. Patient 2, visit 5 and document/appointment 2 belonged to the colleague's exclusive patient. Visit 4 was the colleague's draft of shared patient 1 and was absent. |
| Doctor `GET /api/patients/2/`, `/api/patients/2/allergies/`, `/api/patients/2/photo/` · `PATCH /api/patients/2/` `{"city":"Audit"}` · `POST /api/patients/2/allergies/` `{"substance":"Audit substance"}` · `POST /api/patients/2/visits/start/` and `/visits/follow-up/` under that patient with `{}` | Each 404. |
| Doctor `GET /api/visits/3/`, then `PATCH` with `{"advice":"Audit suggestion"}` | Shared patient's colleague-authored completed visit was readable, 200, and modification was refused, 403. |
| Doctor `GET /api/visits/4/`, `/api/visits/5/`, `/api/visits/5/history/`, `/api/visits/5/vitals/` · `PATCH /api/visits/5/` with `{"advice":"Audit suggestion"}` · `DELETE` the same with no meaningful body | Each 404. |
| Doctor `GET /api/documents/2/` and its `download/` and `thumbnail/` actions · `DELETE /api/documents/2/` with `{}` · `GET` and `PATCH` `/api/appointments/2/` with empty body on PATCH · `GET /api/prescriptions/3/` and its `pdf/` | Each 404. |
| Patient `GET /api/portal/visits/`, `/api/portal/documents/`, `/api/portal/appointments/` | 200, IDs `[2,3]`, `[1]`, `[1]` respectively. Own `GET /api/portal/visits/2/` contained neither the private note field nor the fictional note text. |
| Patient `GET /api/portal/visits/5/`, `/api/portal/documents/2/download/`, `/api/portal/documents/2/thumbnail/`, `/api/prescriptions/3/pdf/`, `/api/prescriptions/1/pdf/` · `DELETE /api/portal/documents/2/` · `POST /api/portal/appointments/2/cancel/` with `{}` | Each 404. Prescription 3 was another patient's and prescription 1 was the signed-in patient's draft. |
| `GET /api/patients/3/` as doctor, reception, admin · admin `GET /api/patients/?archived=true` | 404, 404 and 200 respectively. Archive list returned `[3]`. P-03 covers separate archived child querysets suspected from code reading. |
| Admin `GET /api/patients/1/`, `/api/appointments/1/` | 200. Patient detail omitted `blood_group` and `allergies`. Appointment detail omitted `reason` and `visit_id`. |
| Doctor `PATCH /api/visits/2/` with `{"advice":"Audit suggestion"}`, `DELETE /api/visits/2/`, `PUT /api/visits/2/history/` with `{}`, `PATCH /api/visits/2/vitals/` with `{"pulse":72}`, `POST /api/visits/2/complete/` with `{}`, `PATCH /api/prescriptions/2/` with `{"notes":"Audit suggestion"}`, and `DELETE /api/prescriptions/2/` | All 409 for completed records. |
| Admin `DELETE /api/patients/1/`, `/api/staff/3/`, `/api/staff/4/` | 409, 409, 204 respectively. Patient 1 had visits/documents, staff 3 had associated case/appointment activity and staff 4 was unused. |
| Admin `POST /api/audit-logs/`, `PUT`, `PATCH` and `DELETE /api/audit-logs/1/`, with `{}` | Each 405. |
| No CSRF header with the ordinary cookie set. Anonymous `POST /api/auth/login/` and `/api/auth/signup/` · doctor `POST /api/auth/logout/` and `/api/auth/refresh/`, `PUT /api/visits/1/history/` · reception `PATCH /api/visits/1/vitals/` · admin `DELETE /api/staff/4/` · patient `PATCH /api/portal/me/` | Each 403 with `{}`. Matrix attached the matching header to unsafe requests. |
| Anonymous and signed-in roles `GET /api/verify/{valid-fixture-token}/` | 200. Only `valid`, `clinic`, `date`, `patient_initials`, and `doctor_name` were returned. No full patient name, medication, diagnosis or note. |
| Doctor and patient `GET /api/prescriptions/2/pdf/` | 200 and valid WeasyPrint output for both. `pdftotext` found the fictional medicine and omitted the private note text. Each request created its own `EXPORT` audit row with event `prescription_pdf`. |
| Admin `POST /api/staff/3/reset-password/`, `DELETE /api/staff/4/`, `POST /api/patients/1/archive/` and `/api/patients/3/restore/`, `PATCH /api/clinic-settings/` with `{"tagline":"Audit wording"}` · reception `POST /api/patients/1/reset-portal-password/` · patient `GET /api/portal/documents/1/download/` | 200, 204, 200, 200, 200, 200 and 200 respectively. Inspected successful audit rows for staff password reset, staff deletion, archive, restore, settings edit, portal password reset and document download. |

## 4. Validation and state rules

The input observations below are separate from the repository regression suite. See VAL-01–VAL-09 and P-10 for the reported mismatches and source references.

### Form and writable endpoint inventory

Paths in the second column are relative to `/api/`. This is the product UI and Django REST API inventory. Method and role observations appear in the permission matrix.

| Frontend form or action | Writes and validation ownership |
| --- | --- |
| Public login, signup, wizard reauthentication, session refresh, sign out | POST `auth/login/`, `auth/signup/`, `auth/refresh/`, `auth/logout/` · `components/auth/{login-form,signup-form,session-expired-dialog}.tsx`, `apps/accounts/{views,serializers,signup}.py`. |
| Forced or voluntary password change | POST `auth/change-password/` · shared change password/sign-in panels in `components/auth` and `components/profile`. |
| Staff profile details | PATCH `auth/me/`. Name, email, phone and doctor qualification/specialization are edited in `components/profile` · serializer in `apps/accounts/serializers.py`. |
| Staff management and weekly shifts | POST `staff/`, PUT/PATCH/DELETE `staff/{id}/`, POST `staff/{id}/{activate,deactivate,reset-password}/`. Staff dialog, schedule editor, sheet and actions in `components/staff` · schedule, role, identity and profile checks in `apps/accounts/serializers.py`. |
| Clinic card, opening clock, logo and appointment length | PUT/PATCH `clinic-settings/` (JSON details or multipart logo). Inline fields and clock in `components/admin/clinic-{settings,card,clock}.tsx`. Server validation in `apps/clinic/{models,serializers}.py`. |
| Patient registration/edit and registry actions | POST `patients/`, PUT/PATCH/DELETE `patients/{id}/`, POST `patients/{id}/{archive,restore,reset-portal-password}/`. Common patient form and photo picker plus registration allergy rows, with Zod in `lib/patients/form-schema.ts`, server rules in `apps/patients/{serializers,records}.py`. |
| Patient chart history and allergy dialogs | POST `patients/{id}/{allergies,conditions,surgeries,family-history,medications,immunizations}/`, PUT/PATCH/DELETE on each entry, PUT/PATCH `patients/{id}/social-history/`. UI in `components/patients/{entry-dialog,history-card,social-history-card}.tsx`, schemas in `lib/patients/history-config.ts`. |
| Start case or follow-up and steps 1, 2, 3, 5, 6, 7 and 8 | POST `patients/{id}/visits/{start,follow-up}/`, POST `visits/`, PUT/PATCH/DELETE `visits/{id}/`, POST `visits/{id}/complete/`. Vitals, complaints/progress, illness, review, examination/body map, diagnoses, plan, follow-up and private notes are in `components/visits/steps`. Visit lifecycle and sections in `apps/cases/{views,services,serializers}.py`. The UI generally uses partial writes, visit creation is via start/follow-up, and draft deletion is API-only. |
| Wizard step 4 and front-desk vitals | PUT `visits/{id}/history/`, PUT/PATCH `visits/{id}/vitals/`. Wizard updates shared history and a snapshot · reception vitals use the dedicated form in `components/queue/vitals-dialog.tsx`. |
| Prescription builder and template forms | POST `prescriptions/`, PUT/PATCH/DELETE `prescriptions/{id}/`, POST `prescriptions/{id}/apply-template/`, POST `prescription-templates/`, PUT/PATCH/DELETE `prescription-templates/{id}/`. Builder and template menus in `components/prescriptions` · template editing/deletion have no product UI. |
| Staff and portal documents | POST `documents/`, PUT/PATCH/DELETE `documents/{id}/`, POST `portal/documents/`, DELETE `portal/documents/{id}/`. Shared upload and grid in `components/documents`, with file/category/title/notes offered as applicable. Server format, size and ownership rules in `apps/documents` and `apps/portal`. |
| Staff booking, walk-in, queue and status controls | POST `appointments/`, PUT/PATCH `appointments/{id}/`, POST `appointments/{id}/transition/`, POST `appointments/walk-in/`. Booking form, details and queue actions in `components/{appointments,queue}` · slot and transition rules in `apps/appointments/{serializers,services}.py`. |
| Portal appointment request/cancel and profile | POST `portal/appointments/`, POST `portal/appointments/{id}/cancel/`, PATCH `portal/me/`. UI in `components/portal/{book-appointment,portal-appointments,portal-profile}.tsx` · serializers in `apps/portal/serializers.py`. |

### Independent API validation observations

| Rule or workflow | Observed result |
| --- | --- |
| Patient names, age, normalization and date validity | Empty required fields, whitespace-only first name, emoji, short phone, tomorrow’s birth date and a 121-year-old returned field-specific 400s. Registration accepted Hindi and Tamil, collapsed repeated spaces, converted `+91-60123-00001` and `06012300111` to ten digits and stored email lowercase. 29 Feb 2000 returned 201 and 29 Feb 2001 returned 400. With the clock pinned to 23:59 and then 00:00 Asia/Kolkata, the same new day’s birth date returned 400 before midnight and 201 at midnight. JSON numeric input `6012300005` was coerced into the string `"6012300005"` (form schemas are string-based). |
| Duplicate phones and account email | Registration rejected `916012300001` after storing the equivalent `6012300001`. A conflicting edit returned 400, an edit of the same patient by a formatted equivalent returned 200. Staff email could appear on the patient demographics, but the portal login email remained empty. Editing the patient to a unique case-mixed email updated the linked account to lowercase. Staff profile likewise normalized contact data and rejected a case-insensitive account email collision. |
| Public signup | Less than 18 on the clinic day returned 400, exactly 18 returned 201. Repeating the formatted phone or mixed-case email returned 400. |
| Clinic and doctor schedules | No opening days, slot length 25, reversed opening hours, an initially out-of-bounds shift, and overlapping same-day shifts returned 400. Slot length 15, a legitimate shift and a clinic landline with trunk zero returned 200, with zero preserved. Existing shifts remained when closing time was reduced, as in VAL-01. |
| Appointment creation, transitions and concurrency | Past day, outside a shift, more than 500 characters, and future check-in on creation returned 400. A 500-character confirmed booking succeeded. PATCH and transition-action check-in for a future date returned 400 and the action rejected skipping to completed. Moving from 09:00 to 09:15, with 15-minute settings, returned 09:15–09:30. Two concurrent independent front-desk requests for the same 09:30 start returned one 201 and one 400. |
| Vitals and completion | On `PUT /api/visits/1/vitals/`, pulse 19/251, fractional pulse, °F input, temperature with excess decimals, reversed blood pressure and BMI 400 returned 400. Ordinary vitals returned 201 with BMI derived as 24.7. A new draft completion was rejected with steps for vital, complaint and diagnosis. Two simultaneous doctor PATCHes for unrelated fields both returned 200 and persisted. Once the required inputs were recorded, completion returned 200 · a further PATCH and deleting the patient with a visit both returned 409. |
| History, complaint and prescription | Before-birth/future history values and family onset 121 were rejected · onset 120 was accepted. Complaint duration zero and duration without a unit were rejected · one hour was accepted. A visit-day follow-up date was rejected, tomorrow accepted. Start follow-up returned 201 with an unanswered carried Same row, completion still required progress, and explicitly saving Same set the review timestamp and removed the step 2 requirement. Prescription durations 0, 366 and 1.5 were rejected · 365 with `1/2-0-1` was accepted, while `1-1` was rejected. |
| Patient photo | Fictional PNG with 4000 px long edge accepted. A 4001 px PNG and an image over 5 MB returned 400 with the correct field. |

### Validation cases still requiring coverage

- All-field input coverage in every UI, every action and both API update verbs is incomplete. The direct checks above are representative and are separate from code reading. Unexercised cases include expiration while a booking is open, profile social-history/medication/immunization dialogs, every appointment status pair, and walk-in and waiting-room races. Chrome checked two-tab autosave within Vitals and in-place wizard session recovery. Parallel saves in other wizard sections remain unverified.
- Static normalization also differs for Unicode digits (Python Unicode `\d`, JavaScript ASCII `\d`), Unicode length (Python code points, JavaScript UTF-16 units), email syntax (Django EmailField and native/Zod email), and birthday/threshold validation messages. The additional Unicode edge cases are based on source review. Chrome trimmed surrounding whitespace from the native registration email field before Zod validated it. The registration and staff email schemas still check syntax before applying their own normalization. `frontend/src/lib/patients/form-schema.ts:28`, `frontend/src/lib/staff/types.ts:38`.

## 5. Routes, links and usability

### Route and role observations

All 58 frontend `page.tsx` routes were requested in the local production build for anonymous, admin, doctor, reception, patient and forced-password sessions (348 requests). Dynamic routes used IDs belonging to the fictional seed, including an accessible visit and an actual QR token. Chrome also loaded 37 authorized page and role combinations, including profile, patient detail and visit routes. No page exceptions, hydration warnings or failed API responses were observed in that sweep. The matrix below reflects the raw HTML response before hydration when a redirect was streamed.

| Routes | Anonymous | Authorized role | Other signed-in roles | Temporary-password patient |
|---|---|---|---|---|
| `/`, `/about`, `/login`, `/signup`, `/403`, valid `/verify/[token]` | 200 | 200 | 200 | 200 |
| `/admin` and product subpages, excluding labs | 307 to sign-in | 200 for admin | 200 with streamed redirect to `/403` | 200 with streamed redirect to `/change-password` |
| `/doctor` and product subpages | 307 to sign-in | 200 for doctor | 200 with streamed redirect to `/403` | 200 with streamed redirect to `/change-password` |
| `/reception` and product subpages | 307 to sign-in | 200 for receptionist | 200 with streamed redirect to `/403` | 200 with streamed redirect to `/change-password` |
| `/portal` and subpages | 307 to sign-in | 200 for patient | 200 with streamed redirect to `/403` | 200 with streamed redirect to `/change-password` |
| `/profile` | 307 to sign-in | 200 for admin, doctor and reception | Patient redirected to `/403` | Redirected to `/change-password` |
| `/change-password` | 307 to sign-in | 200 | 200 for patient | 200 |
| `/ui` and `/ui/lab/{accent,analytics,analytics/figures,analytics/visits,banner}` | 404 | 404 | 404 | 404 |
| `/admin/lab` and 11 subpages | 307 to sign-in | 200 with a streamed not-found UI and `noindex`. The parent may also stream a redirect to `/admin/lab/day` | 200 with route guard redirect to `/403` · the parent can also stream a redirect to the lab subpage | 200 with route guard redirect to `/change-password` · the parent can also stream a redirect to the lab subpage |

A Next.js 200 for a streamed redirect describes the initial HTML transport. Django’s separate HTTP permission status appears in section 3. Direct anonymous `/403` and dev-only 404 pages generated expected auth-probe 401s in Chrome. `GET /robots.txt` returned 404, `/admin` had no robots metadata, and the valid prescription verify page had `noindex, nofollow` (D07). No TanStack Query Devtools toggle was observed in the sampled production pages, and the built browser chunks had no `DevtoolsPanel`, `tsqd-parent-container` or `TanStackQueryDevtools` string. The production bundle conclusion is limited to these checks.

### Page-level checks and dead ends

| Page or journey | Result |
|---|---|
| Landing and `/about` | Tested all four main marketing anchors from `/about` to `/`. Features, How it works, Portals and FAQ each scrolled to its section, approximately 96 px from the viewport top. Both pages rendered the footer Skiper link. Its `rel=noreferrer` also applies opener isolation. The destination was reachable. Copy discrepancies appear in L03–L04. [Skiper UI](https://skiper-ui.com/), [Chrome external anchor guidance](https://developer.chrome.com/docs/lighthouse/best-practices/external-anchors-use-rel-noopener). |
| Login, change password and sign-out | Each role reached its expected home using the normal first-party rewrite. Temporary password led to the change screen. The smoke suite signed out from all four roles and reached `/login`. The redirect helper limits `next` to the user's role area or staff profile in source (`frontend/src/lib/auth/roles.ts:25–38`). |
| Admin and front desk | Admin staff, patients, clinic settings and audit routes loaded. The admin lacks appointments UI (L01). Front-desk registration and cleanup passed in smoke. The reschedule control and notification limits appear in L02 and L07. |
| Doctor and visit links | Doctor command search in smoke opened a permitted patient's profile and Visits tab. Both a completed case and a draft rendered. `Ctrl+Right` and `Ctrl+Left` changed the wizard step by keyboard. The completed case showed prescription and print controls. The selected compare UI used two fictional visit IDs for the same patient. |
| Patient portal | Visits, appointments, booking, documents, prescriptions and profile were in the route sweep. The smoke patient opened Prescriptions. The booking wizard was keyboard-operable through doctor, day, time and reason, and Tab reached Send request. The test stopped before creating a booking. Its Last visit definition list failed axe (Q02). |
| Welcome slip, WhatsApp and verification | Source shows the welcome slip points to `${window.location.origin}/login` and the WhatsApp link points to the same origin's `/portal` with `rel=noopener noreferrer`. No WhatsApp message was sent. The genuine QR token was rendered at `/verify/[token]` as “Genuine prescription”, with Clinic, Date, Patient initials and Doctor. Hosted base URLs and mobile WhatsApp handoff remain unverified. `frontend/src/components/patients/welcome-slip.tsx:21–31`, `frontend/src/components/prescriptions/prescription-dialog.tsx:76–100`, `backend/apps/prescriptions/verification.py:20–25,45–54`. |
| Session loss and local UI forms | With the wizard open, ending the session normally and editing pulse opened the reauthentication dialog. The value remained visible, and signing in sent the pending save with HTTP 200 and persisted pulse 76 without leaving the case. A normal session end during registration led to login and then a blank registration form (L05). Appointment editors rely on the same fallback in source. |

Stopping only the isolated Django process while the browser had a current session made `/admin` display “Can’t reach the server” and a Try again link. The streamed HTTP response was 200.

### Quick quality pass

`pnpm typecheck`, `pnpm lint`, `pnpm build`, all four Playwright smoke tests and all 256 Django tests passed. Next.js built 64 static or partially prerendered pages and warned that a parent `pnpm-workspace.yaml` outside the Git repository was ignored. Playwright reported a benign NO_COLOR/FORCE_COLOR environment warning. The backend suite took 157 seconds. The smoke suite took 13.7 seconds. These suites supplement the role and input probes.

| Screen | Lighthouse 13.6.0 local mobile performance / accessibility | Axe 4.14.1, both themes at 360, 768 and 1280 px |
|---|---|---|
| Landing `/` | 96 / 100 | No automated violations. Some contrast checks require manual review. Document measured 1 px wider at 360 px. |
| Login `/login` | 98 / 100 | No automated violations. Some ARIA attribute and contrast checks require manual review. |
| Admin `/admin` | 43 / 100 | Label-in-name violations and 25 px overflow at 768 px. Contrast checks require manual review. |
| Doctor `/doctor` | 75 / 100 | Label-in-name violations. Contrast checks require manual review. |
| Reception `/reception` | 78 / 100 | Label-in-name violations. Some contrast checks require manual review. |
| Patient `/portal` | 77 / 96 | Label-in-name and definition-list violations. Some contrast checks require manual review. |

Lighthouse results are one local navigation per screen using its default mobile profile and the fictional dataset. Some runs shared the host with other audit checks. They give a baseline, especially for `/admin` · repeat the timing in isolation before treating the scores as launch budgets. Axe validated all 36 requested viewport/theme combinations and flagged items for manual review. The pass did not certify contrast for all token combinations, every widget state or keyboard-only completion of all workflows. ESLint passed. A source search found no literal product `console.log`, `console.debug`, `TODO` or `FIXME` in `frontend/src` · this does not establish absence of unused exports or dead code.

## 6. Go-live checklist

### Go-live sequence

| Order | Status | Required outcome and owner input |
| --- | --- | --- |
| 1. Separate demo and clinic | **Needs owner input** | Decide whether this release is a public college demo or a real clinic deployment. The footer says the site uses demo data only (`frontend/src/components/app/site-footer.tsx:83–85`). Use separate databases, media, domains, secrets and credentials for the two purposes. For a patient-facing release, provide the clinic’s legal name, privacy/grievance contact, approved notices and terms, who may view records, approved retention and backup periods, and incident and rights-request owners. For a public demo, replace the `/about` team and institution placeholders using approved names, or omit them. |
| 2. Resolve report findings | **Missing** | Fix the High blockers and rerun the relevant role and workflow tests. Decide whether documents should be explicitly shared before patients can view a staff upload. Document the workflow the clinic approves. |
| 3. Fund durable services | **Needs owner input** | Provide the production service accounts, paid compute and PostgreSQL or approved equivalents, region and processor approval, private media storage, and a shared cache for enforcement across workers. Configure encrypted backups, record recovery time and data loss objectives, and test restoring the database and corresponding uploads together. An internal Render DB connection must require TLS, and any externally accessible database connection must be restricted. [Render backups](https://render.com/docs/postgresql-backups), [Render persistent disks](https://render.com/docs/disks). |
| 4. Build and release Django | **Done locally, hosted checks missing** | `check --deploy` passed locally. All 46 migrations applied on a fresh local PostgreSQL 18.7 database, and `makemigrations --check --dry-run` returned no changes. Gunicorn accepted the WSGI application and the configured two-worker, 60-second settings via `--check-config`. A small PDF rendered using host Pango and WeasyPrint, and WhiteNoise generated a static manifest when given a synthetic DB URL. Fix D01 and prepare a reviewed release revision. At audit time the working tree included production configuration absent from the tracked `main` tip. Build the Docker image from the release revision, then confirm clean base image build, packages, `collectstatic`, migration on PostgreSQL 16, the application boot, and a fictional prescription in the container. Current CMD migrates before Gunicorn starts · configure a single pre-deploy migration step on paid Render and test compatible rollbacks. [Render release commands](https://render.com/docs/blueprint-spec#predeploycommand). |
| 5. Configure hostnames and barriers | **Needs owner input** | Provide the production frontend and API hostnames and TLS/DNS access if using a custom domain. Set the variables below. Separate ordinary clinic ADMIN accounts from Django `is_staff`/superuser access, which can see medical data. Keep a named break-glass account and restrict the Django admin to the approved operators and ingress. Production routes were verified locally to reject anonymous `/api/docs/` and `/api/schema/`, while ordinary ADMIN can use Swagger and cannot use Django admin with the JWT cookie alone. |
| 6. Verify hosted browser flows | **Missing** | After a staging deployment, use only fictional accounts to verify first-party cookie and CSRF behavior over Vercel → Render, `Origin`, cookie rotation and logout, health failures, real client IP in audit logs and throttles, origin restrictions on the backend and provider request-size/time limits for a 10 MB document and PDF. Confirm `NEXT_PUBLIC_SITE_URL` points to the public origin and that Open Graph images and prescription QR links use the approved domain. Set indexing controls for auth and private surfaces. Hosting behavior was not verified because this is a report-only audit without deployed environments. [Vercel rewrite behavior](https://vercel.com/docs/routing/rewrites), [Vercel forwarded headers](https://vercel.com/docs/headers/request-headers), [Render proxy behavior](https://render.com/docs/web-services). |
| 7. Recovery, monitoring and credentials | **Needs owner input** | Supply the uptime alert recipients and error-monitoring account if used. Filter medical data, tokens and identifiers from monitoring payloads and restrict log access with a defined retention period. Choose and document supervised portal/staff password recovery or implement verified email and reset delivery with a sender domain, transactional mail provider and support contact. |

### Production configuration and environment inventory

| Setting | Required value or observed default | Example and deployment state |
| --- | --- | --- |
| `DJANGO_SETTINGS_MODULE` | `config.settings.prod` for hosted Django. `manage.py` defaults to dev and WSGI/ASGI default to prod. | Backend example documents it, and the Dockerfile and Render set it. `backend/.env.example:30–33`, `backend/manage.py:9`, `backend/config/wsgi.py:6`, `backend/config/asgi.py:6`, `render.yaml:20–21`. |
| `DJANGO_SECRET_KEY`, `DJANGO_DEBUG` | Secret is mandatory. Use a generated secret in the host secret store. Production sets `DEBUG=False` · local dev settings force `True`. | Both appear in the backend example, and Render generates the secret. `backend/.env.example:1–4`, `backend/config/settings/base.py:10–12`, `backend/config/settings/dev.py:4`, `backend/config/settings/prod.py:11`, `render.yaml:22–23`. |
| `DATABASE_URL` or `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT` | For production set `DATABASE_URL` with an approved database and TLS. Separate fields are local fallback. `DB_PASSWORD` is required when `DATABASE_URL` is empty, even for `collectstatic`. | All represented in the backend example. Blueprint injects the bare provider URL, and Docker build currently supplies neither branch. `backend/.env.example:6–13`, `backend/config/settings/base.py:75–89`, `render.yaml:24–27`, `backend/Dockerfile:19–20`. |
| `DJANGO_ALLOWED_HOSTS`, `RENDER_EXTERNAL_HOSTNAME` | Populate exact API host(s). Render provides its external host automatically, which prod adds to the list. | Standalone `RENDER_EXTERNAL_HOSTNAME` is provider-managed and absent from the sample. `backend/.env.example:4`, `backend/config/settings/prod.py:13–17`, `render.yaml:28–29`. |
| `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS` | Comma-separated exact HTTPS frontend origins. CORS allows credentials. Set preview/test origins separately, if used. | Both in backend example and marked to fill on Render. `backend/.env.example:15–16`, `backend/config/settings/base.py:206–208`, `render.yaml:30–33`. |
| `FRONTEND_URL` | Canonical frontend HTTPS URL, used by completed-prescription QR links. Defaults to localhost. | Backend example documents it. Render requires a dashboard value. `backend/.env.example:18–19`, `backend/config/settings/base.py:157–158`, `backend/apps/prescriptions/verification.py:25`, `render.yaml:34–35`. |
| `TRUSTED_PROXY_COUNT`, `TRUST_FORWARDED_FOR`, `VERCEL`, `NEXT_RUNTIME` | Django defaults to one hop and the Blueprint uses two. Verify the real hosted chain and use provider-controlled ingress. `TRUST_FORWARDED_FOR=1` is a self-host override for a proxy that sanitizes headers. `VERCEL` and `NEXT_RUNTIME` are injected by the platform/runtime. | Backend documents the count. Frontend example omits the optional override. `backend/.env.example:25–28`, `backend/config/settings/base.py:127–131`, `frontend/src/instrumentation.ts:1–15`, `frontend/src/proxy.ts:24–33`, `render.yaml:36–37`. |
| `DJANGO_SECURE_SSL_REDIRECT`, `DJANGO_HSTS_SECONDS`, `DJANGO_LOG_LEVEL` | Production redirect defaults true, health is exempt, HSTS defaults 31,536,000 seconds with subdomains and preload, console log level defaults INFO. | The first two are documented in the example, log level is omitted. Review preload and all subdomains before enabling the production default. `backend/.env.example:30–33`, `backend/config/settings/prod.py:19–32,60–65`. |
| `PORT`, `WEB_CONCURRENCY` | Runtime port set by Render, Docker fallback 8000. Two workers by Docker default and Blueprint. | Not in the backend example. `backend/Dockerfile:25–27`, `render.yaml:38–39`. Docker also sets `PYTHONDONTWRITEBYTECODE`, `PYTHONUNBUFFERED` and `PIP_NO_CACHE_DIR` · these are runtime/build controls. |
| `BACKEND_URL`, `NEXT_PUBLIC_SITE_URL` | Exact Render API origin (server only), exact frontend public HTTPS origin (metadata). Both default to local addresses. | Both in the frontend example. `frontend/.env.local.example:1–6`, `frontend/next.config.ts:3,29–41`, `frontend/src/lib/auth/session.ts:20–32`, `frontend/src/app/layout.tsx:22–36`, `frontend/src/components/app/backend-status.tsx:26`. |
| `NODE_ENV` and test-only `E2E_BASE_URL`, `PW_CHANNEL`, `E2E_PATIENT` | Runtime controls dev-only behavior. Playwright defaults `E2E_BASE_URL` to localhost and `E2E_PATIENT` to current-year patient `0002` · `PW_CHANNEL=chrome` selects installed Chrome. | These are test/runtime variables, absent from the frontend app example. `frontend/playwright.config.ts:19,26`, `frontend/e2e/smoke.spec.ts:9`, `frontend/src/app/ui/page.tsx:17`, `frontend/src/app/(app)/admin/lab/layout.tsx:14`. |

Production test-client evidence used a synthetic API host, a synthetic accepted frontend origin and an isolated audit database. `GET /api/auth/csrf/` with that Origin returned 200 and its `Access-Control-Allow-Origin`, HSTS and CSP headers. One normal `POST /api/auth/login/` as a fictional app ADMIN returned 200, with host-only Secure `access` and `refresh` cookies, both HttpOnly, SameSite Lax, Path `/`, with 900- and 604,800-second lifetimes. The CSRF cookie was Secure, Lax and readable by the frontend. `GET /api/docs/` and `/api/schema/` returned 401 anonymous and 200 for the app ADMIN. `GET /admin/` returned 302 to the Django login for both, and anonymous `GET /media/example.jpg` returned 404. Production Django config explicitly enables manifest WhiteNoise, `X-Frame-Options: DENY`, secure cookies, same-origin referrer and opener policy, and CSP. Django HTML CSP currently allows inline/eval scripts for Unfold and Swagger UI and is configured on Django, not in the Next.js page response. Timezone is `Asia/Kolkata`. `backend/config/settings/base.py:100–112`, `backend/config/settings/prod.py:19–64`, `backend/config/urls.py:21–33`, `backend/apps/accounts/cookies.py:8–26`.

The Render filesystem mount option preserves original data with a paid `/app/media` disk and needs a deployment configuration change. Private object storage needs the storage dependency, bucket credentials and `STORAGES["default"]`. The existing photo/document/logo streaming and PDF embedding use Django file handles rather than local paths. Validate file cleanup and ensure signed storage URLs never appear in staff/profile serialization. The PDF bytes use Django cache with a 24-hour TTL under the rendered-content hash · the application does not persist them as files. Eviction regenerates PDFs provided the underlying database and original logo/signature survive. `backend/config/settings/base.py:105–112`, `backend/apps/documents/views.py:54–58`, `backend/apps/patients/views.py:264–270`, `backend/apps/clinic/views.py:64–69`, `backend/apps/prescriptions/pdf.py:32–37,93–106`.

### Git secret review

Inspected 22 reachable commits (1,004 distinct text blobs) and 593 worktree text files using redacted patterns for private keys, provider tokens, OAuth client IDs, PostgreSQL URLs and deployment assignments. Compared nonempty current local Django secret and database password values against the scanned text without printing them. Only the local DB password matched tracked SQL, in D09. Both committed `.env` files in history are example files. Documented public demo/test credentials and placeholder examples were also found. No production secret, configured Django secret or provider token matched this scan. Git objects outside reachable refs, untracked ignored files other than the two exact-value inputs, provider dashboards, binary files and lockfiles were outside its coverage.

### India health-data launch scope

- The November 2025 commencement notification stages the DPDP Act. The core processing, notice, consent, duties and rights provisions are on the 18-month tranche in May 2027. By 3 December 2026 other tranches had already commenced. Prepare for the core obligations now. Confirm the clinic's status, the current IT Act/SPDI regime, and sector or state obligations with the clinic’s legal adviser before taking any real patient data. SPDI rules identify health conditions and medical records as sensitive. [DPDP Act commencement notification](https://www.meity.gov.in/static/uploads/2025/11/c56ceae6c383460ca69577428d36828b.pdf), [Digital Personal Data Protection Rules 2025](https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf), [India SPDI Rules Gazette](https://meity.gov.in/sites/upload_files/dit/files/GSR313E_10511%281%29.pdf).
- Provide a plain-language, clinic-specific notice describing data categories, purposes, processors and hosting locations, contact details, rights and how to withdraw consent where applicable. Document the processing basis for clinic collection, validate parent/guardian handling for minors registered at the desk and their portal accounts, and define data-access, correction, erasure, suspected breach, complaint and vendor procedures. Record notice version and acceptance where needed. Coordinate database, document, audit and backup retention with medical and legal retention rules. The NMC readopted the 2002 rules in August 2023, whose three-year language specifically covers indoor patients. CaseFlow is general-medicine outpatient software, so confirm the schedules that apply to this clinic and each record class. [NMC 2002 regulations](https://nmc.org.in/page/rules-regulations-rules-regulations-of-erstwhile-mci-code-of-medical-ethics-regulations-2002), [NMC August 2023 Gazette](https://www.nmc.org.in/wp-content/uploads/2026/02/NationalMedicalCommissionRegisteredMedicalPractionerProfessionalonduct.pdf).

### Component licences

- `SiteFooter` renders visible “Animations: Skiper UI” in the marketing layout. Header source and licence notes were found for `text-roll`, `mouse-follow-card`, `animated-icons`, `stacked-cards`, `scroll-reveal-text` and `theme-toggle`. Watermelon technique references are present for the command menu, tabs, action button and choice chips. Keep the footer credit and component-source notes, and maintain the upstream licence notices for substantial copied code. `frontend/src/components/app/site-footer.tsx:59–68`, `frontend/src/app/(marketing)/layout.tsx:18–24`, `frontend/src/components/fx/text-roll.tsx:4–9`, `frontend/src/components/shell/command-menu.tsx:11–16`. [Skiper component attribution terms](https://skiper-ui.com/v1/skiper58).
- React Bits appears as a registry entry. No React Bits imports or attributed source copies were identified in `frontend/src` · registry configuration alone adds no component to the application. When copying a component its upstream licence permits use within a product, requires retaining notices, and restricts redistribution of the components themselves. `frontend/components.json:24–27`. [React Bits licence](https://github.com/DavidHDev/react-bits/blob/main/LICENSE.md).

### Progress-log dispositions

These are classifications of each `Unfinished` note in `AGENTS.md:325–377` against the current checkout. “Already fixed” describes changes visible in the checkout. “Fine to ship” means the remaining limitation need not stop the stated release. Launch gates for a real clinic are called out separately.

| Note | Disposition |
| --- | --- |
| Phase 1, line 325 | **Already fixed** — Simple JWT, drf-spectacular and django-filter are wired into `backend/config/settings/base.py`. |
| Phase 2, line 326 | **Already fixed** — API routes and audit writers exist. See `backend/config/urls.py` and `backend/apps/audit/mixins.py`. |
| Phase 3, line 327 | **Already fixed** for local Next.js in source. **Blocks real-clinic launch** until actual Vercel → Render and direct API ingress give trustworthy audit and throttle IPs. `frontend/src/instrumentation.ts:1–15`, `backend/apps/core/utils.py:8–14`. |
| Phase 4, line 328 | **Already fixed** — Skiper components and Playwright exist. **Fine to ship** — Vengeance UI is unnecessary, and the health endpoint is backend-only by design. |
| Palette change, line 329 | **Already fixed** — Aurora/Spotlight were removed. |
| Palette v2, line 330 | **Already fixed** — Aurora/Spotlight removed. **Fine to ship** — retained small-control treatment is a visual refinement subject to contrast checking. |
| Component upgrade, line 331 | **Already fixed** for footer credit. **Fine to ship** for calendar day styling. |
| Component polish, line 332 | **Already fixed** — Skiper credit appears in public footer. |
| Cleanup, line 333 | No outstanding item recorded. |
| Phase 5, line 334 | **Blocks launch of public marketing copy** until placeholders are replaced or omitted and 12-step marketing wording is reconciled with the eight-step product. `frontend/src/content/about.ts:10–23`, `frontend/src/components/landing/content.ts:30–58`, `frontend/src/lib/visits/clinical.ts:28–37`. **Fine to ship** — deliberate CSS tile loops, original components used instead of Vengeance UI, and the committed log's R3F deprecation note if still present. The separate auth heartbeat Lottie exists. |
| Phase 5 follow-up, line 335 | **Fine to ship** — BlurFade is dev-only and ActionButton is an adapted Watermelon button under the stated sourcing exception. |
| Phase 6, line 336 | **Already fixed** — core role pages, live search, backend temporary-password enforcement, patient demo logins and Playwright exist. **Fine to ship** — notifications are still a placeholder if removed from production marketing/UI claims or treated as deferred. **Blocks real-clinic launch** until client IP is verified on Vercel and Render. |
| Phase 7, line 337 | **Already fixed** — Visits/Documents tabs and Playwright. **Fine to ship** — photo replacement without remove is a deferred product feature, subject to a clinic-managed privacy request process. Doctor-only allergy edits are the current role rule. |
| Demo logins, line 338 | No outstanding item recorded. Production demo-seed separation is tracked separately in D03. |
| Dashboard redesign, line 339 | **Already fixed** — dynamic figures and live cards exist. **Fine to ship** — React Bits remains registry-only. |
| Phase 8, line 340 | **Already fixed** — step 7 prescriptions, follow-up progress, and Playwright. **Fine to ship** — ICD-10 free text, no discard-draft control, and ordinary text-field keyboard behavior remain deferred UX. |
| Phase 9, line 341 | **Already fixed** — prescriptions are on the visit record, and Playwright exists. **Fine to ship** if the clinic accepts the workarounds for accidentally starting a short follow-up and diagnoses requiring re-entry. Escalate if their workflow requires direct conversion. |
| Phase 10, line 342 | **Already fixed** — patient portal prescriptions, WhatsApp destination route, clinic logo upload and Playwright. Actual hosted link still needs verification. **Fine to ship** — missing template rename/delete or staff profile signature upload if the clinic accepts the operator workflow. PDF uses system fonts by design. |
| Phase 11, line 343 | **Already fixed** — Playwright. **Fine to ship** — walk-ins appear outside the slotted grid, rescheduling remains API-only, and automated notifications are absent if the clinic uses an agreed manual workflow. **Blocks real-clinic launch** until the clinic approves the patient visibility of every staff-uploaded document or a share control is added. |
| Admin powers, line 344 | **Already fixed** — Clinic settings and Audit log. **Fine to ship** — cancelled bookings are not automatically restored, and booking UI can remain with reception if that is the accepted workflow. **Blocks real-clinic launch** until the unrestricted Django superuser is limited to authorized break-glass operators. |
| Phase 12, line 345 | **Blocks launch** — full Docker image build remains outstanding, and the free database and disk are unsuitable for clinical use. **Fine to ship** — an outdated complaint label in synthetic seed data and the lack of historic Lighthouse/axe coverage do not independently block, but check the actual findings and disclose current coverage. Hosting remains deliberately unperformed. |
| Redesign chunk 1, line 348 | **Already fixed** for dashboard, rota, audit, clinic settings and patients-list pieces replaced later. **Fine to ship** — other visual plans and lab-only heat tokens can remain parked. Synthetic sparsity does not warrant fabricated case counts. |
| Admin dashboard, line 349 | **Already fixed** — redesign items are present. **Fine to ship** — missed bookings still computes the comparison with a zero prior rate even when there were no bookings (`frontend/src/components/analytics/kpi-ledger.tsx:218–233`). |
| Dashboard piece by piece, line 350 | **Already fixed** for the next chosen dashboard pieces. **Fine to ship** — rejected mockups remain in the development lab, and full complaint labels are available through the widget caption. |
| Recent activity, line 351 | **Already fixed** — staff and clinic cards and the banner exist. **Fine to ship** — alternate mockups remain in the development lab. |
| Staff page, line 352 | **Already fixed** — clinic settings and banner redesigns. **Fine to ship** — reception has no shift model if the clinic approves the displayed opening-hours assumption. |
| Audit log, line 353 | **Already fixed** — clinic settings and banner. **Fine to ship** — optional alternative trails UI deferred. |
| Patient list, line 354 | **Already fixed** — clinic settings and banner. |
| Clinic settings, line 355 | **Already fixed** — admin banner uses the current art and layout. |
| Profile options, line 356 | **Already fixed** — staff badge profile supports editing. **Fine to ship** — signature upload remains an operator task. |
| Profile, line 357 | **Fine to ship** — alternative profile concepts are dev-only and signature workflow is unchanged. |
| Sign-up, line 358 | **Fine to ship.** **Blocks real-clinic launch** until a supported patient identity and recovery process is documented and tested. Self-service email verification and reset are absent. |
| Doctor care, line 359 | **Fine to ship** — reception booking or doctor registration is the care-access rule. “Last seen” reflects clinic-level visit history, which should be worded accordingly. |
| Doctor banner, line 360 | **Already fixed** — reception lavender and portal olive art were added. |
| Reception banner, line 361 | **Already fixed** — patient portal olive drawing. |
| Patient portal banner, line 362 | No outstanding item recorded. |
| Landing accent demo, line 363 | **Already fixed** — marketing layout uses ochre. The original clay remains a comparison in the dev lab. |
| Landing accent round 2, line 364 | **Already fixed** — ochre selected and applied. |
| Ochre on public pages, line 365 | **Already fixed** — subsequent site-wide brand accent applies to auth pages. Clay retains product status/data meanings. |
| Live ochre match, line 366 | **Already fixed** — see site-wide accent rollout. |
| One ochre, line 367 | **Already fixed** — see site-wide accent rollout. |
| Ochre site-wide, line 368 | No outstanding item recorded. |
| Ochre follow circle, line 369 | No outstanding item recorded. |
| Pine follow circle, line 370 | No outstanding item recorded. |
| Darker pine circle, line 371 | No outstanding item recorded. |
| Cursor options, line 372 | **Already fixed** by the later decision to use the system cursor everywhere. |
| Site cursor, line 373 | **Already fixed** — custom cursor removed, eliminating its per-page stutter and enlarged-cursor mismatch. |
| Cursor revert, line 374 | No outstanding item recorded. |
| Audit fixes, line 375 | **Fine to ship for the synthetic demo**. The real-clinic launch should address or explicitly accept losing unsaved patient-registration and booking drafts on session expiry. See the workflow findings. |
| Validation audit, line 376 | **Fine to ship.** **Blocks real-clinic launch** until a patient recovery process is in place and changes to opening hours can no longer silently leave invalid shifts. |
| Performance fixes, line 377 | **Fine to ship** — historical headless CPU figures for decorative motion are recorded · the actual reduced-motion and interactive behavior belong in the quality pass. |

Admin account control review found that the product staff queryset contains doctors and receptionists only, and the staff serializer rejects role changes to an existing account. The ordinary app-admin fixture was distinct from a Django superuser. An explicit admin self-deactivation or demotion attempt was left to source review. `backend/apps/accounts/views.py:318–339`, `backend/apps/accounts/serializers.py:273–278`.

## 7. Verification limits

- The permission matrix is an independent local route and role test with documented roles and fictional records. Suspected (code reading) findings identify the relevant permission or validation code. Adversarial execution, including cross-tenant enumeration, injection/XSS, upload path traversal or hostile files, forwarded-header spoofing, mass-assignment bypass, crafted redirects and token tampering/replay, was outside the live scope. Unprobed matrix cells are marked explicitly. The report gives source locations and remediation for identified gaps.
- The route matrix covers raw HTML for all roles. Chrome checked ordinary authorized destinations and selected interactions. It did not click every conditional link or button with every role, theme and record state. Backend stopped behavior and session-end paths are recorded only where exercised. A natural 15-minute token expiry and every new-record/empty-state combination were not timed end to end.
- Boundary checks were representative across the main input types and ordinary workflows. They did not cover every case for every field and every method, all live browser/server message pairings, or every start, check-in and update race. The full browser validation evidence available is listed in section 4.
- Hosted deployment, Docker and credentials limits follow below. The release gate is for real patient data. A college demo still needs isolated fictional records and a working deployment build.

- No Docker, Podman or compatible container runtime was installed. I could verify the missing build environment, static collection, WSGI import and WeasyPrint on the Mac host. Linux build/package availability, container startup and production PostgreSQL 16 were not verified.
- Vercel and Render were intentionally not deployed. Provider ingress restrictions, secure cookies and CSRF end to end, PDF link domains, Open Graph, actual forwarded client IP, hosted file size and timeout behavior, TLS negotiation, backups, restores and hosted alerts were not verified.
- Sender domain/mail service, production service accounts and the clinic's legal approvals were outside this report-only environment. Email verification/reset were not verified.

## 8. Audit records and cleanup

- Browser and smoke database `caseflow_audit_browser_20261203` held 30 fictional seed patients, six demo logins, 65 visits, 71 appointments, clinic settings, schedules, drug and prescription data, and test audit and token rows. The suite registered and deleted `Smoke Test` and its linked login, and the verification query returned zero `Smoke Test` records. The rejected `Audit Sessionpatient` form produced zero records. The wizard session check changed the pulse of an existing fictional draft. The database was dropped and confirmed absent. The two browser audit servers were stopped. The existing workspace servers continued running. The generated frontend build was rebuilt with local defaults to restore the normal rewrite settings.
- Permission database `caseflow_audit_permissions_cf_1203` held `Audit Testpatient`, `Audit Otherpatient`, `Audit Forrestore` and eight users (`audit_admin`, `audit_doctor`, `audit_colleague`, `audit_unused`, `audit_reception`, `audit_portal`, `audit_otherportal`, `audit_temporary`). Related test rows comprised two doctor profiles, seven shifts, one clinic record and logo, one patient photo, two appointments, five visits, one vitals row, seven history rows, three prescriptions with one item, one drug, one template, two PNG documents and audit or token rows. Both that database and the Django suite's own database were confirmed absent after cleanup. Temporary media was deleted.
- Validation database `caseflow_audit_validation_986943` held nine fictional Audit patients, eleven staff and portal accounts, three visits, two appointments, two shifts, two complaints, two diagnoses, one progress row, one family history row, one prescription and item, two vitals sets, one clinic setting, one stored fictional photo and audit or token rows. It was dropped and confirmed absent. Its test services, media and helper copies were removed. A validation tool briefly relinked ignored `node_modules` entries to its temporary copy. The workspace links and generated command shims were restored and local Next.js resolution was rechecked.

- Created disposable database `caseflow_audit_deploy_7942`, migrated it and used one app ADMIN fixture `Audit Testaccount` (`audit-deployment-fake`) in a rolled-back transaction. It had no `is_staff` or superuser permission. Its login and audit rows were rolled back with it. Verified zero account rows before dropping the database, then verified the database was absent. No demo seeding or clinical fixture changes were performed for this audit track.

## 9. Resolution (4 December 2026)

Worked through for a college demo deployment (fictional patients only). Backend fixes carry tests in `backend/apps/core/tests_launch.py` and `backend/apps/appointments/tests_rules.py` (272 tests pass).

| ID | Status | What changed |
|---|---|---|
| P-01 | Fixed | No `/media/` route even in development; the doctor signature is upload-only. |
| P-02 | Fixed | Duplicate check searches active patients (all for the admin); doctors get details only for their own patients and a count for others. |
| P-03 | Fixed | Archived patients' documents, prescriptions, bookings and queue rows are hidden from staff reads. |
| P-04 | Not changed | The admin's complaint bridge is the owner's chosen design; revisit before any real-clinic use. |
| P-05 | Fixed | Vitals summaries for doctors follow the visit visibility rule (no colleague's draft). |
| P-06 | Fixed | `private` field names are scrubbed when written and when served. |
| P-07 | Fixed | History and vitals treat every safe method (HEAD included) as a read. |
| P-08 | Fixed | SimpleJWT `CHECK_REVOKE_TOKEN`: a password change or reset ends other sessions at once. |
| P-09 | Not changed | Telling a patient their mobile is already registered is deliberate (sign-up is limited to 10 an hour). |
| P-10 | Fixed | `source` can't be set to or from `WALK_IN` on ordinary bookings. |
| P-11 | Fixed | Swagger allows GET/HEAD only (OPTIONS is 405). |
| P-12 | Not changed | A temporary-password session may refresh so it can finish changing its password; nothing else is reachable. |
| VAL-01 | Fixed | New opening hours are refused while a shift falls outside them; slots are cut to the hours. |
| VAL-02 | Fixed | The server sets a booking's end (one slot); changing only the end is refused. |
| VAL-03 | Fixed | One `yearsBetween` helper, as Django's, for registration and sign-up. |
| VAL-04 | Fixed | The vitals step sends only changed fields; the merged row is checked under the visit lock. |
| VAL-05 | Fixed | Fractions, extra decimals, duration 0 and bad prescription days are refused with Django's messages, never rounded or dropped. |
| VAL-06 | Fixed | Invalid input is held (not sent, kept when the step reopens) and listed before Complete. |
| VAL-07 | Fixed | Follow-up dates and quick choices count from the visit's own day. |
| VAL-08 | Fixed | Both history editors use the birth date for years and dates, with Django's messages under the field. |
| VAL-09 | Fixed | Missing registration fields and the under-18 message use the same words on both sides. Django's extra password checks stay server-side. |
| D01 | Fixed | `collectstatic` gets a placeholder `DATABASE_URL` in that build step; checked without `.env`. |
| D02 | Documented | Free disk and free database limits, and "a demo, not a clinic", in `docs/DEPLOY.md`. |
| D03 | Fixed | `seed_demo` refuses to run outside DEBUG without `--demo-site`; runbook updated. |
| D04 | Fixed | Health is 503 with `db: false` when the database is down. |
| D05 | Partly | Demo note on `/signup`; a real clinic's notice, consent records and rights process stay with the clinic. |
| D06 | Fixed | Production uses a database cache shared by every worker (`createcachetable` at start). |
| D07 | Fixed | `/robots.txt`; noindex on the staff area, portal and change-password. |
| D08 | Fixed | `sslmode=require` on `DATABASE_URL` in production (`DATABASE_SSLMODE` to override locally). |
| D09 | Fixed | The password is a psql variable; rotate the local password, which remains in git history. |
| L01 | Fixed | `/admin/appointments` with the shared board; no reason row for the admin. |
| L02 | Fixed | Reschedule (day + free slot) for requested and confirmed bookings. |
| L03 | Open | Needs the real college and team details for `/about`. |
| L04 | Fixed | Landing copy reads the wizard's steps (8, follow-ups 5) and review systems (11). |
| L05 | Fixed | In-place sign-in on registration and booking; the form is sent again afterwards. |
| L06 | Fixed | The proxy returns 404 for `/admin/lab` in production. |
| L07 | Fixed | The placeholder bell is hidden. |
| Q01 | Fixed | Account and search button names include their visible text. |
| Q02 | Fixed | The date line sits outside the definition list. |
| Q03 | Fixed | Doctor rows stack below `lg`; the admin dashboard is 768 px wide at 768 px. |
