# CaseFlow design record

Design directions explored during the in-app redesign, kept so they can be reused later. Each entry
lists what it looks like, where the code lives, and how to see it running. Everything follows the
"Sage and paper" rules in `CLAUDE.md` (theme tokens only, light and dark, status never by colour
alone, reduced motion respected).

## Decision log

- 30 Nov 2026: the analytics section ships with **v1** (KPI ledger, top registers, patient dots, doctor
  rows) **except the clinic calendar**, which is replaced by one of the "Visits by day" options below.
  The headline-figure options A/B/C are parked (kept here for later).
- 30 Nov 2026: the three whole-page dashboard demos were not taken; the dashboard is redesigned one piece at
  a time. Complaints and diagnoses: **option C, the bridge**, shipped as `ComplaintBridge` (API
  `complaint_links`).
- 1 Dec 2026: Clinic settings is **option G, Clock and card** (made compact), shipped as `ClinicSettingsPage`
  with `ClinicCard` and `ClinicClock`.
- 1 Dec 2026: the Patients list is **option C, Find first**, with a normal-height search (the user's request),
  shipped in `PatientsList` for every role.
- 1 Dec 2026: the Audit log is **option A, Day book**, shipped in `AuditLogPage` (API `?flagged=true`).
- 1 Dec 2026: the Staff page is **option A, The week rota**, shipped as `StaffRota` + `StaffSheet`.
- 1 Dec 2026: Recent activity is **option C, Worth a look**, shipped as `ActivitySummary` (API
  `audit-logs/summary/`).
- 30 Nov 2026: "Visits by day" is **option 2, Radial month** (`visits-radial.tsx`). Periods over 92 days
  draw one spoke per week; spokes with more than 14 visits become solid two-part strokes; arrow keys
  step through the days. Options 1 and 3 and the calendar are parked in the lab.

## Analytics v1: "Clinic ledger" (explored 30 Nov 2026; chosen, except the calendar)

![Analytics v1, light](analytics-v1/light.png)

Dark: [analytics-v1/dark.png](analytics-v1/dark.png) · Phone: [analytics-v1/phone-calendar.png](analytics-v1/phone-calendar.png) ·
The dashboard before the redesign: [analytics-v1/before.png](analytics-v1/before.png)

**Idea.** Read the clinic's month like a register book instead of a SaaS chart kit.

| Piece | What it shows | File |
|---|---|---|
| KPI ledger | Six figures in one ruled card (hairline grid, not six boxes). Each: number (counts up once), change on the previous period with an arrow and a word ("9 more", "1.9 pts lower"; good/bad tinted with the status text colours, neutral for figures that are neither), and one small picture: daily bars for counts (closed days left out), a split bar for new/returning and follow-up/first visit, consultation against the slot length with a tick at the slot. | `frontend/src/components/analytics/kpi-ledger.tsx`, `sparkline.tsx` |
| Clinic calendar | Visits per day as a diary page: weeks across, weekdays down, one square per day filled with the `--heat-1..4` steps (sage to pine; in dark mode the top step stays below the pale pine, so no bright blocks), closed days hatched, today ringed, count and date inside large squares. Weekday averages on the same rows; a facts list (busiest day, busiest weekday, open days). Hover tooltip in `--inverse`; sr-only table. | `frontend/src/app/ui/lab/analytics/parked/clinic-calendar.tsx` (moved to the lab) |
| Top register | Complaints and diagnoses side by side as ranked lists with full names, a thin share bar, count, and movement against the previous period ("New", ↑/↓ n, "same"). | `top-register.tsx` |
| Patient dots | One dot per patient in age-band rows; gender by shape and colour (male filled `--chart-1`, female filled `--chart-2`, other a hollow ring in muted ink). Replaces the gender donut and age bars. Scales to 2 or 5 patients per dot on long periods. | `patient-dots.tsx` |
| Doctor rows | Admin only: share of visits bar, patients, follow-up share, consultation against the slot. | `doctor-rows.tsx` |
| View model | The data shape these pieces read (API overview + previous period, age by gender, open weekdays, slot length). | `view.ts` |

**Theme additions** (in `frontend/src/app/globals.css`): `--heat-1..4` and `--heat-ink-1..4` (mixes of
sage/pine on the card, no new colours; text on every step passes AA), animations `animate-cell-in`,
`animate-grow-x` and `cf-grow-y`.

**Motion.** Squares and dots settle in once, column by column (about 0.6 s); bars grow once (about
0.5 s). Off for reduced motion. Needs an agreed exception to the 150–300 ms in-app rule.

**Backend it would need.** `analytics/overview` would add: previous-period totals and top lists, patient
counts by age band and gender, the clinic's open weekdays and slot length.

**See it.** Dev server, then http://localhost:3000/ui/lab/analytics (`?scope=doctor` for a doctor's
view). Sample data in `frontend/src/app/ui/lab/analytics/fixture.ts`.

