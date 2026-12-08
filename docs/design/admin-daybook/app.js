"use strict";
const pages = [
  ["daybook", "Daybook", "BookOpen"],
  ["coverage", "Staff coverage", "CalendarRange"],
  ["register", "Patient register", "ContactRound"],
  ["journal", "Audit journal", "Fingerprint"],
  ["settings", "Clinic settings", "SlidersHorizontal"],
];
const ui = {
  day: 0,
  hour: 11,
  patientFilter: "Active",
  patientSearch: "",
  auditFilter: "All",
  auditSearch: "",
};
const main = document.querySelector("#main"),
  sheet = document.querySelector("#sheet");
const safe = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const icon = (name) =>
  '<svg class="icon" aria-hidden="true"><use href="assets/icons.svg#' + name + '"></use></svg>';
const sum = (arr) => arr.reduce((a, b) => a + b, 0);
const route = () => pages.find(([id]) => id === location.hash.slice(1))?.[0] || "daybook";
const link = (id, label, iconName, primary = false) =>
  '<a class="btn ' +
  (primary ? "main" : "quiet") +
  '" href="#' +
  id +
  '">' +
  icon(iconName) +
  label +
  "</a>";
const action = (id, label, iconName, primary = false) =>
  '<button class="btn ' +
  (primary ? "main" : "quiet") +
  '" type="button" data-action="' +
  id +
  '">' +
  icon(iconName) +
  label +
  "</button>";
const dateTitle = () => dayName(ui.day);
const dayHead = (eyebrow, title, description) =>
  '<div class="intro"><div class="eyebrow">' +
  eyebrow +
  "</div><h1>" +
  title +
  "</h1><p>" +
  description +
  "</p></div>";
