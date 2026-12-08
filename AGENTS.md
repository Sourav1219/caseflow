# CaseFlow — Patient Case Taking Software (college project)

Purpose: a clinic web app for general-medicine patient case taking (structured history taking),
visits and follow-ups, prescriptions, appointments and a patient portal. Django is the main backend
and must stay clearly visible: models, Django REST Framework API, Django admin.

## Repo layout
```
caseflow/
  backend/   Django project (package "config"; apps live in backend/apps/)
  frontend/  Next.js app (src/ directory, App Router)
```

## Backend
Python 3.13, Django 6.0, djangorestframework, djangorestframework-simplejwt (JWT stored in
httpOnly cookies, never localStorage), drf-spectacular (Swagger at /api/docs/), django-filter,
django-cors-headers, django-unfold (admin theme), Pillow, WeasyPrint, qrcode, python-decouple,
psycopg[binary]; production: gunicorn, whitenoise, dj-database-url. Database: PostgreSQL 16+. Time zone Asia/Kolkata. API base path /api/.

## Frontend
Next.js 16 (App Router, TypeScript strict), React 19, Tailwind CSS v4, shadcn/ui, motion
(import from "motion/react"), gsap + @gsap/react (ScrollTrigger), lenis, @react-three/fiber +
@react-three/drei (landing hero only), @lottiefiles/dotlottie-react, @tanstack/react-query,
react-hook-form + zod, @tanstack/react-table, recharts (via shadcn charts), sonner, cmdk,
lucide-react, next-themes, date-fns. Package manager: pnpm.
The browser always calls /api/... on the Next.js origin; next.config.ts rewrites /api/:path* to
Django (BACKEND_URL, default http://localhost:8000) so auth cookies stay first-party.

## Roles (User.role): ADMIN, DOCTOR, RECEPTIONIST, PATIENT
- RECEPTIONIST: patients' demographics, appointments, queue, vitals. Never clinical notes.
- DOCTOR: everything clinical, for their own patients only (`apps/cases/care.py`, enforced in Django):
  patients they have a visit or a non-cancelled booking with, or registered themselves. Their patient
  list, search, bookings, queue, drafts and documents are theirs alone (another doctor's patient or
  booking is a 404); a shared patient's earlier completed visits by colleagues are readable (labelled),
  never another doctor's draft, and only a visit's own doctor can change it or its prescription.
  Creating a visit, booking or uploading a document is limited to the same patients (never a way into
  someone else's chart), and a doctor books only into their own diary.
  Reception serves the whole clinic (user's choice); patients see only their own records (`apps/portal`).
- PATIENT: only their own records, never doctor_private_notes, never other patients.
- ADMIN: runs the clinic: staff accounts (add, edit, deactivate, reset password, delete if never
  used), patient details (register, edit, archive, restore, delete if no medical records),
  appointments, clinic settings, analytics, audit log. Never medical data: no visits, notes, history,
  allergies, blood group, vitals, visit dates, prescriptions or documents (`CLINICAL_ROLES` is doctors
  only; `CARE_TEAM` = doctor + receptionist for vitals, the allergy alert and documents; patient
  serializers drop `ADMIN_HIDDEN_FIELDS` for the admin; frontend `canSeeMedical`).
Every permission is enforced in Django on every request; the frontend only hides UI.

## Field rules (validation)
One set of rules for every form and endpoint: Django `apps/core/validators.py` (+ `apps/core/dates.py`), mirrored
with the same messages in frontend `lib/validation.ts`. Mobile numbers are Indian only (+91): 10 digits starting
6-9, separators and one leading +91/91/0 ignored, stored as the 10 digits (duplicates caught in any format);
emergency contact and staff phones the same (optional); the clinic phone may be a landline (10 national digits,
2-9 first, a typed trunk 0 kept). Personal names: letters in any script with their marks (Hindi, Tamil), single
spaces, hyphens, apostrophes (' or ’) and full stops; no digits, emoji or symbols. Emails are trimmed and
lower-cased; an account email is unique (case-insensitive); a patient's portal login takes the patient's email
only when no other account uses it (`patients/portal.login_email`) and follows edits (`sync_login`). Ages up to
120. Vitals have hard limits (`VITAL_LIMITS` in `cases/serializers.py` and `lib/visits/clinical.ts`: BP 50-300 /
20-200 with systolic above diastolic, pulse 20-250, 30-45 °C with a °F hint, RR 4-80, SpO2 50-100, 0.5-350 kg,
30-250 cm, BMI 8-100; whole numbers for BP, pulse, RR and SpO2, 1 decimal for °C and cm, 2 for kg: `VITAL_DECIMALS`,
refused, never rounded; systolic/diastolic and BMI are also checked on the merged row when one vital is sent); the
softer RULES only flag. History years 1900 (or birth) to now, dates not future or before birth (both history editors
pass the birth date), age at onset 0-120; complaint durations 1-999 with a unit; follow-up after the visit's own day
(started, else created), not today; prescription duration 1-365 days, frequency m-a-n (1-0-1, 1/2-0-1) or a short
note in words; doctor shifts within opening hours (and new opening hours are refused while a shift falls outside
them; slots are also cut to the hours); at least one opening day, slot lengths 5/10/15/20/30/45/60; a booking is
exactly one slot (the server sets its end), at most a year ahead (the portal 60 days); booking reasons up to 500
characters; patient photos up to 5 MB and 4000 px. Free text has a ceiling (`TEXT_MAX` 4000 for notes, narratives and
advice, `ADDRESS_MAX` 500, review-of-systems notes 1000; the shared Textarea caps at TEXT_MAX) and visit lists a count
(`LIST_LIMITS`: 20 complaints, 20 diagnoses, 30 body-map markers with x/y 0-1 and pain 0-10, 30 medicines, also through
templates); ICD-10 codes look like E11 or E11.9 (held in the wizard otherwise); follow-ups within a year of the visit;
cities use the name characters; new passwords at most 128 characters and different from the current one.

## Theme "Sage and paper" v2 (light + dark)
Single source of truth: `frontend/src/app/globals.css`. Values and variable names are exactly those of
the Sage and paper colour-system guide; don't invent extra colours and never write a hex/rgb value or a
Tailwind palette class (`bg-white`, `gray-*`, `blue-*`) anywhere else. `/ui` (dev only) shows every token
in both themes; check it after any change.
- Light: paper #F7F5F0 page · card #FFFFFF · mist #E6ECE7 alternate sections · subtle #F2F1EC chips,
  input fill, hover rows · pine #1F3A33 primary buttons and headings (hover #2B4C43) · body #3D4A45 ·
  muted #5F6B66 · lines #E3E1DA / soft #EEECE6 / strong #CFD6D0 (inputs).
- Dark: warm charcoal, not green, in 4 elevation steps: paper #111413 (page) → card #181C1A → mist
  #1E2320 (sections, hover, secondary buttons) → subtle #252A27 (chips, inputs, active tab). Pine becomes
  a pale sage button #DCE8E0 (hover #C9DBCF) with paper-coloured text. Text: headings #ECE9E1, body
  #BCC1BB, muted #8B928C (never #FFF). Lines are translucent: rgba(237,234,226,.08/.05/.14).
- Chips, tags, "dev only" pills and the active nav item: `bg-accent-soft text-accent-text` (light
  #E6ECE7 / #2F5A45; dark sage at 10% / #A3C9B4). The Badge default variant uses this.
- Cards: `bg-card` + 1px `--line` border + `shadow-highlight` (`--card-highlight`: a 1px top highlight in
  dark, none in light). shadcn Card and `shadow-sm` already apply it. Raised cards and screenshots use
  `shadow-card`.
- Segmented controls and tabs: track `bg-card border-line`, active segment `bg-subtle text-ink-heading
  shadow-highlight`, inactive `text-ink-muted`.
- Rule: no bright blocks in dark mode. Active toggles, selected tabs and chips use `--subtle` or
  `--accent-soft`; the only light fill allowed in dark mode is the primary button (`--pine`).
- Large display text (`font-display`) always uses `--ink-heading`, never the grey body colour.
- Dark type polish: bold steps down to 600; sans-serif headings in dark use weight 600 with
  letter-spacing -0.01em.
- Ochre is the brand accent (user's choice, replacing clay in that role): `text-ochre` for text links and section
  labels (eyebrows), `--on-inverse-accent` (ochre #EAC277) for accents on pine bands (banner eyebrows, the waiting
  marker, the banner plants' buds, the login heartbeat and light lines, save-bar warnings). Tokens `--ochre` (#80570D
  light / #EAC277 dark, AA) and `--ochre-tint`. Never a main button, never a status (it sits near "waiting").
- Clay (light #B4583A fills / #A84F33 small text) now means attention and data, not decoration: entries worth a
  look (audit log, Recent activity), gaps (rota "No doctor in", the clinic clock), body-map markers, the complaint
  bridge's highlight and the second chart series. Never a main button.
- Clay in dark: #D98C6E fills / #E3A588 small text.
- Sage (light #7E9A8B) is never text in light mode; in dark (#A3C9B4) it may be used for links, icons
  and active states.
- Dark sections and footers use `bg-inverse` + `text-on-inverse` / `text-on-inverse-body` /
  `border-on-inverse-line`, NEVER `bg-pine` (pine turns pale in dark mode). Buttons inside them:
  `bg-on-inverse text-inverse`.
- Status pairs, product UI only: `bg-status-{active,waiting,urgent,done,alert}-bg` with the matching
  `-text`. App aliases: `bg-success text-success-foreground` (active), `bg-warning ...` (waiting),
  `bg-alert text-alert-foreground` (urgent: allergies, critical flags). Status never by colour alone:
  add an icon or a text label.
- Charts `--chart-1..5` = pine, clay, waiting-text ochre, sage, muted ink.
- Shape: radius sm 8px, md 14px, lg 20px, pill 999px. Shadows: only `shadow-highlight` (cards, active
  segments) and `shadow-card` (raised cards, screenshots; in dark a top highlight plus a soft drop
  shadow); tiny control shadows are off. Focus uses `--focus-ring` (sage in dark).
- No gradients, glows or glass effects (the old `.glass`/`.glow` utilities are gone): flat colour and
  1px borders. Photos get `brightness(.92)` in dark mode.
- Both naming systems switch with the theme: the guide's names (`bg-paper`, `bg-pine`, `text-ink-heading`,
  `text-clay-text`, `border-line` ...) and shadcn's semantic names (`bg-primary`, `bg-background`,
  `text-muted-foreground` ...), which are mapped onto the guide variables.
- Contrast: every guide pair passes WCAG AA (normal text >= 4.5:1).
- Public pages (landing, /about): `.landing-accent` on the marketing layout's wrapper gives ochre every role clay has
  there (fills too: heart specks, the dashes above the figures), plus the italic headline word and its underline, chips,
  eyebrow rules and an ochre step timeline. Comparison page `/ui/lab/accent` (ochre vs clay).
Fonts: Newsreader (headings, `font-display`, h1-h3 by default), Inter (body/UI, `font-sans`),
JetBrains Mono (IDs, vitals, `font-mono`). All self-hosted with next/font/local in `src/app/layout.tsx` (files in `src/app/fonts`).

## Components
- `components/ui` = shadcn (radix-nova) restyled for Sage and paper; keep their props, change looks only.
  Buttons are pills (default h-10; sizes xs/sm/lg/icon*), variants default (pine), outline, secondary, ghost,
  destructive, link (ochre text) and `inverse` (for `bg-inverse` sections). Inputs/select/textarea: h-10,
  `bg-subtle` + `border-line-strong`, sage focus ring. Badges are pills with variants default (chip),
  secondary, outline, success, warning, urgent/destructive, done, alert; put an icon or word inside status
  badges. Cards: radius 20px + top highlight. Tooltips use `bg-inverse`. Tabs and toggles are pill segments;
  Tabs has a sliding pill (shared layoutId spring). Buttons: trailing `data-icon="inline-end"` icons nudge
  on hover, `loading` prop shows a spinner. Menus/popovers/dialogs open in ~200ms with an ease-out curve.
- Also available: alert-dialog (confirmations), combobox (Base UI, searchable picker), breadcrumb,
  pagination, empty, item, hover-card, kbd, spinner, button-group, toggle, toggle-group.
- `components/app`: ChoiceChips (multi-select pills, e.g. symptoms), ActionButton (Save → Saving… → Saved
  morph for async actions), FloatingInput (label floats on focus; `inputClassName` for the input),
  ThemeToggle (Skiper half-moon icon + circular theme reveal on every page; `reveal={false}` turns it off;
  `switchTheme()` for other callers), BackendStatus,
  SiteFooter (public footer: scroll-gathered wordmark + Skiper credit), Logo, Providers, DashboardHome
  (staff dashboards: live queue figures, live cards and, for admin/doctor, the AnalyticsPanel; per-role
  config in ROLE_DASHBOARDS), PageTransition, StatusScreen (403/404).
- `components/profile` (staff `/profile`): ProfilePage = StaffBadge (details on an ID badge, edited in place,
  saved with `PATCH auth/me/`) beside SignInPanel (password form in place) and a save bar. No theme
  setting there (user's choice); the top bar toggles the theme.
- `components/auth`: LoginForm, ChangePasswordForm + StrengthMeter, PasswordInput, FormAlert (shake),
  BrandPanel + our own heartbeat Lottie, AuthProvider (`useAuth()` → user, role, logout), SessionGuard /
  RoleGate (server), SessionRestore.
- `components/dashboard`: TodayBanner (dark pine banner: greeting, three figures, two actions, a line drawing per
  role via `art`: SageSprig for the admin, EucalyptusArt for doctors, LavenderArt for reception, OliveArt for the patient portal;
  `banner-art.tsx` also keeps HealingVine, ChamomileArt, TulsiArt and JasmineArt spare), SageSprig (our own sage line drawing that draws itself, then sways), DashboardCard (titled card;
  `follow` = MouseFollowCard), live-cards (WaitingList, DraftsList, UpcomingAppointments, NewPatients,
  StaffSummary, ClinicSummary), ActivitySummary (admin's "Recent activity": entries worth a look in full, the
  routine folded into a 24-hour strip and one sentence; `GET audit-logs/summary/`, rules in
  `apps/audit/summary.py`, wording in `lib/audit/activity.ts`).
- `components/analytics` (redesigned; design record and parked alternatives in `docs/design/README.md`,
  live in the dev-only `/ui/lab/analytics*` pages): AnalyticsPanel (period picker 7/30/90/custom) maps the
  overview through `toAnalyticsView` (`view.ts`) into KpiLedger (six figures in one ruled card, each with
  its change on the previous period in words and a small picture: day bars, split bar, consultation vs
  slot), VisitsRadial (the period as a dial: one spoke per day clockwise from the top, one dot per visit,
  first visits --chart-1 then follow-ups --chart-2, closed days dashed; over 92 days one spoke per week
  via `weeklyBuckets`, over 14 visits a spoke becomes a solid stroke; arrow keys read each day) beside
  VisitFacts, ComplaintBridge (complaints on the left joined to the diagnoses recorded on the same visits,
  bands sized by visits, six named a side plus "Other", hover or tap traces in clay with the change on the
  previous period; from `complaint_links`; replaced the TopRegister cards, which the lab still uses), PatientDots (one dot per
  patient by age band; gender by shape and colour) and DoctorRows (admin). Series use --chart-1 and
  --chart-2, not sage, which is too close to pale pine in dark mode; every piece has an sr-only table.
  `components/admin`: ClinicSettingsPage (a card and a clock: ClinicCard, any line edited in place, logo circle;
  ClinicClock, opening hours as a draggable arc on a 24-hour face with an inner ring for when no doctor is in;
  days and appointment length as one-click buttons; a save bar in a portal that slides up after a change;
  letterhead preview behind a button), AuditLogPage (a day book: entries as sentences
  under day headings, repeats folded, entries worth a look in clay, "Only worth a look" = `?flagged=true`, an
  entry opens in words in a side sheet; wording for every entry in `lib/audit/activity.ts`, shared with the
  dashboard's ActivitySummary).
  `components/staff`: StaffPage (the clinic's week, not a table), StaffRota (a row per person with shifts
  on each day's opening hours, a "No doctor in" row in clay, the gap said in a sentence; rules in
  `lib/staff/rota.ts`), StaffSheet (one person: details, hours in words, every account action), StaffDialog,
  ScheduleEditor.
- `components/shell`: AppFrame (server) → AppShell (collapsible sidebar, sheet or portal tabs on mobile),
  TopBar (its title is the page's only h1; page headings below it are h2), CommandMenu (Ctrl K / ⌘K or
  "/": the search pill morphs into a cmdk panel — debounced GET /api/search/ grouped into patients,
  visits (doctors) and appointments, recently seen patients, the role's pages, actions: New patient, Go to
  queue, Start case for the highlighted patient (Ctrl/⌘ ↵), theme, password, log out; "See all" opens the
  patients list with `?q=`), UserMenu (Notifications exists but isn't shown until there is something real to
  notify about). Nav, titles and breadcrumbs: `src/config/nav.ts`.
- `components/landing`: the public-page sections (navbar, hero + 3D heart, stats, how it works, bento,
  portals, preview, tech strip, FAQ, CTA); all copy in `landing/content.ts`, product facts only (no
  testimonials or usage numbers). About-page data in `src/content/about.ts`.
- `components/fx` (animated, public pages mainly): AnimatedLink, TextRoll, StackedCards, ScrollRevealText
  (adapted from Skiper UI free tier), MouseFollowCard (skiper61: a pine circle (`bg-pine/18`, `dark:bg-pine/12`) trails the mouse behind the content; `as` for li/section;
  used on the landing's portal cards, /about team cards, staff dashboards' side cards, the portal home's two panels and
  the 403/404 screens, never on lists, data or forms), ArrowIcon (skiper99), AnimatedNumber
  (NumberFlow), BlurFade (/ui only), LenisProvider (`useLenis()` for anchor scrolling), and our own CSS pieces
  for the brief: WordStagger, LightLines, Marquee.
- Sourcing rule (user's choice): motion-heavy pieces (animations) come from Skiper UI only; simple icons and
  toggle buttons may come from Skiper UI or Watermelon UI. Exception (user's choice): the command menu's morph is Watermelon UI's command-search technique. Brief-specific effects with no Skiper equivalent
  (3D heart, hero word reveal, light lines, tech marquee, tile loops) are our own code. Skiper UI's
  licence requires a visible credit ("Animations: Skiper UI") on the public site; it lives in
  `SiteFooter` (marketing layout), so don't remove it.
- New components are added through the shadcn MCP / CLI (`pnpm dlx shadcn@latest add ...`); registries
  in `frontend/components.json`: `@skiper-ui` (animation pieces) and `@watermelon` (1,100+ components,
  animated micro-interactions, blocks; its `medesk-dashboard` block is the reference for the doctor and
  reception dashboards) and `@react-bits` (React Bits, ~220 animated components; use the `-TS-TW`
  items, e.g. `@react-bits/Stepper-TS-TW`; MIT + Commons Clause: fine inside the app, never redistribute
  the components on their own). Prefer the plain (Radix) items over `-base` ones. Adapt anything copied: theme tokens only, `motion/react` (not
  framer-motion), reduced-motion fallback, source + licence in a header comment.

## Auth (frontend)
`src/proxy.ts` (cookie check) → server layouts call /api/auth/me/ (`lib/auth/session.ts`) → role gates →
/403. After the 15-minute access cookie expires the layouts render SessionRestore (browser refresh).
Use full navigations (`window.location`) after login and logout so no cached page survives a session.
Password resets are done by people (no email or self-service reset, no third-party sign-in: user's choice): the front
desk resets a patient's portal password, the admin a staff password (Staff page); both give a one-time password that
must be changed at the next sign-in. Sign-up (`/signup`, public): patients only make their own portal account (`apps/accounts/signup.py`: Patient
+ login, username = patient ID, 18+, phone not already at the clinic, unique email, Django password rules;
10/hour); staff accounts stay admin-made.
The session-reading layouts ((app), (portal), admin/doctor/reception, change-password) export
`instant = false` (they block on the auth check on purpose), and next.config sets
`instantInsights.validationLevel: "manual-warning"`, so the dev overlay only validates segments that
declare `instant`.
`src/instrumentation.ts` strips client X-Forwarded-For; keep `/api/:path*` in the proxy matcher, or
Next won't fill in the real address.

## Patients
Registering creates the portal user (username = patient ID, one-time `temp_password`); Django blocks
every endpoint except me/change-password/logout while `must_change_password` is set. Photos are only
served by /api/patients/{id}/photo/ (never /media/ URLs). The duplicate check (`check-duplicate/`) searches active
patients (all for the admin); a doctor gets details only for their own patients and just the reasons for others
(`others`), shown as "already at the clinic, ask the front desk". Reception may record allergies at
registration only, and never sees the other medical history. Archived patients (`Patient.archived_at`,
`apps/patients/records.py`) are hidden from doctors and reception (`Patient.objects.active()`), their
portal login is off and upcoming bookings are cancelled; only the admin lists (`?archived=true`),
restores or deletes them. Delete is refused (409) once a patient has a visit or document. Shared screens:
`components/patients` + `lib/patients` (role rules in `access.ts`, history cards in
`history-config.ts`).

## Case wizard (Phase 8)
`/doctor/visits/[id]`, 8 steps (`WIZARD_STEPS` in `lib/visits/clinical.ts`): vitals, complaints, present
illness (+ pain face, body map), past/family/social history, review of systems, examination, diagnosis and
plan, review and complete. `components/visits`: AutosaveProvider (each step `schedule(key, save)`s only its
own section; 1.5 s debounce, retries, Saving/Saved/Offline chip, Ctrl+S `flush()`; `hold(key, message, draft)` for
input Django would refuse: not sent, "Not saved" chip, listed as missing so Complete waits, and `recall(key)` gives the
draft back when the step reopens; the vitals step sends only the vitals that changed), steps/, BodyMap,
PainScale, DictationTextarea (Web Speech API, en-IN), Stepper/SummaryRail, DraftsList, StartCaseButton.
Backend: `POST patients/{id}/visits/start/` (idempotent per patient, doctor and day), `GET visits/drafts/`,
`GET/PUT visits/{id}/history/` (writes the patient's history, snapshots it on the visit), and `complete`
requires vitals, a chief complaint and a diagnosis (400 + `missing`; `missing_for_completion` on every
visit). Completed visits are read-only (409). Every write to a visit or its sections locks the visit row
first (`services.lock_visit`) and writes only the fields sent, because the wizard saves sections in parallel.
Start case links today's open booking with that doctor (`link_todays_booking`), and check-in reuses a draft
started that day, so a patient never gets two drafts. If the session ends mid-case, `SessionExpiredDialog`
(registered through `onSessionExpired` in `lib/api.ts`) asks for the password in place and resends the saves.

## Visits and follow-ups (Phase 9)
`Visit.follow_up_form` (set only by `POST patients/{id}/visits/follow-up/`) selects the short wizard:
`FOLLOW_UP_STEPS` keeps the full wizard's step numbers (1, 2, 6, 7, 8), shown as 1-5; step 2 is
ProgressStep, and completion needs progress or a new complaint instead of a chief complaint (the carried
rows count once the doctor answers them, Same included: `Visit.progress_reviewed_at`).
`visit_type` FOLLOW_UP alone does not (Start case and check-in also set it). A visit's current
complaints are `services.active_complaints` (unresolved progress rows + chief complaints). A visit
opened when already completed shows `VisitRecord`. Read a visit's sections through
`lib/visits/facts.ts` and `components/visits/sections.tsx` (review, record, print, compare); the
case sheet prints via the `.print-slip` portal. Compare logic and vital ranges: `apps/cases/compare.py`
(keep in step with `RULES` in `lib/visits/clinical.ts`). Receptionists get vitals history, never visits.

## Prescriptions and documents (Phase 10)
PDF: `apps/prescriptions/pdf.py` + `templates/prescriptions/rx.{html,css}` (WeasyPrint, needs Pango;
Sage and paper light values repeated in rx.css because the template can't read globals.css; cached
under a hash of the rendered HTML; never includes private notes; each request writes an EXPORT row).
QR: `verification.py` signs only the prescription id; public `GET verify/<token>/` and the
`/verify/[token]` page show no medical details. The builder (`components/prescriptions`) lives in
PlanStep, autosaves under the `prescription` key, creates the prescription with the first medicine and
deletes it with the last; medicines reach the UI as `VisitDetail.prescription_items`, which
`useSaveVisit` must not overwrite. The allergy warning is a name match only (no drug classes).
Documents (`components/documents`): files are fetched with the session and shown through object URLs
(`useBlobUrlRef`); the grid uses the unaudited `thumbnail/`; uploads use `apiUpload` for progress.

## Appointments, queue and portal (Phase 11)
Booking rules live in `apps/appointments/services.py`: `free_slots` (DoctorSchedule × slot_minutes −
non-cancelled, non-walk-in bookings − past; staff bookings and moves before arrival must be one of these, and
"checked in" only on the day; a new start keeps the slot length; a waiting patient moves to another doctor
only while their draft is untouched, and the draft moves too; the admin's booking rows leave out `reason`
and `visit_id`; completing a visit completes only a booking still open; walk-ins come only from the `walk-in/`
action, never by setting `source`), `TRANSITIONS` (also enforced on PATCH; mirrored in
`lib/appointments/booking.ts`), `walk_in`, `todays_queue`. Status side effects stay in
`cases.services.apply_appointment_status` (now also stamps `Appointment.checked_in_at`, the start of
the wait). `apps/portal` builds every query from the signed-in patient's own Patient row, so other
patients' records are 404; its serializers are separate on purpose (never reuse staff serializers
there). A patient asking for someone else's prescription PDF also gets 404. Frontend:
`components/appointments` (board shared by reception, doctors and the admin's `/admin/appointments`, dialogs with
Reschedule before arrival, PatientPicker, `use-booking.ts`), `components/queue`,
`components/portal` (pages wrap `PortalPage`); `DocumentLibrary` takes a `DocumentSource` so staff and
portal share the document grid.

## Analytics, search, production (Phase 12)
`apps/analytics/services.py` builds `GET analytics/overview/` from ORM aggregates only (a fixed ~19
queries, including the previous period of the same length, patients by age band and gender, and the clinic's
working days and slot length; `tests.py` asserts the count doesn't grow); doctors get their own numbers, the admin the clinic's,
receptionists 403. `apps/search` (`GET search/?q=`, staff, 2+ chars, 5 per group) never returns visits
to receptionists or the admin, nor archived patients. Production: `config/settings/prod.py` (HTTPS,
HSTS, CSP via Django 6 `SECURE_CSP` for the admin/Swagger, WhiteNoise manifest storage, `DATABASE_URL` with
`sslmode=require`, a database cache shared by every worker for the throttles (`createcachetable` at start);
`seed_demo` refuses to run outside DEBUG without `--demo-site`, and the container runs `seed_demo --demo-site --if-empty` at start when `SEED_DEMO=1` (Render's free plan has no shell); `GET health/` is 503 when the database is down;
password changes end every session at once via SimpleJWT `CHECK_REVOKE_TOKEN`; no `/media/` route even in
development; `robots.ts` and noindex on signed-in pages; security headers on every Next.js page (`headers()` in
next.config: framing same-origin only, nosniff, referrer and permissions policies, microphone kept for dictation);
change-password 5/min per user and the Django admin login 5/min per address (`apps/core/admin_guard.py`); document
images at most 10,000 px a side and 40 MP, the logo 2,000 px, so no upload unpacks into a memory-exhausting picture);
`backend/Dockerfile` + `render.yaml` (Render), Vercel for the frontend (`BACKEND_URL`); see
`docs/DEPLOY.md` and `docs/VIVA.md`. Playwright smoke tests in `frontend/e2e` (`pnpm test:e2e`; the
5/min login throttle means one full run per minute).

## Motion rule
Heavy animation only on public pages (landing, about, login). Inside the app: subtle, 150–300 ms,
never blocking typing. One agreed exception: the dashboard banner's drawing (the admin's SageSprig, the doctor's
EucalyptusArt, reception's LavenderArt, the portal's OliveArt) draws itself once (~2 s) and then sways gently; it is decorative, large screens only, and still for reduced motion. Second agreed
exception: the theme toggle's circular reveal (~0.6 s) runs everywhere, as on the landing page. Third agreed
exception: the dashboard analytics settle in once when they load (dial dots round the dial, patient dots,
bars growing from their baseline; under ~1 s, `animate-cell-in` / `animate-grow-x` / `cf-grow-y`). The same settle-in is agreed for the admin's Recent activity (rows rise, the hour strip grows) and the
Staff rota (shift bars grow once). Fourth: the profile's ID badge swings into place once. Every
animation respects prefers-reduced-motion.
Recharts ignores prefers-reduced-motion: always pass `isAnimationActive={false}` to chart series.
Components that render different markup for reduced motion must use `usePrefersReducedMotion()` from
`@/lib/motion` (false until hydrated, so server and client markup match), and must keep any `useScroll`
target ref attached in both branches (motion throws if the target never mounts).

## IDs
Patient ID format: PCT-YYYY-NNNN (e.g. PCT-2026-0042), generated by the backend.

## Code rules
- Write files directly; in chat show only the file tree, a short summary, commands and
  the manual test (no full file contents unless I ask).
- Secrets only in .env files; commit .env.example, never .env.
- Don't break or rewrite earlier phases unless this phase says so.
- TypeScript: no `any`. Python: type hints, docstrings on views/serializers.
- Finish with a Git commit message: "Phase N: <summary>".

## Progress log
- Setup: repo created and pushed to GitHub. Next: Phase 1.
- Phase 1: project setup done. Django (config split settings, accounts custom User, core /api/health/, DRF, CORS, Unfold) on PostgreSQL, Next.js 16 frontend with /api rewrite and health page. Unfinished: nothing (simplejwt, spectacular, django-filter installed but not wired up yet).
- Phase 2: models + migrations for accounts (DoctorProfile), clinic, patients, appointments, cases, prescriptions, documents, audit; Unfold admin for all; seed_demo (--reset); 15 tests; Mermaid ERD in backend/docs/erd.md. Unfinished: nothing (no API views yet, AuditLog not written to yet).
- Phase 3: cookie-JWT auth (login/refresh/logout/me/change-password, CSRF, login throttle), role permissions, DRF API for all apps with filters/pagination, audit mixin, Swagger at /api/docs/, uniform errors; check-in creates draft visit; 95 tests. Fixed Next.js rewrite dropping trailing slashes. Unfinished: Next.js passes a client-sent X-Forwarded-For through unchanged, so in dev the audit IP/throttle can be spoofed; fix by overwriting it in proxy.ts (Phase 6) and verify on Vercel/Render.
- Phase 4: frontend foundation: all packages, shadcn (radix) + Theme A light/dark in globals.css, 3 fonts, motion system + reduced-motion hook, Lenis/GSAP setup, api.ts (CSRF, refresh-once, ApiError), generated API types, React Query, route groups with placeholder pages, 4 fx components, /ui showcase (dev only), ESLint/Prettier. Unfinished: no Skiper UI / Vengeance UI components yet; frontend has no automated tests yet; the landing page health check moved from / to the (marketing) placeholder.
- Palette change (after Phase 4): replaced Theme A with the full "Sage and paper" colour system (light: paper/pine/clay; dark: warm charcoal with pale sage buttons) exactly as in the guide, fonts switched to Newsreader + Inter, glass/glow removed, overlays use --inverse. Unfinished: fx Aurora/Spotlight not restyled.
- Palette v2 (after Phase 4): Sage and paper refined dark mode applied (4 elevation steps, translucent lines, --accent-soft/--accent-text chips, --card-highlight, dark type polish); Badge default, tabs, Card and the /ui theme switcher follow rules 6-8. Unfinished: switch/checkbox/slider still use the pale primary fill in dark (small controls, kept); fx Aurora/Spotlight not restyled.
- Component upgrade (after Phase 4): restyled all shadcn ui components (pill 40px buttons, soft-fill inputs, icon status badges, pill tabs/toggles, inverse tooltips, roomier menus/dialogs/tables), added 12 shadcn components (alert-dialog, combobox, breadcrumb, pagination, empty, item, ...), replaced Aurora/Spotlight/CountUp with AnimatedLink, TextRoll, StackedCards, ScrollRevealText (Skiper UI) and AnimatedNumber (NumberFlow); /ui shows all. Unfinished: Skiper UI footer credit to add when the public footer is built; calendar day cells keep shadcn's default style.
- Component polish (after Phase 4): Watermelon UI registry connected; micro-interactions (sliding tab pill, arrow-nudge + loading buttons, softer menu/dialog motion), new ChoiceChips, ActionButton, FloatingInput; /ui rebuilt as a product showcase (Today, Front desk, Consultation scenes + foundations, motion, catalogue); fixed a reduced-motion crash (useScroll ref) and hydration mismatches via usePrefersReducedMotion. Unfinished: Skiper UI footer credit when the public footer is built.
- Cleanup (after Phase 4): public footer (SiteFooter) with the Skiper UI credit added to the marketing pages; removed the outdated fx Aurora/Spotlight note (those components no longer exist, so the earlier "not restyled" entries are closed). Unfinished: nothing.
- Phase 5: landing page + /about in (marketing), adapted to Sage and paper (no glass/aurora/teal, Newsreader headline; agreed with the user): floating pill navbar (shrinks on scroll, sheet menu), word-stagger hero with light-lines background and an original low-poly 3D heart (R3F, lazy after load, DPR ≤1.5, SVG fallback <768px/reduced motion), counting stats, GSAP-pinned how-it-works with a self-drawing path, expandable bento with CSS micro-animations, spotlight-border portal cards, tilting case-wizard mock, tech marquee, FAQ, CTA band, animated footer; Lighthouse on the production build: home 100/100 perf/a11y (mobile and desktop), about 100/100. Unfinished: team/college on /about are placeholders (src/content/about.ts); the stats and features describe the planned wizard, PDFs and portal (later phases must match: 12 wizard steps as in CASE_STEPS); no Lottie files (CSS loops instead); R3F logs a harmless THREE.Clock deprecation warning; VengeanceUI code was not copied (original implementations in its styles).
- Phase 5 follow-up: sourcing rule applied (animations from Skiper UI only, icons/toggles from Skiper or Watermelon): navbar links use TextRoll (skiper58), theme toggle uses Skiper's half-moon + circular reveal (skiper26), Log in arrows use ArrowIcon (skiper99), portal cards use MouseFollowCard (skiper61), the footer wordmark uses ScrollRevealText (skiper31), the preview tilt credits skiper28; how-it-works rebuilt without pinning (user's request: the pinned version cut cards off on short laptop windows and felt stuck) as a vertical timeline whose line draws with scroll (skiper19 technique, motion useScroll) and activates each step when its card is fully on screen; removed our SpotlightCard, FooterWordmark and the bento layout animation (plain disclosure now). Unfinished: /ui still shows BlurFade (Magic UI) and Watermelon's ActionButton.
- Phase 6: login (split brand panel with light lines, own heartbeat Lottie, rotating captions; zod form, shake, role redirect with safe ?next), change password with strength meter, proxy.ts + server role guards, AuthProvider/useAuth, app shell (collapsible sidebar with sliding pill, mobile sheet / portal tabs, top bar with breadcrumbs, Ctrl K, theme, bell, user menu, page transition), role dashboards with skeleton stat cards, /403 and not-found, logout; fixed the Phase 3 X-Forwarded-For spoofing (instrumentation.ts); light-lines beams now hidden for reduced motion. Lighthouse /login 100/100. Unfinished: section pages are placeholders; search and notifications are empty; Django doesn't itself block API use while must_change_password is true (only the frontend redirects); seed_demo has no patient login (see README); verify the client IP on Vercel/Render at deploy; no automated frontend tests in the repo.
- Phase 7: portal user created with each patient (one-time temp password), reset-portal-password, check-duplicate, last-vitals and protected photo endpoints, allergies at registration, list filters/ordering (age, last visit), DOB checks, Django enforcement of must_change_password, seed reset removes portal logins; 118 tests. Frontend: TanStack Table list, sectioned registration form (zod, 512 px photo resize, live duplicate warning), success screen + printable welcome slip, profile with allergy banner and tabs, optimistic history dialogs, password reset, edit page; shared by reception/doctor, read-only for admin. Unfinished: Visits and Documents tabs are placeholders; no photo removal (only replace); history delete/edit of allergies is doctor-only; no frontend tests in the repo.
- Demo logins (after Phase 7): seed_demo now also creates two patient portal logins (2nd and 3rd patient by ID; the 3rd must change password) and `seed_demo --logins` (DEBUG only) creates/resets all demo logins without touching data; 120 tests. Unfinished: nothing.
- Dashboard redesign (after Phase 7): every role's dashboard is now a dark pine TodayBanner (greeting, date in clinic time, role tag, three figures, two actions, a self-drawing sage sprig on large screens) plus one main card and two small cards (mouse-follow dot), with per-role actions and links; React Bits registry added to components.json. Unfinished: figures show "–" and cards show placeholders until live data is wired (Phase 12); React Bits is connected but not yet allowed for animations by the sourcing rule.
- Phase 8: case-taking wizard. Backend: start visit (idempotent: today's draft for the patient and doctor, else a new one), drafts list with steps done, step-4 history endpoint (writes past/family/social history and medications to the patient by id and snapshots them on the visit), completion check (vitals, chief complaint, diagnosis; 400 with `missing`, live `missing_for_completion`), Examination.general_findings and Visit.history_snapshot/history_reviewed_at (migration 0003); fixed SocialHistorySerializer validation for new rows; 136 tests. Frontend: /doctor/visits/[id] with animated vertical stepper, 8 steps sliding in, summary rail (allergies in coral, last visit), per-section autosave (debounce, retry, offline chip, Ctrl+S, warns on leave), Ctrl+arrows between steps, voice dictation (en-IN), vitals ranges + BMI (Asian cut-offs), reorderable complaints, OLDCARTS with an original pain face and body map (front/back, draggable markers), tri-state review of systems, general/systemic examination, diagnoses + follow-up quick chips + private notes, review with Edit links and Complete (confirm, success animation, back to profile); "Start case" on the profile and a Drafts page. Unfinished: prescriptions in step 7 (Phase 10); complaint progress for follow-ups isn't in the wizard yet; ICD-10 is free text; drafts can't be discarded from the UI; Ctrl+arrows don't work inside text boxes (they move by word there); no frontend tests in the repo.
- Phase 9: visits and follow-ups. Backend: patient visit list, start follow-up (idempotent; reuses today's untouched draft; carries active complaints as "Same"), compare (vital deltas judged better/worse, complaints new/resolved/persisting, diagnoses added/removed), vitals history, Visit.follow_up_form (migration 0004); seed follow-ups no longer add a fake "Follow-up review" complaint (new seeds only); 147 tests. Frontend: Visits timeline with scroll-drawn line and two-visit compare, read-only case sheet with print copy, admin visit and compare routes, five-step follow-up wizard reusing the Phase 8 steps, compare page, vitals trend charts with table view; fixed a Phase 8 layout bug in complaint rows with two or more complaints, and the dev badges that covered the collapsed sidebar's expand button. Unfinished: a follow-up started by mistake can't be switched to the full case that day; diagnoses aren't carried into a follow-up; prescriptions are not on the record yet (Phase 10); no frontend tests in the repo.
- Phase 10: prescriptions and documents. Backend: A4 prescription PDF (letterhead, vitals, allergy box, Rx table, signature, QR), public verify endpoint, apply-template, validated template lines, `prescription_items` on visits, document thumbnails, FRONTEND_URL; Pango installed with Homebrew on this Mac; 158 tests. Frontend: prescription builder in the plan step of both wizards, templates, allergy name warnings, "Prescription ready" dialog (preview, download, print, WhatsApp), prescriptions on review/record/compare, public /verify/[token], Documents tab (drag-and-drop with progress, filter, preview, delete); fixed the diagnosis row wrapping in step 7. Unfinished: patient portal view of prescriptions (Phase 11; the WhatsApp link lands on placeholder pages); templates can't be renamed or deleted from the UI; PDF uses system fonts; logo and signature are uploaded only in Django admin; no frontend tests in the repo.
- Phase 11: appointments, queue, patient portal. Backend: free slots, transition map (also on PATCH; check-in only on the day; doctor-only start/complete), walk-in, today's queue with wait times, `Appointment.checked_in_at` (migration 0002), portal API (profile, visits, prescriptions, documents, appointments, doctors, slots; other patients 404, no private notes), prescription PDF 404 for other patients; 174 tests. Frontend: reception appointments (day/week, book a slot, details with actions, "To confirm"), queue board (15 s refresh, animated cards, live waits, vitals dialog, walk-in), doctor's queue with Call next, portal home/visits/prescriptions/documents/booking/appointments/profile; DocumentsTab generalised to DocumentLibrary; placeholder [section] routes removed for doctor, reception and portal. Unfinished: walk-ins don't show in the day view (they don't hold a slot); rescheduling is only through the API (no drag in the grid); no notifications when a request is confirmed; staff documents are all visible to the patient (no "shared" flag); no frontend tests in the repo.
- Admin powers (after Phase 11): admin sees no medical data any more (visits, history, allergies, blood group, vitals, visit dates, prescriptions, documents all refused or left out); admin registers/edits patient details, archives (hidden, portal off, upcoming bookings cancelled), restores, and deletes patients without medical records; Staff page (add/edit doctors and receptionists, temporary password shown once, reset password, deactivate/reactivate, delete never-used accounts); admin visit/compare routes removed; Patient.archived_at (migration 0002); 185 tests. Also: new command menu (search pill morphs into a cmdk panel with live patient search, pages and actions; Watermelon UI technique) and the theme reveal everywhere. Unfinished: Clinic settings and Audit log pages are still placeholders (Phase 12); Django admin (superuser) still shows all data; no admin UI for appointments; archived patients' cancelled bookings aren't restored.
- Phase 12: analytics, search, admin, polish, deploy. Backend: `GET analytics/overview/` (totals, visits per day new/follow-up, top complaints/diagnoses, gender, age bands, per doctor; doctor = own numbers; query-count test), `GET search/?q=` (patients, visits for doctors only, today's/upcoming appointments), staff `schedules` (weekly shifts, validated), audit filters by username/patient ID, clinic logo endpoint + `logo_url`, production settings (gunicorn, WhiteNoise, dj-database-url, HSTS/SSL/cookies, Django 6 CSP; `check --deploy` clean), Dockerfile + render.yaml; 197 tests. Frontend: live dashboards (queue figures, live cards, AnalyticsPanel with period picker, counting KPIs, Recharts area/bar/donut, per-doctor table) for admin and doctor, reception today + upcoming; command palette on /api/search/ with role actions (New patient, Go to queue, Start case); admin Staff schedule editor, Clinic settings (logo, letterhead preview, days/hours/slot length), Audit log (filters, expandable JSON); polish (sweep of every page per role at 360/768/1280 with no console errors, overflow or unnamed controls; one h1 per page; favicon, apple icon, Open Graph image, site metadata); Playwright smoke test per role (4 pass); docs/DEPLOY.md and docs/VIVA.md. Unfinished: not deployed (as asked); the Dockerfile wasn't built here (no Docker on this Mac); Render's free disk loses uploads (documented, no Cloudinary wiring); seeded follow-ups from before Phase 9 still show a "Follow-up review" complaint in the top-complaints chart; no full Lighthouse/axe audit (automated sweep only).

After finishing each phase, append one line to the Progress log: phase number, what was built, anything left unfinished. Keep CLAUDE.md and AGENTS.md identical.
- Redesign chunk 1 (after Phase 12): audit of every in-app screen; dashboard analytics redesigned: KPI ledger with changes on the previous period, visits dial (radial month, weekly spokes over 92 days, keyboard readable), ranked complaint/diagnosis registers, patient dots by age and gender, doctor rows; `analytics/overview` adds previous period totals and top lists, age by gender and clinic working days/slot (198 tests); Recharts analytics charts removed; `--heat-*` tokens and analytics keyframes in globals.css; design record with screenshots and parked alternatives (calendar, capsule stacks, heartbeat strip, figure options A/B/C) in `docs/design/README.md` and `/ui/lab/analytics*`. Unfinished: chunks 2-8 of the redesign (dashboard banner and cards, queue, patient profile and list, appointments, wizard and record, portal, staff/audit/settings); `--heat-*` tokens are used only by lab pages for now; seeded data is sparse, so the dial looks quiet.
- Admin dashboard fixes (after redesign chunk 1): analytics `totals.first_time_patients` (seen with no earlier completed visit; "Patients seen" now splits first time / returning instead of using registrations) and `per_day[].new_patients` (registrations, or first seen by the doctor) for the "Registered"/"New to you" mini-chart, no extra queries; visit_type NEW labelled "New visit" (not "First visit"); deltas say "Nothing to compare with" when the previous period has no visits/consultations; sr-only tables wrapped in a `div.sr-only` (a table ignores the 1px width: this was the 49 px overflow at 360 px); Recent activity times in clinic time; `queue/today` adds per-group `counts` and gives the admin counts only (empty lists); 199 tests. Unfinished: the dashboard redesign items (Recent activity wording, side cards, banner) wait for the user's direction; Missed bookings can't yet tell "no bookings before" from 0%.
- Dashboard piece by piece (after the fixes): the user rejected the three whole-page lab demos and chose to redesign one piece at a time; complaints and diagnoses (lab option C, `/admin/lab/registers`) is now ComplaintBridge in the analytics panel (one panel beside "Who we saw" instead of two ranked cards); `analytics/overview` adds `complaint_links` (complaint and diagnosis on the same visit, six named a side, rest null = other; one query, query test now <= 19); 200 tests. Unfinished: the next dashboard pieces wait for the user; the whole-page demos (day, crowd, story) are still in the dev-only lab; band labels are truncated on phones (the caption gives the full name on tap).
- Recent activity (after the bridge): the admin's card is now ActivitySummary (lab option C, `/admin/lab/activity`): up to five entries worth a look (deletions, downloads, staff-account, password and settings changes, archiving) with who, what and when, "n more in the audit log", and the routine (sign-ins, opened records, everyday changes) as an hour strip with a read-out and one sentence; new admin-only `GET audit-logs/summary/?hours=` (default 24, max 168; fixed queries; `details.event` normalised so rows without it aren't lost); RecentActivity removed from live-cards; 202 tests. Unfinished: the Staff and Clinic settings side cards and the banner wait for the user's direction; the other lab options (A lanes, B sentences) stay in the dev-only lab.
- Staff page (after Recent activity): the table is replaced by the clinic's week (lab option A, `/admin/lab/staff`): a sentence with who there is and when no doctor is in ("No doctor is in from 2 to 5 pm Monday to Friday, and from 1 to 5 pm on Saturday" with the seeded hours), StaffRota (shifts per day on the opening hours, front desk without set hours dashed, closed days hatched, "No doctor in" row, hover read-out, avatar-only names on phones) and StaffSheet (details, hours in words, edit, reset password, deactivate or reactivate, delete if never used); search, filters and all dialogs unchanged; frontend only. Unfinished: front desk staff have no schedule in the data model (shown as working the opening hours); the Clinic settings card and the banner wait for the user's direction.
- Audit log (after the Staff page): the table is replaced by a day book (lab option A, `/admin/lab/audit`): sentences ("Dr. Mehta opened a patient record PCT-2026-0009") under Today / Yesterday / dated headings, back-to-back repeats folded ("You signed in 9 times, since 10:53 pm", opens in place), entries worth a look in clay, a side sheet in words (who, record, patient, what changed, device such as "Chrome on Windows", IP); filters kept (user, patient ID, action, dates) plus "Only worth a look"; 50 a page. API: audit entries add `name`, `last_name`, `role`; `?flagged=true|false` uses the same ATTENTION rules as `audit-logs/summary/` (`with_event` helper); `lib/audit/activity.ts` now words every entry (one table for the page and the dashboard card); 203 tests. Unfinished: lab option C (trails by person or patient) not built; the Clinic settings page and the dashboard banner wait for the user's direction.
- Patients list (after the Audit log): the shared list (reception, doctors, admin) is now "find first" (lab option C, `/admin/lab/patients`): a normal-height search that finds as you type on the server (matches highlighted, arrow keys and Enter open a patient, Esc clears), the latest registrations as quick links (three on phones), then the whole register as rows (name in display type; ID, age, gender, phone; reception and doctors: last visit and an Allergy badge with icon and word, replacing the colour-only dot; admin: registration date and the Active / Archived switch) with the old filters, a Sort select (default name A to Z) and pages; frontend only; `@tanstack/react-table` is no longer used anywhere. Smoke test updated for the audit day book (opens an entry, closes the sheet before signing out); run with `PW_CHANNEL=chrome` on this Mac (Playwright's own browser isn't installed). Unfinished: the Clinic settings page and the dashboard banner wait for the user's direction.
- Clinic settings (after the Patients list): the stacked form is replaced by lab option G (`/admin/lab/clinic`, chosen after options A-F; made compact at the user's request): ClinicCard (name, tagline, address, phone, email edited in place, Enter or leaving keeps, Esc cancels; logo upload and removal), ClinicClock (drag or arrow-key the Open and Close handles, slots as dots, an inner ring pine where a doctor is in and clay where nobody is, step through the days, a clay hand for now), opening days and appointment length as buttons, the doctor-gap sentence, a save bar (Discard / Save) that slides up only after a change; checks before saving (name, email, at least one day, closing after opening) and Django's errors on the matching line; tested by saving a real change and restoring it. Frontend only. Unfinished: the dashboard banner is the last admin piece not redesigned.
- Profile editing and options (after Clinic settings): staff can now edit their own details (`PATCH /api/auth/me/`: name, email, phone; doctors also qualification and specialization; username, role and registration number stay fixed; patients and temporary passwords refused; email unique; audit `profile_updated`, routine rather than worth a look); `me` adds first_name, last_name, phone, date_joined, last_login; shared pieces in `components/profile` (draft, save bar, signing in with the password form in place, theme choice); three designs on `/admin/lab/profile` (A staff badge, B in your words, C your keys); 207 tests. Unfinished: `/profile` still shows the old read-only card until a design is picked; doctors can't upload a signature there (Django admin only).
- Profile page (after the options): option A, the staff badge, is now `/profile` for admin, doctor and reception; the Appearance (theme) card was removed at the user's request, also from the lab; checked per role, with a real specialization change saved and restored. Unfinished: lab options B and C stay in the dev-only lab; no signature upload on the profile.
- Sign-up (after the profile): public `/signup` for patients (two steps: about you, your login; checked in the browser and by Django, whose errors go back to the right field and step; welcome screen with the new patient ID), linked from the login page and the landing navbar; staff accounts stay admin-only (user's choice). `auth/signup/`; 216 tests. Unfinished: no email verification (the clinic has no mail setup).
- Each doctor's own data (after sign-up): doctors no longer see each other's work: `apps/cases/care.py` (patients under their care = a visit, a non-cancelled booking, or registered by them) scopes patients and their history, bookings, the queue (`?doctor=` ignored for doctors), visits (own, plus colleagues' completed visits of shared patients; never a colleague's draft), prescriptions, documents and search; only the visit's doctor edits it or its prescription; doctors book only into their own diary; Appointments shows a doctor just their own column; nav says "My patients"; reception keeps the whole clinic and patients were already limited to their own records (user's choices); 221 tests (`apps/cases/tests_care.py`). Unfinished: a doctor can't open a patient until reception books them (or the doctor registers them); "Last seen" in the list is the last visit with any doctor.
- Doctor banner art (after the doctors' own data): the doctor's dashboard banner now has its own drawing, eucalyptus (option F of D healing vine, E chamomile, F eucalyptus, chosen by the user), in the sage sprig's style; the admin keeps the sage sprig; `TodayBanner` takes `art` per role (`ROLE_DASHBOARDS`), drawings in `components/dashboard/banner-art.tsx`; the earlier object drawings (pulse, case notes, Rx pad) were set aside; the preview is the dev-only `/ui/lab/banner` (open to every role). Unfinished: reception and the patient portal still need their own drawings (the user wants one per role; D and E are ready to use).
- Reception banner art (after the doctor's): reception's dashboard banner now draws lavender (option H of D healing vine, E chamomile, G olive branch, H lavender, chosen by the user): five stems with spikes of buds that open from the bottom up, clay at the tips; `LavenderArt` in `components/dashboard/banner-art.tsx`, set as `art` for RECEPTIONIST in `ROLE_DASHBOARDS`. Unfinished: the patient portal's home has no banner drawing yet (D, E and G are ready for it).
- Patient portal banner art (after reception's): the portal home's banner now draws the olive branch (option G of I tulsi, J jasmine, E chamomile, G olive branch, chosen by the user): two arching branches of slim leaves with clay olives hanging; `OliveArt` passed as `art` in `PortalHome`. Every role now has its own banner drawing (admin sage sprig, doctors eucalyptus, reception lavender, patients olive branch); tulsi, jasmine, chamomile and healing vine are spare in `components/dashboard/banner-art.tsx`; the preview stays at the dev-only `/ui/lab/banner`. Unfinished: nothing.
- Landing accent demo (after the portal banner): your ochre pick from the standalone accent preview (`~/Documents/Codex/CaseFlow-Landing-Accent-Preview`, port 4175; left untouched) rebuilt in the project as a dev-only demo at `/ui/lab/accent` (frame of the real landing; chips Original clay, Ochre, Plum, Harbor Teal; light/dark; `?accent=&theme=`): accents are tokens in globals.css (`html[data-accent]`, light/dark pairs, AA checked) instead of injected CSS, plus refinements (underline under the hero's italic word drawn once, heart specks follow the accent, dash above each figure, eyebrow rules, timeline and portal chips); `heart-scene.tsx` also watches `data-accent`. Nothing applies it to the live landing yet. Unfinished: choosing an accent and setting it on the marketing layout (and deleting the unused ones).
- Landing accent round 2 (after round 1): the user said clay merges with pine (measured 2.57:1: both dark mid-tones), so the demo now offers colours that stand apart: marigold (5.76:1 against pine, recommended), vermilion, raspberry, cobalt (replacing ochre, plum and teal); each has a bright fill (highlighter mark behind the hero's italic word drawn once, dashes, heart specks, chip tints) and a darker AA text shade; dark mode uses a bright underline instead of the mark; the timeline stays sage. Dev-only `/ui/lab/accent`; nothing applied to the live landing. Unfinished: the user picks one (or keeps clay), then it is set on the marketing layout and the others are deleted.
- Ochre on the public pages (after round 2): the user chose ochre (their original pick: text #80570d, dark #eac277; they saw little difference from marigold, so the gold fill is a softer #dda22b). It is now live on the landing page and /about via `.landing-accent` on the marketing layout (replacing the demo's `data-accent` attribute): tokens `--ochre`, `--ochre-text`, `--ochre-on-dark` in globals.css, a highlighter mark drawn once behind the hero's italic word (a bright underline in dark mode), dashes above the figures, eyebrow rules, ochre chips, the timeline stays sage; the heart's 3D specks read the accent from the wrapper; marigold, vermilion, raspberry, cobalt, plum and teal were removed; `/ui/lab/accent` now compares ochre with the original clay. Unfinished: /login and /signup (their own layout) still use clay; the product screens keep clay on purpose.
- Live site matches the user's ochre preview (after ochre went live): the preview at `127.0.0.1:4175` layers the user's own ochre rules on the live page, so the live CSS now includes them: the hero's italic word is set in ochre (with the highlighter mark behind it), chips and tints come from the ochre text colour (9% in light, 12% in dark), the step timeline is drawn in ochre, portal chips get a 30% ochre border; compared pixel by pixel with the preview (about 0.13% differ, only the turning heart and drifting lines). Unfinished: /login and /signup still use clay.
- One ochre, no marigold gold (after matching the preview): the user said the gold touches (the softer #dda22b fill used for the headline's highlighter block, the dashes and the heart specks) read as marigold, so everything on the public pages is now the single ochre, #80570d in light and #eac277 in dark; the highlighter block is replaced by the plain ochre underline drawn once (brown text on a brown block would be unreadable); tokens `--ochre` and `--ochre-on-dark` only (`--ochre-text` removed); measured on the page: italic word, underline, dashes and chip text all compute to exactly the ochre. Unfinished: /login and /signup still use clay.
- Ochre across the site (after the public pages): ochre is now the brand accent everywhere, where it reads as brand rather than meaning: global tokens `--ochre`/`--ochre-tint` with `text-ochre`, `bg-ochre` utilities; every text link (button and badge link variants, login, sign-up, portal, case wizard, compare), the wizard's section label, and `--on-inverse-accent` = ochre (banner eyebrows and waiting marker, the four banner plants' buds, olives, tips and gumnuts, the login heartbeat and light lines, save-bar warnings; 7.3:1 on pine, coral was 6.1). Clay keeps its meanings: worth a look (audit log, Recent activity), rota and clinic-clock gaps, body-map markers, the complaint bridge highlight and the second chart series. `/ui` foundations show the ochre tokens. Checked for every role by measured colours. Unfinished: none known.
- Ochre follow circle (after ochre site-wide): MouseFollowCard's circle is now `--ochre-tint` everywhere (was the sage chip colour, so only the landing's portal cards looked beige); added to the patient portal home's two panels (Next appointment, Last visit, like the staff dashboards' side cards) and the /about team cards; kept off the landing's feature tiles (they have their own expand animation) and off lists, data and forms. Checked by hovering with a real mouse: the same tint in every place, a warm low tint in dark mode. Unfinished: none known.
- Pine follow circle (after the ochre one): at the user's request the mouse-follow circle is pine at 10% (`bg-pine/10`) everywhere instead of the ochre tint, which looked apart from the cards: a pale pine-grey on white cards, a faint sage-green in dark mode (pine is the pale button colour there); full-strength pine would hide the pine headings, so it stays a tint. Checked by hovering in light and dark. Unfinished: none known.
- Darker pine circle (after the pine one): the user found 10% too light, so the circle is pine at 18% in light mode and 12% in dark mode (`bg-pine/18 dark:bg-pine/12`); text passing over it stays readable (light: headings 8.8:1, body 6.7:1, muted 4.0:1; dark kept lower because muted text would drop to 3.3:1 at 18%). Unfinished: none known.
- Cursor options (after the pine circle): dev-only `/ui/lab/cursor` with three cursors to try with the mouse: A dot and ring and B heartbeat (`components/fx/custom-cursor.tsx`, skiper61's technique: system cursor hidden, a dot tracks the pointer, a ring trails on a spring, grows and fills over links and buttons, a click ripple and a lub-dub pulse for B) and C a still leaf-arrow image (`globals.css`, `[data-cursor="leaf"]`); the colour follows the surface (pine, cream on pine bands and buttons, dark on cream buttons); text fields keep the text cursor; touch and reduced motion keep the system cursor. Unfinished: not applied anywhere until the user chooses (recommended: B on the public pages, the system cursor in the app).
- Site cursor (after the cursor options): the user chose B (heartbeat) everywhere it doesn't get in the way: `SiteCursor` in the root layout runs CustomCursor on the whole page (heartbeat on public pages; the calm ring in the app and portal; not on the dev /ui pages); the system cursor comes back in text fields (text), embedded frames such as the PDF previews (the page can't see the mouse there; the ring hides on entering), disabled controls (not-allowed), elements with their own cursor class (clinic clock and body-map handles: grab; body map: crosshair; reorder handles) and monospaced IDs and figures outside buttons (text, for copying); the colour follows the surface; off for touch, reduced motion and forced colours; hidden in print. All checked with a real mouse. Unfinished: a busy page can still make the custom cursor stutter for a moment (it runs in the page, unlike the system cursor); a user's enlarged system cursor can't be detected.
- Cursor reverted (after the site cursor): the user found the custom cursor didn't look good, so it was removed everywhere (`SiteCursor`, `CustomCursor`, the `data-cursor` CSS, the leaf cursor images and the `/ui/lab/cursor` page); the site uses the normal system cursor. The options stay only in the design record. Unfinished: none.
- Audit fixes (after the cursor revert): a senior-developer audit of every role found 12 issues, all fixed: parallel wizard saves no longer put back old values (visit row locked, only sent fields written; also vitals and completion); Start case before check-in links today's booking and check-in reuses that draft (no second draft, booking completes with the visit); creating a visit, a doctor's booking and document uploads are limited to the user's own active patients (they were a way into any chart); follow-ups need step 2 answered (`Visit.progress_reviewed_at`, migration cases 0005 with a backfill); staff bookings must be a free slot, not in the past, and "checked in" only on the day; moving a start keeps the slot length; a waiting patient moves to another doctor only with an untouched draft, which follows them; the admin no longer gets booking reasons or visit ids; a cancelled or no-show booking stays so when its visit is completed; an ended session in the case wizard asks for the password in place and resends the unsaved changes; 236 tests (`apps/cases/tests_integrity.py`, `apps/appointments/tests_rules.py`); checked in Chrome with a fictional patient (since deleted). Unfinished: other pages with forms (registration, booking dialogs) still go to /login when the session ends.
- Validation audit fixes (after the audit fixes): every form and writable endpoint checked field by field (UI, Django called directly, what is stored, the message shown) and 23 issues fixed in Django with the frontend aligned (same rules and messages, `apps/core/validators.py` + `lib/validation.ts`): Indian mobiles stored as 10 digits so one number can't make two patients (registration, edit, portal, sign-up, emergency contact, staff, profile), the clinic phone as mobile or landline; names reject digits, emoji and markup everywhere and accept Hindi and Tamil names (sign-up refused them) and the curly apostrophe; staff need a first name; account emails unique and lower-cased, a patient's email no longer takes over another account's sign-in and edits reach the portal login; ages up to 120; patient photos up to 5 MB and 4000 px; vitals hard limits (fixed a 500 on impossible BMIs that autosave retried forever; autosave now retries only network and gateway errors) shown under each field in the wizard and the reception dialog; history years and dates, complaint durations, follow-up date, prescription duration and frequency; shifts within opening hours, opening days and slot lengths; booking reasons up to 500 characters; 256 tests (`apps/core/tests_validation.py`); checked in Chrome with fictional records (since deleted). Unfinished: email delivery waits for a mail setup; shifts already outside new opening hours aren't flagged when the hours change.
- Performance fixes (after the validation audit): measured every role's pages in Chrome (CPU, style and layout work, frame times while idle and scrolling; dev and production builds). Found and fixed: `useDebounced` compared its value by identity, so callers passing a fresh object (patients list, the registration/edit form's duplicate check, the audit log) re-rendered the page every 300 ms forever (patients list 17% CPU at rest, now 1%); it now compares by content (JSON). The dashboard banner drawings' endless sway, leaf flutter and pollen were motion JS loops rewriting SVG attributes every frame; they are now CSS loops (`.cf-swing`, `.cf-pollen` in globals.css, `swing()`/`Pollen` in `sage-sprig.tsx`; same angles, timing and pivots), and TodayBanner pauses them while the drawing is scrolled out of view (`data-paused`). Navigation (about 100 ms warm) and the backend (pages under 100 ms) were fine; the landing's 3D heart already pauses off-screen. Unfinished: an idle dashboard still repaints its swaying drawing (about 10-15% CPU in headless Chrome; SVG transforms can't be moved to the GPU compositor); the login page's heartbeat Lottie costs about 5% CPU while visible.
- Audit fixes from docs/AUDIT.md (after the performance fixes): went through all 40 findings of the GPT pre-launch audit and fixed the ones that matter for a college demo deployment. Permissions: HEAD on visit history/vitals no longer saves (P-07); the duplicate check is scoped by role and hides archived records, doctors see only their own patients' details (P-02); archived patients leave staff document, prescription, booking and queue reads (P-03); a doctor's vitals summaries skip colleagues' drafts (P-05); private-note field names never reach the audit log (P-06); a password change or reset ends every other session at once (P-08); ordinary bookings can't be turned into walk-ins (P-10); Swagger OPTIONS is 405, not 500 (P-11); no `/media/` route even in development and the doctor signature is upload-only (P-01). Validation: new opening hours are refused while a shift falls outside them and slots are cut to the hours (VAL-01); a booking is exactly one slot, the server sets its end (VAL-02); age 120 accepted in the form as in Django (VAL-03); the wizard sends only changed vitals and the merged row is checked (VAL-04); fractions, extra decimals, a zero duration or bad prescription days are refused with Django's messages instead of being rounded or dropped (VAL-05); invalid input is held (not sent, kept when the step reopens) and blocks Complete (VAL-06); follow-up dates count from the visit's own day (VAL-07); history years and dates use the birth date in both editors (VAL-08); missing registration fields and the under-18 message use the forms' words (VAL-09). Deployment: Docker collectstatic builds without a database (D01); free-tier limits and the demo-only scope documented in DEPLOY.md (D02, D05, plus a demo note on /signup); `seed_demo --demo-site` required outside DEBUG (D03); health is 503 when the database is down (D04); a shared database cache for the throttles (D06); robots.txt and noindex on signed-in pages (D07); database TLS required (D08); the DB password is a psql variable, no longer in create_db.sql (D09). Links and quality: admin Appointments page (L01); Reschedule in the booking dialog (L02); the landing's step counts come from the wizard (8 steps, 5 for follow-ups, 11 review systems; L04); in-place sign-in on registration and booking (L05); /admin/lab is a real 404 in production (L06); the placeholder bell is hidden (L07); account and search buttons' names include their visible text (Q01); valid markup on the portal's Last visit (Q02); the admin dashboard fits 768 px (Q03). 272 backend tests (`apps/core/tests_launch.py`, `appointments/tests_rules.py`); smoke tests updated; checked in Chrome (wizard holds, reschedule, duplicate warning, admin appointments) and on a production build (lab 404, 768 px). Skipped on purpose: P-04 (the admin's complaint bridge is the user's design), P-09 (sign-up saying a mobile is already registered is deliberate), P-12 (a temporary-password session may refresh to finish changing its password). Unfinished: L03 /about placeholders wait for the real college and team details; the local database password should be rotated (it is in git history); email and paid hosting still wait for credentials.
- Deploy readiness check (after the audit fixes): the deploy check found a duplicate "Health" schema component from the 503 change (fixed: one serializer) and PyJWT used only as a transitive dependency (now pinned). Render's free plan has no Shell or one-off jobs (checked in its docs), so the guide's "run seed_demo in the Shell" step couldn't work: `seed_demo --if-empty` plus `SEED_DEMO=1` in render.yaml loads the demo data at start-up when the database is empty. DEPLOY.md: corrected build/start commands, `ENABLE_EXPERIMENTAL_COREPACK=1` on Vercel (the repo pins pnpm 12; Vercel otherwise picks pnpm from lockfile 9.0), free-tier facts (15-minute sleep, database deleted 30+14 days after creation), change `admin_demo`'s password after the first deploy. 273 tests. Unfinished: nothing is committed since Phase 11 (212 files) and nothing is pushed; the Docker image is still unbuilt locally (no Docker); /about placeholders; rotate the local database password.
- Second site audit (after deploy readiness): probed every writable endpoint with oversized, malformed and out-of-range input (a temporary test against the test database) and fixed what got through: unlimited free text (notes, narratives, advice, addresses: now 4000 / 500 characters, model `max_length`, no database change), review-of-systems entries (any JSON type, unlimited items: now text up to 100 characters, 40 per system, notes 1000), unknown systemic-examination keys and nested values, body-map points (unlimited, any coordinates: now 30, x/y 0-1, pain 0-10), unlimited complaints, diagnoses, medicines and template lines (also when a template is applied), any ICD-10 text, follow-up dates in year 9999, staff bookings decades ahead, digits and markup in a city, passwords of any length and a new password equal to the old one (the form already refused it; Django didn't); the frontend mirrors each rule (Textarea default cap, disabled Add buttons at the limit, ICD-10 held under the row, date pickers with a max). Fixed "12-step" on the login caption and the landing hero (the wizard has 8 steps). 280 tests (`apps/core/tests_limits.py`); checked in Chrome: admin resets a staff password and reception resets a portal password, each one-time password signs in, the same password is refused and a new one lands on the right home, city and ICD-10 and follow-up messages; demo logins restored with `seed_demo --logins`. Unfinished: password reset by email or SMS needs a mail or SMS service; nothing committed yet.
- Unused sign-in extras removed (after the second site audit, user's choice: neither was configured): the third-party sign-in (its accounts module, model, never-committed migration, three endpoints, the extra field on `me`, its sign-up path, admin inline, client-ID setting, the `cryptography` requirement, audit wording and setup guide; buttons on login, sign-up, the staff profile and the portal profile) and the forgot-password page with its login link. Sign-up is password only; staff and portal password resets by the admin and front desk stay. Fonts now load with `next/font/local` from `src/app/fonts` (the same Inter, Newsreader and JetBrains Mono files, SIL OFL); the admin's CSP lists no external font hosts. API types regenerated; DEPLOY.md, AUDIT.md and REPORT_PROMPT.md updated. 272 tests. Unfinished: nothing committed yet.
- Final pre-launch audit (after removing the sign-in extras): every API route probed for every role and method with junk bodies and other patients' ids (a temporary test: no 5xx, no reads of another patient's records, only legitimate writes) and the production build crawled per role (35 pages, no console errors or failed API calls; dev pages, `/admin/lab` and unknown URLs 404). Fixed: no security headers on Next.js pages (clickjacking, sniffing; now `headers()` in next.config); `change-password` unthrottled (current password guessable from a stolen session; now 5/min per user); the Django admin login unthrottled (now 5/min per address, `apps/core/admin_guard.py`); image uploads limited by bytes only (a small PNG could unpack into hundreds of MB during thumbnails or the PDF letterhead; documents now at most 10,000 px a side and 40 MP, the logo 2,000 px, also checked in the browser); a stray line at the end of prod.py. Checked and fine: post-login `next` redirects, CSRF origin checks, proxy count for Vercel + Render, verify tokens, the completion check ignoring an empty vitals row. 276 tests (`apps/core/tests_final.py`). Unfinished: nothing committed yet.
- Fresh-clinic test (after the final audit): backed up the database (`~/Documents/CaseFlow-backups/`, outside the repo), emptied it (`flush`) and started as a new clinic would: `createsuperuser` (always ADMIN), clinic settings, two doctors with shifts and a receptionist, first sign-ins with forced password changes, two registrations (one with a Hindi name), a booking, check-in, vitals at the desk, the full case by the doctor (history, review of systems, examination, diagnosis, prescription, follow-up), completion, PDF, the patient's portal (password change, visit without private notes, PDF, a follow-up request) and the desk confirming it; 77 checks through the /api proxy, each step trying invalid input first (all refused with the right message), plus every role's dashboard in Chrome (an empty doctor too). Fixed in the analytics panel: "1 visits" / "1 patients" (busiest day, dial centre, doctor rows), the complaint bridge printing link counts beside a diagnosis (a visit with two complaints showed the diagnosis as 2; it now prints visits from the top lists, bands unchanged), and "0.0 visits a day" (now "under 0.1 visits"). Database restored from the backup afterwards (same counts). Unfinished: nothing committed yet.
- WhatsApp sharing removed (user's choice: not configured): the "Share on WhatsApp" button and its message in the "Prescription ready" dialog (`components/prescriptions/prescription-dialog.tsx`, which now offers the preview, Download and Print); README and REPORT_PROMPT.md updated. Unfinished: nothing committed yet.
- Deployed (after the WhatsApp removal): the site is live at https://caseflow-health.vercel.app (Vercel, Mumbai functions, builds from GitHub `main`, root `frontend`) with Django on Render (`caseflow-api`, Docker, Singapore) and PostgreSQL plus uploads in Supabase (project `caseflow`, Mumbai; user's choice of Supabase as the backend store). The user's own local setup (their admin, Shivalik Family Clinic, two doctors, a receptionist, one patient and visit) was copied in instead of demo data; `SEED_DEMO` and Render's database removed from `render.yaml`. Production uploads go to a private Supabase Storage bucket through `django-storages` (S3, session-token sign-in; `S3_*` settings in `prod.py`). Supabase's public REST API could read the patient tables, so `anon`/`authenticated` lost every right on `public` (also for future tables) and row-level security is on. Vercel needed explicit pnpm 12 install/build commands (it missed `packageManager` under a root directory). Checked: pages 200, `/ui` and `/admin/lab` 404, health ok, a wrong sign-in gets 401 through the proxy (cookies and CSRF fine). Secrets in `~/.caseflow-deploy.env` (outside the repo). Unfinished: the user's first real sign-in, a prescription PDF and an upload on the live site still to be checked; the user's network blocks port 5432 (6543 works); free Render sleeps after 15 minutes; `DJANGO_HSTS_SECONDS` is 3600 for now; the backend test suite writes stray files into `backend/media/`.