**Feedback.** Good, but the figures still read as "number plus a small horizontal bar"; the user asked
for a more distinctive way to show the headline figures (see v2).

## Headline figures v2: three options (explored 30 Nov 2026, parked)

![Three options, light](figures-options/light.png)

Dark: [figures-options/dark.png](figures-options/dark.png). Live: http://localhost:3000/ui/lab/analytics/figures
(dev only). Code: `frontend/src/app/ui/lab/analytics/variants/`.

| Option | Idea | Reference |
|---|---|---|
| A, Clinic pulse (`pulse-monitor.tsx`) | A patient monitor on the inverse panel: ECG grid paper, each day one heartbeat whose spike height is that day's visits, closed days flat. Read-outs in mono with segmented level meters and a half dial for consultation against the slot. The trace sweeps in once. | Our own; level meter from Watermelon `credit-usage-card` segments |
| B, Register book (`register-book.tsx`) | A ruled register page with a margin rule. Visits, patients and bookings as tally marks (bundles of five; `--chart-1` / `--chart-2` split), missed bookings as crossed circles, consultation as a clock face with the slot shaded and last period's dashed hand. Strokes write themselves once. | Our own; ledger rhythm from Watermelon `medesk-dashboard` |
| C, Instrument scales (`instrument-scales.tsx`) | Every figure read off a ruler: solid needle for now, hollow for the previous period, a bracket showing the change, shaded zones for the slot and the missed-bookings target. Needles slide in once. | Watermelon `fractional-picker` (ruler, notch pointer) |

Keyframes added for these: `cf-trace` (path draws itself), `cf-needle` (needle slides in). Option B and the
bookings figures need `bookings` counts (attended / missed) from `analytics/overview`.

## Visits by day: replacements for the calendar (explored 30 Nov 2026; option 2 chosen)

![Three options, light](visits-options/light.png)

Dark: [visits-options/dark.png](visits-options/dark.png). Live: http://localhost:3000/ui/lab/analytics/visits
(dev only). Each sits beside the shared facts list (`visit-facts.tsx`: busiest day, busiest weekday,
open days). Code in `frontend/src/components/analytics/`.

| Option | Idea | File |
|---|---|---|
| 1, Capsule stacks | One upright capsule per completed visit, stacked per day (first visits `--chart-1` below, follow-ups `--chart-2` above); closed days a hatched capsule, an empty open day a dashed one, today a soft column; weeks ruled off at Mondays. Capsules settle in once. | `…/ui/lab/analytics/parked/visits-capsules.tsx` |
| 2, Radial month | The period as a dial: days clockwise from the top, each day's visits as dots stepping outwards, closed days dashed ticks, Mondays numbered inside the ring, today's number ringed, the total in the middle (shows the hovered day instead). | `visits-radial.tsx` |
| 3, Heartbeat strip | An ECG strip on the card: grid paper in the line colours, one P-QRS-T beat per day with spike height = visits, closed days flat over a hatched band; hover marks the beat. Wiped in once, left to right. | `…/ui/lab/analytics/parked/visits-pulse.tsx` |

Shared: `hatch.tsx` (SVG 45° texture for closed days; the calendar uses it too). Keyframe added: `cf-wipe`
(left-to-right reveal, used instead of dash-offset drawing in stretched SVGs).