const byName = (a, b) => a.name.localeCompare(b.name, "en");
function segments(group, options, current) {
  return (
    '<div class="seg" role="group" aria-label="' +
    group +
    '">' +
    options
      .map(
        (v) =>
          '<button type="button" aria-pressed="' +
          (v === current) +
          '" data-group="' +
          group +
          '" data-value="' +
          v +
          '">' +
          v +
          "</button>",
      )
      .join("") +
    "</div>"
  );
}
function weekPicker(withCounts) {
  return (
    '<div class="week" role="group" aria-label="Select a clinic day">' +
    days
      .map(
        ([day, date, month], i) =>
          '<button type="button" data-day="' +
          i +
          '" aria-label="' +
          day +
          ", " +
          date +
          " " +
          month +
          '" aria-pressed="' +
          (i === ui.day) +
          '"><span class="day-label">' +
          day.slice(0, 3) +
          '</span><span class="daynum">' +
          date +
          " <small>" +
          month +
          "</small></span>" +
          (withCounts ? '<span class="daycount">' + sum(bookings[i]) + " booked</span>" : "") +
          "</button>",
      )
      .join("") +
    "</div>"
  );
}
function roster() {
  return doctors
    .map((doc, i) => ({ doc, i, h: doc.hours[ui.day] }))
    .sort((a, b) => (a.h?.[0] ?? 30) - (b.h?.[0] ?? 30));
}
function doctorRows() {
  return (
    roster()
      .filter(({ h }) => h)
      .map(
        ({ doc, i, h }) =>
          '<button class="minirow" data-shift="' +
          i +
          '"><span class="avatar">' +
          doc.initials +
          "</span><span>" +
          doc.name +
          '<small class="sub">Doctor</small></span><span class="time end">' +
          clockLabel(h[0]) +
          "–" +
          clockLabel(h[1]) +
          "</span></button>",
      )
      .join("") || '<p class="empty">No doctors scheduled for this day.</p>'
  );
}
function eventRow(e, compact = false) {
  return (
    '<button class="' +
    (compact ? "journal-item" : "audit-row") +
    '" data-event="' +
    e.id +
    '"><span class="time">' +
    safe(e.time) +
    "</span>" +
    (compact ? "" : '<span class="pill">' + safe(e.kind) + "</span>") +
    '<span class="who">' +
    safe(e.what) +
    "<small>" +
    safe(e.who) +
    "</small></span>" +
    icon("ChevronRight") +
    "</button>"
  );
}
function daybook() {
  const values = bookings[ui.day],
    peak = Math.max(...values),
    hour = 9 + values.indexOf(peak);
  return (
    '<section class="hero"><div><div class="eyebrow">' +
    safe(clinic.name) +
    " / Week of 30 Nov</div><h1>The clinic <em>daybook.</em></h1><p>" +
    days[ui.day][0] +
    " has <strong>" +
    sum(values) +
    " bookings</strong>. The busiest hour starts at <strong>" +
    clockLabel(hour) +
    "</strong>, with " +
    peak +
    ' appointments.</p><div class="actions">' +
    link("coverage", "Review cover", "CalendarRange", true) +
    action("register-new", "Register patient", "Plus") +
    "</div></div>" +
    '<figure class="plot"><div class="plot-top"><h2>Booking landscape</h2><span class="smallcap">30 Nov – 05 Dec</span></div><canvas aria-label="Hourly booking counts across six days. Use the hourly table for exact values." role="img"></canvas><figcaption class="plot-bottom"><span>' +
    days[ui.day][0] +
    ' selected · bookings per hour</span><button data-action="booking-table">Hourly table</button></figcaption></figure></section>' +
    weekPicker(true) +
    '<div class="split"><section><div class="section-title"><h2>Doctor coverage</h2><a href="#coverage">Open roster</a></div><p class="summary">' +
    dateTitle() +
    " · " +
    roster().filter(({ h }) => h).length +
    " doctors scheduled</p>" +
    doctorRows() +
    "</section>" +
    '<section><div class="section-title"><h2>Latest activity</h2><a href="#journal">Open journal</a></div><p class="summary">Last recorded changes at the clinic</p>' +
    events
      .slice(0, 3)
      .map((e) => eventRow(e, true))
      .join("") +
    "</section></div>"
  );
}
function gaps() {
  let cursor = 9;
  const gaps = [];
  for (const { h } of roster()) {
    if (!h) continue;
    if (h[0] > cursor) gaps.push([cursor, h[0]]);
    cursor = Math.max(cursor, h[1]);
  }
  if (cursor < 17) gaps.push([cursor, 17]);
  return gaps;
}
function demandCover() {
  const targets = bookings[ui.day],
    i = ui.hour - 9,
    booked = targets[i],
    names = [];
  let capacity = 0;
  for (const { doc, h } of roster()) {
    if (!h) continue;
    let count = 0;
    for (let start = h[0] * 60; start + clinic.slot <= h[1] * 60; start += clinic.slot) {
      if (Math.floor(start / 60) === ui.hour) count++;
    }
    if (count) {
      names.push(doc.name);
      capacity += count;
    }
  }
  const balance = capacity - booked;
  const status =
    balance === 0
      ? "Bookings match scheduled slots"
      : balance > 0
        ? balance + " spare " + (balance === 1 ? "slot" : "slots")
        : Math.abs(balance) +
          " more " +
          (balance === -1 ? "booking" : "bookings") +
          " than scheduled slots";
  return (
    '<section class="capacity"><div class="section-title"><h2>Demand and cover</h2></div><p class="summary">Select an hour to compare bookings with the ' +
    clinic.slot +
    '-minute slots in the roster.</p><div class="hours" role="group" aria-label="Coverage by hour">' +
    targets
      .map(
        (n, j) =>
          '<button data-hour="' +
          (j + 9) +
          '" aria-pressed="' +
          (j === i) +
          '"><span class="time">' +
          clockLabel(j + 9) +
          "</span><small>" +
          n +
          " booked</small></button>",
      )
      .join("") +
    '</div><div class="balance" aria-live="polite"><div class="smallcap">' +
    clockLabel(ui.hour) +
    "–" +
    clockLabel(ui.hour + 1) +
    "</div><h3>" +
    status +
    "</h3><p>" +
    booked +
    " bookings · " +
    capacity +
    ' scheduled slots</p><p class="sub">' +
    (names.length ? names.join(" · ") : "No doctor has a scheduled slot in this hour.") +
    "</p></div></section>"
  );
}
function coverage() {
  const holes = gaps();
  return (
    dayHead(
      "Staff / Weekly roster",
      "Staff <em>coverage.</em>",
      "See when doctor shifts overlap and where the clinic needs cover. Select a shift to edit the weekly schedule.",
    ) +
    weekPicker(false) +
    '<div class="toolbar" style="margin-top:28px"><div><h2>' +
    dateTitle() +
    '</h2><p class="sub">' +
    (holes.length
      ? "Uncovered hours · " + holes.map((h) => h.map(clockLabel).join("–")).join(", ")
      : "Continuous doctor cover from 09:00 to 17:00") +
    '</p></div><span class="pill">Asia/Kolkata</span></div>' +
    '<div class="schedule"><div class="roster-row"><span class="smallcap">Doctor</span><div class="ruler">' +
    [9, 11, 13, 15, 17].map((x) => "<span>" + clockLabel(x) + "</span>").join("") +
    "</div><span></span></div>" +
    roster()
      .map(
        ({ doc, i, h }) =>
          '<div class="roster-row"><span class="roster-label"><span class="avatar">' +
          doc.initials +
          '</span><span class="staff-name">' +
          doc.name +
          '</span></span><div class="track">' +
          (h
            ? '<button class="bar" data-shift="' +
              i +
              '" aria-label="Edit ' +
              doc.name +
              ' shift" style="left:' +
              (h[0] - 9) * 12.5 +
              "%;width:" +
              (h[1] - h[0]) * 12.5 +
              '%">' +
              (h[1] - h[0] >= 2 ? "Scheduled" : "") +
              "</button>"
            : "") +
          '</div><button class="time" data-shift="' +
          i +
          '" aria-label="Set hours for ' +
          doc.name +
          '">' +
          (h ? h.map(clockLabel).join("–") : "Add shift") +
          "</button></div>",
      )
      .join("") +
    "</div>" +
    demandCover()
  );
}
function searchBox(id, label, value) {
  return (
    '<label class="searchbox">' +
    icon("Search") +
    '<input id="' +
    id +
    '" type="search" autocomplete="off" aria-label="' +
    label +
    '" placeholder="' +
    label +
    '" value="' +
    safe(value) +
    '"></label>'
  );
}
function patientRows() {
  const q = ui.patientSearch.trim().toLowerCase();
  const rows = patients
    .filter(
      (p) =>
        Boolean(p.archived) === (ui.patientFilter === "Archived") &&
        [p.name, patientCode(p.id), p.city].some((s) => s.toLowerCase().includes(q)),
    )
    .sort(byName);
  return (
    rows
      .map(
        (p, i) =>
          '<button class="directory-row" data-patient="' +
          p.id +
          '"><span class="initial" aria-hidden="true">' +
          (rows[i - 1]?.name[0] === p.name[0] ? "" : safe(p.name[0])) +
          '</span><span class="who"><strong>' +
          safe(p.name) +
          '</strong><small class="code">' +
          patientCode(p.id) +
          '</small></span><span class="city muted">' +
          safe(p.city) +
          '</span><span class="pill">' +
          (p.archived ? "Archived" : "Active") +
          "</span>" +
          icon("ChevronRight") +
          "</button>",
      )
      .join("") || '<p class="empty">No matching patients. Try another name or patient ID.</p>'
  );
}
function registerPage() {
  return (
    dayHead(
      "Administration / Demographics",
      "Patient <em>register.</em>",
      "Find a person by name, patient ID or town. Open their entry to review contact details and registration status.",
    ) +
    '<div class="toolbar">' +
    searchBox("patient-search", "Search the register", ui.patientSearch) +
    segments("Register status", ["Active", "Archived"], ui.patientFilter) +
    action("register-new", "Register patient", "Plus", true) +
    '</div><div class="directory" id="patient-list">' +
    patientRows() +
    "</div>"
  );
}
function journalRows() {
  const q = ui.auditSearch.trim().toLowerCase();
  const filtered = events.filter(
    (e) =>
      (ui.auditFilter === "All" || ui.auditFilter === e.kind) &&
      [e.what, e.who, e.record].some((s) => s.toLowerCase().includes(q)),
  );
  return (
    filtered
      .map(
        (e, i) => (filtered[i - 1]?.day === e.day ? "" : "<h2>" + safe(e.day) + "</h2>") + eventRow(e),
      )
      .join("") || '<p class="empty">No events match this filter.</p>'
  );
}
function journal() {
  return (
    dayHead(
      "Administration / Record of changes",
      "Audit <em>journal.</em>",
      "Read the clinic’s changes in time order. Open an event to see who made it and which record it affected.",
    ) +
    '<div class="guided"><div class="toolbar">' +
    searchBox("audit-search", "Find a person, record or action", ui.auditSearch) +
    segments("Event type", ["All", "Create", "Update", "Sign-in"], ui.auditFilter) +
    '</div><div class="audit" id="audit-list">' +
    journalRows() +
    "</div></div>"
  );
}
function input(name, label, value, attrs = "", full = false) {
  return (
    '<label class="field ' +
    (full ? "full" : "") +
    '">' +
    label +
    '<input name="' +
    name +
    '" value="' +
    safe(value) +
    '" ' +
    attrs +
    "></label>"
  );
}
function select(name, label, options, value) {
  return (
    '<label class="field">' +
    label +
    '<span class="selectwrap"><select name="' +
    name +
    '">' +
    options
      .map(
        (o) =>
          "<option " + (String(o) === String(value) ? "selected" : "") + ">" + safe(o) + "</option>",
      )
      .join("") +
    "</select></span></label>"
  );
}
function settings() {
  return (
    dayHead(
      "Administration / Clinic identity",
      "Clinic <em>settings.</em>",
      "Edit the sample clinic identity and see how it reads on printed stationery.",
    ) +
    '<div class="editor"><form id="settings-form"><div class="formgrid">' +
    input("name", "Clinic name", clinic.name, 'required maxlength="90"', true) +
    input("address", "Address", clinic.address, 'required maxlength="150"', true) +
    select("slot", "Appointment interval (minutes)", [10, 15, 20, 30, 45, 60], clinic.slot) +
    '</div><div class="actions"><button class="btn main" type="submit">Apply demo settings</button></div></form>' +
    '<figure class="letter"><figcaption class="smallcap">Letterhead proof</figcaption><div class="letter-title" id="proof-name">' +
    safe(clinic.name) +
    '</div><p id="proof-address">' +
    safe(clinic.address) +
    '</p><div class="paper-rule"></div><div class="line-fill"></div><div class="line-fill short"></div></figure></div>'
  );
}
const views = { daybook, coverage, register: registerPage, journal, settings };
let observer;
const shortNav = {
  daybook: "Daybook",
  coverage: "Staff",
  register: "Patients",
  journal: "Audit",
  settings: "Settings",
};
function render() {
  const page = route();
  document.querySelector("#nav").innerHTML = pages
    .map(
      ([id, label, i]) =>
        '<a href="#' +
        id +
        '" aria-label="' +
        label +
        '" ' +
        (page === id ? 'aria-current="page"' : "") +
        ">" +
        icon(i) +
        '<span class="nav-full">' +
        label +
        '</span><span class="nav-short" aria-hidden="true">' +
        shortNav[id] +
        "</span></a>",
    )
    .join("");
  document.title = pages.find(([id]) => id === page)[1] + " · CaseFlow preview";
  observer?.disconnect();
  main.innerHTML = views[page]();
  const chart = main.querySelector("canvas");
  if (chart) {
    const paint = () => {
      if (chart.isConnected) drawLandscape(chart, ui.day);
    };
    observer = new ResizeObserver(paint);
    observer.observe(chart);
    paint();
    document.fonts.ready.then(paint);
  }
}
function theme(dark) {
  document.documentElement.classList.toggle("dark", dark);
  const toggle = document.querySelector("#theme");
  toggle.innerHTML = icon(dark ? "Sun" : "Moon");
  toggle.setAttribute("aria-label", "Switch to " + (dark ? "light" : "dark") + " theme");
  const chart = main.querySelector("canvas");
  if (chart) drawLandscape(chart, ui.day);
}
function show(title, content) {
  document.querySelector("#sheet-body").innerHTML =
    '<div class="modal-head"><h2 id="sheet-title">' +
    safe(title) +
    '</h2><button class="iconbtn" data-action="close" aria-label="Close dialog">' +
    icon("X") +
    "</button></div>" +
    content;
  if (!sheet.open) sheet.showModal();
  sheet.querySelector("input:not([type=hidden]),select")?.focus();
}
function notify(message) {
  const notice = document.querySelector("#notice");
  notice.textContent = message;
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => (notice.textContent = ""), 3200);
}
function audit(kind, what, detail, record) {
  const id = events[0].id + 1;
  events.unshift({
    id,
    time: clockLabel(12 + (id - 106) / 60),
    day: "Monday, 30 November",
    who: "Demo administrator",
    kind,
    what,
    detail,
    record,
  });
}
function showBookings() {
  show(
    "Bookings by hour",
    '<p class="modal-note">One column per hour starting at the time shown. All times are in Asia/Kolkata.</p><div class="tablewrap"><table><caption class="smallcap">Week of 30 November 2026</caption><thead><tr><th scope="col">Day</th>' +
      bookings[0].map((_, i) => '<th scope="col">' + clockLabel(i + 9) + "</th>").join("") +
      "<th>Total</th></tr></thead><tbody>" +
      bookings
        .map(
          (v, i) =>
            '<tr><th scope="row">' +
            days[i][0] +
            "</th>" +
            v.map((n) => "<td>" + n + "</td>").join("") +
            "<td>" +
            sum(v) +
            "</td></tr>",
        )
        .join("") +
      "</tbody></table></div>",
  );
}
function showShift(index) {
  const doc = doctors[index],
    hours = doc.hours[ui.day];
  show(
    doc.name,
    '<p class="modal-note">Weekly ' +
      days[ui.day][0] +
      ' shift · Clinic hours 09:00–17:00</p><form id="shift-form" data-index="' +
      index +
      '"><div class="formgrid">' +
      input(
        "start",
        "Shift starts",
        clockLabel(hours?.[0] ?? 9),
        'type="time" min="09:00" max="16:45" step="900" required',
      ) +
      input(
        "end",
        "Shift ends",
        clockLabel(hours?.[1] ?? 17),
        'type="time" min="09:15" max="17:00" step="900" required',
      ) +
      '</div><p class="error" role="alert"></p><div class="actions"><button class="btn main" type="submit">Apply demo shift</button>' +
      (hours
        ? '<button type="button" class="btn quiet" data-off="' + index + '">Mark day off</button>'
        : "") +
      "</div></form>",
  );
}
function patientForm(p) {
  show(
    p ? "Edit demographics" : "Register a sample patient",
    '<p class="modal-note">Use fictional details. This preview keeps the record until you reload.</p><form id="patient-form" data-id="' +
      (p?.id ?? "") +
      '"><div class="formgrid">' +
      input(
        "name",
        "Full name",
        p?.name,
        'required minlength="2" maxlength="80" autocomplete="off"',
        true,
      ) +
      input("dob", "Date of birth", p?.dob, 'type="date" min="1900-01-01" max="2026-11-30" required') +
      select("gender", "Gender", ["Female", "Male", "Other"], p?.gender ?? "Female") +
      input("city", "Town or city", p?.city, 'required maxlength="70"', true) +
      input("phone", "Phone (optional)", p?.phone, 'type="tel" maxlength="20"', true) +
      '</div><div class="actions"><button class="btn main" type="submit">' +
      (p ? "Save demo changes" : "Create demo entry") +
      "</button></div></form>",
  );
}
const facts = (entries) =>
  '<dl class="details">' +
  entries
    .map(([label, value]) => "<div><dt>" + safe(label) + "</dt><dd>" + safe(value) + "</dd></div>")
    .join("") +
  "</dl>";
