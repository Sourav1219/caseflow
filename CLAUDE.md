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
psycopg[binary]. Database: PostgreSQL 16+. Time zone Asia/Kolkata. API base path /api/.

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
- DOCTOR: everything clinical for patients.
- PATIENT: only their own records, never doctor_private_notes, never other patients.
- ADMIN: staff, clinic settings, analytics, audit log.
Every permission is enforced in Django on every request; the frontend only hides UI.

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
- Clay (light #B4583A fills / #A84F33 small text) is rare: eyebrows, text links,
  one highlight per screen. Never a main button.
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
Fonts: Newsreader (headings, `font-display`, h1-h3 by default), Inter (body/UI, `font-sans`),
JetBrains Mono (IDs, vitals, `font-mono`). All self-hosted with next/font in `src/app/layout.tsx`.

## Components
- `components/ui` = shadcn (radix-nova) restyled for Sage and paper; keep their props, change looks only.
  Buttons are pills (default h-10; sizes xs/sm/lg/icon*), variants default (pine), outline, secondary, ghost,
  destructive, link (clay text) and `inverse` (for `bg-inverse` sections). Inputs/select/textarea: h-10,
  `bg-subtle` + `border-line-strong`, sage focus ring. Badges are pills with variants default (chip),
  secondary, outline, success, warning, urgent/destructive, done, alert; put an icon or word inside status
  badges. Cards: radius 20px + top highlight. Tooltips use `bg-inverse`. Tabs and toggles are pill segments;
  Tabs has a sliding pill (shared layoutId spring). Buttons: trailing `data-icon="inline-end"` icons nudge
  on hover, `loading` prop shows a spinner. Menus/popovers/dialogs open in ~200ms with an ease-out curve.
- Also available: alert-dialog (confirmations), combobox (Base UI, searchable picker), breadcrumb,
  pagination, empty, item, hover-card, kbd, spinner, button-group, toggle, toggle-group.
- `components/app`: ChoiceChips (multi-select pills, e.g. symptoms), ActionButton (Save → Saving… → Saved
  morph for async actions), FloatingInput (label floats on focus; `inputClassName` for the input),
  ThemeToggle (Skiper half-moon icon; `reveal` = circular theme reveal, public navbar only), BackendStatus,
  SiteFooter (public footer: scroll-gathered wordmark + Skiper credit), Logo, Providers, DashboardHome
  (every role's dashboard; per-role figures, actions and cards in its ROLE_DASHBOARDS),
  SectionPlaceholder, PageTransition, StatusScreen (403/404), ProfileDetails.
- `components/auth`: LoginForm, ChangePasswordForm + StrengthMeter, PasswordInput, FormAlert (shake),
  BrandPanel + our own heartbeat Lottie, AuthProvider (`useAuth()` → user, role, logout), SessionGuard /
  RoleGate (server), SessionRestore.
- `components/dashboard`: TodayBanner (dark pine banner: greeting, three figures, two actions, SageSprig),
  SageSprig (our own sage line drawing that draws itself, then sways), DashboardCard (titled card with a
  placeholder; `follow` = MouseFollowCard).
- `components/shell`: AppFrame (server) → AppShell (collapsible sidebar, sheet or portal tabs on mobile),
  TopBar, CommandMenu (Ctrl K), Notifications, UserMenu. Nav, titles and breadcrumbs: `src/config/nav.ts`.
- `components/landing`: the public-page sections (navbar, hero + 3D heart, stats, how it works, bento,
  portals, preview, tech strip, FAQ, CTA); all copy in `landing/content.ts`, product facts only (no
  testimonials or usage numbers). About-page data in `src/content/about.ts`.
- `components/fx` (animated, public pages mainly): AnimatedLink, TextRoll, StackedCards, ScrollRevealText
  (adapted from Skiper UI free tier), MouseFollowCard (skiper61), ArrowIcon (skiper99), AnimatedNumber
  (NumberFlow), BlurFade (/ui only), LenisProvider (`useLenis()` for anchor scrolling), and our own CSS pieces
  for the brief: WordStagger, LightLines, Marquee.
- Sourcing rule (user's choice): motion-heavy pieces (animations) come from Skiper UI only; simple icons and
  toggle buttons may come from Skiper UI or Watermelon UI. Brief-specific effects with no Skiper equivalent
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
`src/instrumentation.ts` strips client X-Forwarded-For; keep `/api/:path*` in the proxy matcher, or
Next won't fill in the real address.

## Patients
Registering creates the portal user (username = patient ID, one-time `temp_password`); Django blocks
every endpoint except me/change-password/logout while `must_change_password` is set. Photos are only
served by /api/patients/{id}/photo/ (never /media/ URLs). Reception may record allergies at
registration only, and never sees the other medical history. Shared screens:
`components/patients` + `lib/patients` (role rules in `access.ts`, history cards in
`history-config.ts`).

## Case wizard (Phase 8)
`/doctor/visits/[id]`, 8 steps (`WIZARD_STEPS` in `lib/visits/clinical.ts`): vitals, complaints, present
illness (+ pain face, body map), past/family/social history, review of systems, examination, diagnosis and
plan, review and complete. `components/visits`: AutosaveProvider (each step `schedule(key, save)`s only its
own section; 1.5 s debounce, retries, Saving/Saved/Offline chip, Ctrl+S `flush()`), steps/, BodyMap,
PainScale, DictationTextarea (Web Speech API, en-IN), Stepper/SummaryRail, DraftsList, StartCaseButton.
Backend: `POST patients/{id}/visits/start/` (idempotent per patient, doctor and day), `GET visits/drafts/`,
`GET/PUT visits/{id}/history/` (writes the patient's history, snapshots it on the visit), and `complete`
requires vitals, a chief complaint and a diagnosis (400 + `missing`; `missing_for_completion` on every
visit). Completed visits are read-only (409).

## Visits and follow-ups (Phase 9)
`Visit.follow_up_form` (set only by `POST patients/{id}/visits/follow-up/`) selects the short wizard:
`FOLLOW_UP_STEPS` keeps the full wizard's step numbers (1, 2, 6, 7, 8), shown as 1-5; step 2 is
ProgressStep, and completion needs progress or a new complaint instead of a chief complaint.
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
non-cancelled, non-walk-in bookings − past), `TRANSITIONS` (also enforced on PATCH; mirrored in
`lib/appointments/booking.ts`), `walk_in`, `todays_queue`. Status side effects stay in
`cases.services.apply_appointment_status` (now also stamps `Appointment.checked_in_at`, the start of
the wait). `apps/portal` builds every query from the signed-in patient's own Patient row, so other
patients' records are 404; its serializers are separate on purpose (never reuse staff serializers
there). A patient asking for someone else's prescription PDF also gets 404. Frontend:
`components/appointments` (board, dialogs, PatientPicker, `use-booking.ts`), `components/queue`,
`components/portal` (pages wrap `PortalPage`); `DocumentLibrary` takes a `DocumentSource` so staff and
portal share the document grid.

## Motion rule
Heavy animation only on public pages (landing, about, login). Inside the app: subtle, 150–300 ms,
never blocking typing. One agreed exception: the dashboard banner's SageSprig draws itself once (~2 s)
and then sways gently; it is decorative, large screens only, and still for reduced motion. Every animation respects prefers-reduced-motion.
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

After finishing each phase, append one line to the Progress log: phase number, what was built, anything left unfinished. Keep CLAUDE.md and AGENTS.md identical.