## Admin dashboard: three directions (explored 30 Nov 2026, awaiting a choice)

**Brief (user's words, summarised).** The dashboard still reads as charts and cards "dumped" on the
page, like a banking or government site. Wanted: something original, uncluttered, animated on scroll
and hover in the spirit of the landing page, which changes the look of the whole app.

**Shared rules.** Sage and paper tokens only, light and dark, status never by colour alone, reduced
motion respected, admin-safe content (tokens and counts, no patient names, reasons or clinical
records). One idea on screen at a time instead of a grid of cards. Sample clinic with the clock fixed
at 11:42 on Monday 30 November (`frontend/src/app/(app)/admin/lab/_lab/sample.ts`).

**See it.** Dev server, log in as the admin, open http://localhost:3000/admin/lab (dev only: the
layout 404s in production). The pill bar at the top switches between the three.

| Demo | Idea | File |
|---|---|---|
| 1, The clinic day (`/admin/lab/day`) | Each booking is a test tube on the clinic's hours (one lane per doctor) whose fill follows the patient: empty booked, a third waiting, two thirds and gently moving with the doctor, full when seen; a dashed tube is a walk-in, a slashed one a missed booking. Scrolling keeps the stage pinned and steps the camera back along the same time axis: today becomes one row of the week, then one row of the month (semantic zoom). The clay now-line is the page's one highlight. Hover a tube for its token and state. | `_lab/day-zoom.tsx`, `_lab/tube.tsx` |
| 2, One crowd (`/admin/lab/crowd`) | One crowd of dots on a pinned stage regroups for each chapter as you scroll: today's bookings along the way through the clinic, the month as a calendar of small clusters, new and returning people, why they came, what was found, ages (shape and colour for gender), the two doctors. Groups are sunflower-packed; hover a group and the read-out names it. | `_lab/crowd.tsx` |
| 3, Read the month (`/admin/lab/story`) | The dashboard as five paragraphs in large type that brighten word by word as you scroll. Figures in the text are live: hovering, focusing or tapping one opens its detail under the paragraph (today's tube rack, the month's tubes, dot rows, ranked lists, comparisons). | `_lab/story.tsx` |

All three end with the same quiet section (`_lab/housekeeping.tsx`): each person's shift drawn on the
clinic's hours with the now mark, the clinic's week as tubes (Sunday hatched), and recent activity as
sentences on a line that draws itself with scroll (the landing's "How it works" technique).

![Demo 1, today](dashboard-lab/1-day-today.png)

Demo 1: [month view](dashboard-lab/1-day-month.png) · [today, dark](dashboard-lab/1-day-today-dark.png).
Demo 2: [all seven chapters](dashboard-lab/2-crowd-chapters.png). Demo 3: [today](dashboard-lab/3-story-today.png) ·
[complaints opened](dashboard-lab/3-story-complaints.png).

**Motion.** Scroll-linked and longer than the in-app 150–300 ms rule (zoom, regrouping springs, word
reveal), so whichever is chosen needs an agreed exception in `CLAUDE.md`. Lab keyframes live in
`_lab/tube.tsx` (`LabKeyframes`) until then; Lenis smooth scroll wraps the lab only.

**Known gaps (demo quality).** Demo 1 on phones squeezes the tubes (a phone layout would run the day
downward); demo 2's chapters are measured for a 1280+ px stage first; the data is sample only (live
wiring would need per-booking times for the admin without names, which `queue/today` now withholds,
so a counts-and-times endpoint).

## Complaints and diagnoses: three replacements for the two ranked cards (explored 30 Nov 2026)

The user found the two "Most common complaints / diagnoses" cards cluttered (eight ruled rows each,
bars, "New" / "same" badges) and asked to redesign the dashboard one piece at a time, starting here.
Each option is one panel in place of both cards, beside "Who we saw". Live page (dev only):
http://localhost:3000/admin/lab/registers, with a Live data / Sample month switch. Code:
`frontend/src/app/(app)/admin/lab/_lab/registers.tsx`.