function patientSheet(id) {
  const p = patients.find((p) => p.id === id);
  show(
    p.name,
    '<p class="code">' +
      patientCode(id) +
      "</p>" +
      facts([
        ["Register", p.archived ? "Archived" : "Active"],
        ["Date of birth", p.dob],
        ["Gender", p.gender],
        ["Town or city", p.city],
        ["Phone", p.phone || "Unrecorded"],
      ]) +
      '<div class="actions"><button class="btn main" data-edit="' +
      id +
      '">Edit demographics</button><button class="btn quiet" data-status="' +
      id +
      '">' +
      (p.archived ? "Restore entry" : "Archive entry") +
      "</button></div>",
  );
}
function eventSheet(id) {
  const e = events.find((e) => e.id === id);
  show(
    e.what,
    "<p>" +
      safe(e.detail) +
      "</p>" +
      facts([
        ["Date", e.day],
        ["Time", e.time + " IST"],
        ["Actor", e.who],
        ["Action", e.kind],
        ["Record", e.record],
      ]),
  );
}
function finish(message) {
  const origin = document.activeElement?.closest("dialog") ? sheetOrigin : null;
  sheet.close();
  render();
  restoreOrigin(origin);
  notify(message);
}
let sheetOrigin = null;
function restoreOrigin(selector) {
  if (selector) document.querySelector(selector)?.focus({ preventScroll: true });
}
function identify(el) {
  if (el.id) return "#" + CSS.escape(el.id);
  for (const key of [
    "data-action",
    "data-shift",
    "data-patient",
    "data-event",
    "data-day",
    "data-value",
  ])
    if (el.hasAttribute(key)) return "[" + key + '="' + CSS.escape(el.getAttribute(key)) + '"]';
  return null;
}
document.addEventListener("click", (e) => {
  const el = e.target.closest("button");
  if (!el) return;
  if (!sheet.open) sheetOrigin = identify(el);
  if (el.id === "theme") {
    theme(!document.documentElement.classList.contains("dark"));
    return;
  }
  const d = el.dataset;
  if (d.hour !== undefined) {
    ui.hour = Number(d.hour);
    render();
    restoreOrigin('[data-hour="' + d.hour + '"]');
    return;
  }
  if (d.day !== undefined) {
    ui.day = Number(d.day);
    ui.hour = 9 + bookings[ui.day].indexOf(Math.max(...bookings[ui.day]));
    render();
    restoreOrigin('[data-day="' + d.day + '"]');
    return;
  }
  if (d.group) {
    if (d.group === "Register status") ui.patientFilter = d.value;
    else ui.auditFilter = d.value;
    render();
    restoreOrigin(identify(el));
    return;
  }
  if (d.shift !== undefined) return showShift(Number(d.shift));
  if (d.patient) return patientSheet(Number(d.patient));
  if (d.event) return eventSheet(Number(d.event));
  if (d.edit) return patientForm(patients.find((p) => p.id === Number(d.edit)));
  if (d.status) {
    const p = patients.find((p) => p.id === Number(d.status)),
      verb = p.archived ? "Restore" : "Archive";
    return show(
      verb + " " + p.name + "?",
      "<p>This moves the sample entry to the " +
        (p.archived ? "active" : "archived") +
        ' register.</p><div class="actions"><button class="btn main" data-confirm="' +
        p.id +
        '">' +
        verb +
        ' demo entry</button><button class="btn quiet" data-patient="' +
        p.id +
        '">Go back</button></div>',
    );
  }
  if (d.confirm) {
    const p = patients.find((x) => x.id === Number(d.confirm));
    p.archived = !p.archived;
    ui.patientFilter = p.archived ? "Archived" : "Active";
    audit(
      "Update",
      (p.archived ? "Archived " : "Restored ") + p.name,
      "Demographic register status changed.",
      patientCode(p.id),
    );
    return finish("Sample entry " + (p.archived ? "archived" : "restored") + ".");
  }
  if (d.off !== undefined) {
    const doc = doctors[Number(d.off)];
    doc.hours[ui.day] = null;
    audit(
      "Update",
      "Changed doctor cover",
      doc.name + " is off on " + days[ui.day][0] + ".",
      "Staff schedule",
    );
    return finish("Demo roster updated.");
  }
  if (d.action === "close") sheet.close();
  if (d.action === "booking-table") showBookings();
  if (d.action === "register-new") patientForm();
});
document.addEventListener("input", (e) => {
  const t = e.target;
  if (t.id === "patient-search") {
    ui.patientSearch = t.value;
    document.querySelector("#patient-list").innerHTML = patientRows();
  }
  if (t.id === "audit-search") {
    ui.auditSearch = t.value;
    document.querySelector("#audit-list").innerHTML = journalRows();
  }
  if (t.form?.id === "settings-form" && ["name", "address"].includes(t.name))
    document.querySelector("#proof-" + t.name).textContent = t.value || "—";
});
document.addEventListener("submit", (e) => {
  const f = e.target;
  e.preventDefault();
  const v = Object.fromEntries(new FormData(f));
  for (const field of f.querySelectorAll("input[required]")) {
    if (!field.value.trim()) {
      field.setCustomValidity("Enter a value.");
      field.reportValidity();
      field.setCustomValidity("");
      return;
    }
  }
  if (f.id === "shift-form") {
    if (v.start >= v.end) {
      f.querySelector(".error").textContent = "Choose an end time after the start time.";
      return;
    }
    const doc = doctors[Number(f.dataset.index)];
    doc.hours[ui.day] = [v.start, v.end].map((s) => {
      const [h, m] = s.split(":").map(Number);
      return h + m / 60;
    });
    audit(
      "Update",
      "Changed doctor cover",
      doc.name + " · " + days[ui.day][0] + " " + v.start + "–" + v.end + ".",
      "Staff schedule",
    );
    finish("Demo shift applied.");
  }
  if (f.id === "patient-form") {
    const existing = patients.find((p) => p.id === Number(f.dataset.id)),
      p = existing ?? { id: Math.max(...patients.map((p) => p.id)) + 1, archived: false };
    Object.assign(p, {
      name: v.name.trim(),
      dob: v.dob,
      gender: v.gender,
      city: v.city.trim(),
      phone: v.phone.trim(),
    });
    if (!existing) patients.push(p);
    ui.patientFilter = p.archived ? "Archived" : "Active";
    ui.patientSearch = "";
    audit(
      existing ? "Update" : "Create",
      (existing ? "Updated " : "Registered ") + p.name,
      "Patient demographics " + (existing ? "updated." : "created."),
      patientCode(p.id),
    );
    finish("Sample record " + patientCode(p.id) + " saved.");
    if (route() !== "register") location.hash = "register";
  }
  if (f.id === "settings-form") {
    Object.assign(clinic, { name: v.name.trim(), address: v.address.trim(), slot: Number(v.slot) });
    audit(
      "Update",
      "Updated clinic settings",
      clinic.name + " · " + clinic.address + " · " + clinic.slot + " minute appointment slots.",
      "Clinic settings",
    );
    render();
    document.querySelector("#settings-form button").focus();
    notify("Demo settings applied.");
  }
});
sheet.addEventListener("click", (e) => {
  if (e.target === sheet) {
    const b = sheet.getBoundingClientRect();
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
      sheet.close();
  }
});
window.addEventListener("hashchange", () => {
  if (sheet.open) sheet.close();
  render();
  main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
});
render();
theme(matchMedia("(prefers-color-scheme: dark)").matches);
