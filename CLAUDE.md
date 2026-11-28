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

## Theme "Sage and paper" (light + dark)
Single source of truth: `frontend/src/app/globals.css`. Values and variable names are exactly those of
the Sage and paper colour-system guide; don't invent extra colours and never write a hex/rgb value or a
Tailwind palette class (`bg-white`, `gray-*`, `blue-*`) anywhere else. `/ui` (dev only) shows every token
in both themes; check it after any change.
- Light: paper #F7F5F0 page · card #FFFFFF · mist #E6ECE7 alternate sections · subtle #F2F1EC chips,
  input fill, hover rows · pine #1F3A33 primary buttons and headings (hover #2B4C43) · body #3D4A45 ·
  muted #5F6B66 · lines #E3E1DA / soft #EEECE6 / strong #CFD6D0 (inputs).
- Dark: warm charcoal, not green: paper #131514 · card #1A1D1B · mist #202421 · subtle #262A27 ·
  pine becomes a pale sage button #D5E3D9 with paper-coloured text · headings #EDEAE2 · body #C5C9C3.
- Clay (light #B4583A fills / #A84F33 small text; dark #D98C6E / #E09B7F) is rare: eyebrows, text links,
  one highlight per screen. Never a main button.
- Sage (light #7E9A8B) is never text in light mode; in dark (#9DC3AE) it may be used for links and icons.
- Dark sections and footers use `bg-inverse` + `text-on-inverse` / `text-on-inverse-body` /
  `border-on-inverse-line`, NEVER `bg-pine` (pine turns pale in dark mode). Buttons inside them:
  `bg-on-inverse text-inverse`.
- Status pairs, product UI only: `bg-status-{active,waiting,urgent,done,alert}-bg` with the matching
  `-text`. App aliases: `bg-success text-success-foreground` (active), `bg-warning ...` (waiting),
  `bg-alert text-alert-foreground` (urgent: allergies, critical flags). Status never by colour alone:
  add an icon or a text label.
- Charts `--chart-1..5` = pine, clay, waiting-text ochre, sage, muted ink.
- Shape: radius sm 8px, md 14px, lg 20px, pill 999px. Shadows: only `shadow-card` (`--shadow-card`,
  becomes a 1px border in dark mode); small UI shadows are off. Focus uses `--focus-ring`.
- No gradients, glows or glass effects (the old `.glass`/`.glow` utilities are gone): flat colour and
  1px borders. Photos get `brightness(.92)` in dark mode. The fx AuroraBackground/SpotlightCard are
  off-brand for this theme unless restyled.
- Both naming systems switch with the theme: the guide's names (`bg-paper`, `bg-pine`, `text-ink-heading`,
  `text-clay-text`, `border-line` ...) and shadcn's semantic names (`bg-primary`, `bg-background`,
  `text-muted-foreground` ...), which are mapped onto the guide variables.
- Contrast: every guide pair passes WCAG AA (normal text >= 4.5:1).
Fonts: Newsreader (headings, `font-display`, h1-h3 by default), Inter (body/UI, `font-sans`),
JetBrains Mono (IDs, vitals, `font-mono`). All self-hosted with next/font in `src/app/layout.tsx`.

## Motion rule
Heavy animation only on public pages (landing, about, login). Inside the app: subtle, 150–300 ms,
never blocking typing. Every animation respects prefers-reduced-motion.
Recharts ignores prefers-reduced-motion: always pass `isAnimationActive={false}` to chart series.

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

After finishing each phase, append one line to the Progress log: phase number, what was built, anything left unfinished. Keep CLAUDE.md and AGENTS.md identical.