| Option | Idea |
|---|---|
| A, Two ribbons | Each list is one strip split by share (top six plus "n more", tones of `--chart-1`, lower in dark). Hovering or focusing a part grows it, underlines it in clay and names it in one caption: count, share, change on the last period. |
| B, In words | No bars. At most two leaders in large type with their count and change, then up to three more in one sentence ("2 each" when tied), then the rest as one quiet line. Hover or focus a name for its count and change. |
| C, From complaint to diagnosis | One picture for both: complaints on the left, diagnoses on the right, bands sized by how often a complaint ended in a diagnosis. Hover a name to trace it in clay. Needs complaint–diagnosis pair counts from `analytics/overview` (not built; sample data only). |

## Recent activity: three replacements for the raw audit rows (explored 1 Dec 2026)

The card listed the last six audit rows ("admin_demo · Signed in user", an IP address underneath). The
real log is mostly routine: of 558 rows, 213 sign-ins and 239 opened records. Each option separates that
routine from what an admin should notice (deletions, downloads, staff-account, password and settings
changes) and names people properly ("You", "Dr. Mehta", "Pooja", "Patient PCT-…"). Live page (dev only):
http://localhost:3000/admin/lab/activity, with Sample day / Live: today / Live: 7 days. Code:
`frontend/src/app/(app)/admin/lab/_lab/activity.tsx`.

| Option | Idea |
|---|---|
| A, Who was in, and when | One lane per person on a time axis (ticks on round clinic hours): working stretches as soft bands, every entry a mark by kind (clay diamond worth a look, pine dot a change, faint dot an opened record, tick a sign-in or out). Hover a mark for the sentence. |
| B, In sentences | One line per person summing up what they did, most telling first ("You deleted 4 patients, deleted a staff account …, and 9 other things"); a clay ring when something is worth a look. Open a line for the latest entries, with repeats folded ("Signed in 23 times, since 1:46 am"). |
| C, Worth a look | The few events that matter as calm rows with an icon, who, what and when ("n more in the audit log" past five); everything routine folded into an hour strip and one sentence ("4 people signed in 83 times, opened 159 records and made 35 everyday changes"). |

The lab reads up to three pages of `GET audit-logs/` (100 rows each); the chosen option should get a
small summary endpoint instead.

## Staff page: three directions (explored 1 Dec 2026)

The page was a plain table (name, role, contact, status, last sign-in) holding three people on an
otherwise empty screen. The staff records carry weekly schedules, and with the real hours they show a
gap the table hid: no doctor is in from 2 to 5 pm Monday to Friday, and from 1 to 5 pm on Saturday.
Live page (dev only): http://localhost:3000/admin/lab/staff, with the real staff and clinic settings
(actions only preview). Code: `frontend/src/app/(app)/admin/lab/_lab/staff.tsx`.

| Option | Idea |
|---|---|
| A, The week rota | One sentence on top (who there is, and when no doctor is in), then the week: a row per person with their shifts drawn on each day's opening hours, front desk without set hours as dashed tracks, and a "No doctor in" row in clay. Point at a day to read it; click a person for a side sheet with details and actions. |
| B, Staff badges | Each person as a clinic ID badge (punched slot, initials, name, specialty, registration number), their week as seven tubes filled by hours, weekly hours, status and last sign-in; "Add staff" as an empty dashed badge. Badges rise in and lift on hover. |
| C, Who's on now | Who is on shift this minute with a ring showing how far through the shift they are (or "Next in: Dr. Mehta, today at 9 am"), then a compact directory whose rows open in place (contact, week, edit, reset password). |

## Audit log: three directions (explored 1 Dec 2026)

The page was a raw table (timestamp to the second, username, an action badge, "User #10", a JSON panel).
The log must stay complete and searchable, so every option keeps every entry and makes it readable.
Live page (dev only): http://localhost:3000/admin/lab/audit, with the latest 500 entries. Code:
`frontend/src/app/(app)/admin/lab/_lab/audit.tsx` (wording shared with `_lab/activity.tsx`).

| Option | Idea |
|---|---|
| A, Day book | Entries as sentences ("Dr. Mehta opened a patient record PCT-2026-0009") under day headings with counts ("118 entries, 9 worth a look"); back-to-back repeats folded ("You signed in 9 times, since 10:53 pm", opens in place); entries worth a look in clay; person filter and "Only worth a look". An entry opens a side panel in words: who, record, patient, what changed, device ("Chrome on Windows"), IP. |
| B, The month at a glance | The day book under a 30-day strip (routine, changes, a clay diamond on days with something worth a look); choose a day to read it. |
| C, Trails | Choose a person or a patient and read their trail as a timeline of sessions (a pause of 45 minutes starts a new one), each session folded. |

## Patients list: three directions (explored 1 Dec 2026)

The list was a sortable table (name, ID, age and gender, phone, registered; reception and doctors also
see last visit and an allergy marker). Live page (dev only): http://localhost:3000/admin/lab/patients,
with the real patients as the admin sees them. Code: `frontend/src/app/(app)/admin/lab/_lab/patients.tsx`.

| Option | Idea |
|---|---|
| A, Card index | Patients as index cards in a drawer: a file tab with the patient ID, name in display type, age, gender, city, phone and "registered 5 months ago"; letter dividers and an A-Z rail that jumps to a letter (letters with nobody greyed). |
| B, The register over time | Twelve months of registrations as columns of dots (one per patient, point at a dot for the name); choose a month to read it; the list below grouped by month ("November 2026, 5 registered"). |
| C, Find first | One large search that finds as you type (name, ID or phone, matches highlighted, arrow keys and Enter), and the latest registrations as quick links; the full list, sorting and filters one click away. |

Any of them keeps the role rules: the admin never sees last visit or allergies; reception and doctors
would see them on the cards or rows.

## Clinic settings: three directions (explored 1 Dec 2026)

The page was three stacked form cards (clinic, logo, opening hours) with a small letterhead preview.
Live page (dev only): http://localhost:3000/admin/lab/clinic; all three edit one draft of the real
settings (nothing saved). Code: `frontend/src/app/(app)/admin/lab/_lab/clinic.tsx`.

| Option | Idea |
|---|---|
| A, Edit on the paper | The page is a prescription sheet: type on the letterhead itself (name, tagline, address, phone, email look printed until pointed at), click the logo slot to upload; the opening hours are the sheet's footer ("Open Monday to Saturday, 9 am to 8 pm. Appointments in 15-minute slots.") and open the hours editor. |
| B, The week you can shape | A compact details form beside the week: drag (or arrow-key) the opening and closing edges, choose a day to open or close it, slots drawn as ticks; the effect in a sentence ("36 fifteen-minute slots a day for each doctor") with the hours no doctor is in, from the staff rota. |
| C, Settings as a sentence | One paragraph in display type whose values are chips you click to change ("We're open Monday to Saturday from 9 am to 8 pm, and patients book 15-minute slots."). |
| D, The clinic's signboard | The sign at the door on the inverse panel: name, tagline, address and contacts edited on the sign; the opening hours as a door plaque (a row per day, "Closed" on Sunday) that opens the hours editor; a lamp says "Open now, until 8 pm" or "Closed now, opens today at 9 am". |
| E, Where it shows | A compact form beside live previews of every place a setting appears: the prescription letterhead, the patient's booking screen (the real slot times from the hours and slot length) and the portal header; each preview flashes a sage ring when a change reaches it. |
| F, The clock | The opening hours as an arc on a 24-hour clock face (like the visits dial): drag either end or use the arrow keys, slots as dots along the arc, the clay hand is now, "10 hours, 40 slots" in the middle; day pills and slot length below. |
| G, Clock and card | Built on F at the user's request ("easy to edit and looks great"): the clinic as a card where any line becomes a field on click (Enter or leaving keeps it, Esc cancels) and the logo circle uploads; beside it the 24-hour clock with the opening-hours arc (drag the Open and Close handles or use the arrow keys, slots as dots) and an inner doctors ring (pine where a doctor is in, clay where nobody is, step through the days); days and appointment length as one-click pills; the doctor-gap sentence; a save bar that slides up only after a change. |

## Profile (A chosen)

The old page was a read-only list with one button. **Decision: A**, without the Appearance (theme) card shown in the option screenshots (the user didn't want it). Now `/profile`: ![chosen](dashboard-lab/profile-chosen.png) The lab at `/admin/lab/profile` still shows all three.

- **A, staff badge** (chosen): the details on a hanging ID badge, each line edited in place; signing in beside it. Same editing habit as Clinic settings. ![A](dashboard-lab/profile-a.png)
- **B, in your words:** sentences with blanks to type in. ![B](dashboard-lab/profile-b.png)
- **C, your keys:** detail tiles, then what the role can and can't open. ![C](dashboard-lab/profile-c.png)

## Banner art per role (doctor first, options)

The sage sprig stays the admin's. Each role gets its own drawing in the banner (`TodayBanner` `art`).
Live at `/ui/lab/banner` (dev only, no sign-in needed, so any role can look; also in the admin lab) with "Play again". All draw once (~2 s), then idle gently; still for reduced motion.

Round 2, at the user's request "something better and similar like the admin one": botanical drawings in the sprig's own style (`src/app/ui/lab/banner/botanicals.tsx`).

- **D, Healing vine:** a staff with a vine winding up it, the Rod of Asclepius drawn as a plant; a leaf at every turn, clay buds at the top. ![D](dashboard-lab/banner-doctor-D.png)
- **E, Chamomile:** three stems open into chamomile flowers with clay centres, a bud and feathery leaves; the heads nod. ![E](dashboard-lab/banner-doctor-E.png)
- **F, Eucalyptus** (**chosen** for doctors; now on their dashboard): arching branches of round hanging leaves with clay gumnuts at the tips. ![F](dashboard-lab/banner-doctor-F.png)

Set aside (round 1, objects rather than plants): A pulse, B case notes, C Rx pad (screenshots `banner-doctor-A/B/C.png`).

### Reception (H chosen)

Doctors have the eucalyptus, the admin the sage sprig. For the front desk, in the lab at `/ui/lab/banner` (reception banner): the healing vine (D) and chamomile (E) from the doctor round, plus two new plants in `banner-art.tsx`:

- **G, Olive branch:** two arching branches of slim leaves with clay olives hanging on stalks; welcome and peace. ![G](dashboard-lab/banner-reception-G.png)
- **H, Lavender** (**chosen**; now on the reception dashboard): five stems with spikes of buds that open from the bottom up, clay at the tips, narrow leaves at the base; the calm of a waiting room. ![H](dashboard-lab/banner-reception-H.png)

### Patient portal (G chosen)

The last role without its own drawing (it shows the sage sprig for now). In the lab at `/ui/lab/banner` (portal banner): two new plants in `banner-art.tsx`, plus chamomile (E) and the olive branch (G) from earlier rounds.

- **I, Tulsi:** holy basil, tiers of paired leaves up a stem topped with a clay flower spike; a home remedy loved across India. ![I](dashboard-lab/banner-patient-I.png)
- **J, Jasmine:** a climbing vine of small leaves with five-petal flowers and clay buds; welcome and fragrance. ![J](dashboard-lab/banner-patient-J.png)
- **E, Chamomile:** ![E](dashboard-lab/banner-patient-E.png)
- **G, Olive branch** (**chosen**; now on the portal home): ![G](dashboard-lab/banner-patient-G.png)

## Landing accent, round 1 (ochre; superseded by round 2 below)

The user compared the landing page's clay accent with ochre, plum and harbor teal in a standalone preview (CSS injected into a copy of the page) and picked **ochre**. Rebuilt as a proper demo at the dev-only `/ui/lab/accent?accent=ochre&theme=light` (chips for all four, light/dark, a jump menu). ![demo](dashboard-lab/accent-lab.png)

Refinements on the sample:

- **Real tokens, no injected CSS.** `html[data-accent]` in `globals.css` re-points `--clay`, `--clay-text`, `--clay-tint` and `--on-inverse-accent` with a light/dark pair per accent, so the "no hex outside globals.css" rule holds and the demo page only sets one attribute. Production never sets it, so the app and the live landing are unchanged.
- **Contrast checked.** Ochre text is 5.2 to 6.4:1 in light and 7.9 to 11:1 in dark on paper, card, mist and its own tint (original clay: 4.5 to 5.5:1, 4.46 on its tint).
- **The underline under "beautifully." is drawn once** (0.9 s, after the words settle) instead of sitting there static; reduced motion shows it finished.
- **The heart's floating specks follow the accent** (the 3D scene now also watches `data-accent`), so the hero no longer mixes clay specks with ochre type.
- **Restraint:** the accent appears in the hero word, badge, specks, a short dash above each figure, each section's eyebrow with a rule, the step timeline and the portal chips; the pine bands and footer keep their cream and use the light ochre only where an accent sits on dark.
- **Scope:** ochre is close to the product's "waiting" status colour (`--status-waiting-text`), so it stays on the public landing and must not be applied to the app screens.

| | Original clay | Ochre |
|---|---|---|
| Light | ![](dashboard-lab/accent-original-light.png) | ![](dashboard-lab/accent-ochre-light.png) |

Dark ochre: ![](dashboard-lab/accent-ochre-dark.png) Timeline: ![](dashboard-lab/accent-ochre-how.png) Portals: ![](dashboard-lab/accent-ochre-portals.png)

## Landing accent, round 2: colours that stand apart from pine

The user found clay merges with the primary pine. Measured: clay against pine is only **2.57:1**, since both are dark mid-tones, so a clay word beside pine type nearly matches in darkness. Candidates were tested for separation as well as hue (fill against pine): **marigold 5.76:1**, vermilion 3.33:1, raspberry 2.66:1, cobalt 2.65:1 (the last two merge about as much as clay, only in another hue). Demo: `/ui/lab/accent?accent=marigold&theme=light` (chips: Original clay, Marigold, Vermilion, Raspberry, Cobalt). ![demo](dashboard-lab/accent-lab2.png)

How the accents are built (`globals.css`, `html[data-accent]`): each has a bright **fill** (the hero's highlighter mark, dashes above the figures, specks round the heart, chip tints) and a darker **text** shade for small type that passes WCAG AA on paper, card, mist and the tint (4.7 to 7.3:1); in dark mode both are the light value, which is also used on pine bands. The hero's italic word keeps its ink colour and gets a **highlighter mark drawn once** behind it (the right image for case notes), and in dark mode a **bright underline** instead (a translucent block went muddy behind cream type). The timeline stays sage (the ochre timeline in round 1 looked heavy).

| | Light | Dark |
|---|---|---|
| Original clay | ![](dashboard-lab/accent2-original-light.png) | |
| **Marigold** (recommended) | ![](dashboard-lab/accent2-marigold-light.png) | ![](dashboard-lab/accent2-marigold-dark.png) |
| Vermilion | ![](dashboard-lab/accent2-vermilion-light.png) | |
| Raspberry | ![](dashboard-lab/accent2-raspberry-light.png) | |
| Cobalt | ![](dashboard-lab/accent2-cobalt-light.png) | |

Caveats: marigold and vermilion sit near the product's "waiting" and "urgent" status colours, so the accent stays on the public landing and never reaches the app screens; marigold's fill is only 1.96:1 against paper, which is fine for decoration (marks, dashes, specks) but never for text, which is why text uses the darker shade.

## Landing accent: ochre chosen

Decision: **ochre**, the user's original pick, now live on the public pages (the landing page and /about) instead of the demo. The shipped version is their exact ochre (`#80570d` light, `#eac277` dark) as one colour. (A first live version also had a softer gold fill, `#dda22b`, for the highlighter block, the dashes and the specks; the user said it read as marigold, so it was removed, and the highlighter block became a plain ochre underline.) ![light](dashboard-lab/accent-live-light.png) ![dark](dashboard-lab/accent-live-dark.png)

How it is wired: `.landing-accent` on the marketing layout's wrapper re-points `--clay`, `--clay-text`, `--clay-tint` and `--on-inverse-accent` (tokens in `globals.css`, no hex anywhere else), so the app screens, /login and /signup keep clay. The italic headline word, the chips and the timeline follow the user's own preview (`127.0.0.1:4175`, ochre `#80570d` / `#eac277`): the word is set in ochre with a thin ochre underline, tints are 9% (light) and 12% (dark) of the ochre text colour, the timeline is ochre and portal chips have a 30% ochre border; the live page and the preview differ by about 0.13% of pixels (the turning heart, the drifting lines). ![timeline](dashboard-lab/accent-live-how.png) The other accents (marigold, vermilion, raspberry, cobalt, plum, teal) were removed. `/ui/lab/accent` compares ochre with the original clay, and removing the class from the wrapper reverts the public pages to clay.

## Ochre across the site

The user asked for ochre wherever it works. Rule used: **ochre for brand, clay for meaning.**

- **Ochre** (`--ochre`, `text-ochre`; `--on-inverse-accent` on pine bands): every text link, section labels, the dashboard banners' eyebrow and "Waiting" marker, the buds, olives, lavender tips and gumnuts of the four banner plants, the login page's heartbeat and light lines, the save bars' warning icon. On pine it reads better than the old coral (7.3:1 against 6.1:1).
- **Clay stays** where it carries meaning and must not look like decoration: entries worth a look (audit log, Recent activity), gaps (the rota's "No doctor in", the clinic clock), the body map's markers, the complaint bridge's highlight and the second chart series. Terracotta stands apart from both pine and ochre, so it still works as an attention colour.
- **Never** a status: ochre sits close to the "waiting" status colour, so status badges keep their own colours, icon and word.
- **The mouse-follow circle** (`MouseFollowCard`) is pine everywhere, 18% in light mode and 12% in dark (first 10%, which the user found too light; briefly the ochre tint, which the user found looked apart from the cards; before that the sage chip colour). It also went onto the patient portal home's two panels and the /about team cards; it stays off the landing's feature tiles (their own expand animation) and off lists, data and forms, where a moving shape behind dense content distracts.

## Cursor (tried, then removed: the normal cursor stays)

The user wanted a less common cursor. Skiper UI's skiper61 (the hover circle's source) is itself a custom-cursor technique (hide the system cursor, a dot tracks the pointer, a shape trails on a spring), so A and B are built on it (`components/fx/custom-cursor.tsx`); C is a still cursor image (`globals.css`, `[data-cursor="leaf"]`). Try them at the dev-only `/ui/lab/cursor`.

- **A, Dot and ring:** a precise pine dot and a ring trailing on a spring; over links and buttons the ring grows and fills with the hover circle's pine; pressing squeezes it. ![A](dashboard-lab/cursor-A.png)
- **B, Heartbeat** (recommended for the public pages): as A, but the idle ring pulses with the landing heart's lub-dub (1.6 s) and a click sends one soft ripple. ![B](dashboard-lab/cursor-B.png)
- **C, Leaf pointer:** a hand-drawn leaf arrow, pine, ochre over links; a still image, so no lag at all.

All three: the cursor takes the colour that shows on what is under it (pine on paper, cream on pine bands and pine buttons, dark on cream buttons); text fields, selects and editable areas keep the normal text cursor; touch screens and reduced motion keep the system cursor. Recommendation: B on the public pages (where heavier motion is allowed) and the system cursor inside the app, where people type, drag the body map's markers and the clinic clock's handles, and any lag costs precision (C is the safe choice if the app should have a custom cursor too).

Decision: **B everywhere it doesn't cause a problem.** `SiteCursor` (root layout) runs it on every page: the heartbeat ring on the public pages, the calm ring (no pulse, no ripple) in the app and the patient portal, where people read and type all day. The system cursor comes back wherever the custom one would get in the way: text fields, PDF previews and other embedded frames, disabled controls, drag handles and the body map (any element with its own cursor class), and monospaced IDs and figures. It is off for touch screens, reduced motion and high-contrast mode, and hidden when printing. Known limits: a busy page can make it stutter for a moment, and a user's enlarged system cursor can't be detected.

**Reverted:** after trying B site-wide, the user found it didn't look good. The custom cursor, its CSS and the cursor lab were removed; the whole site uses the normal system cursor.
