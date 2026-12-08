// Fictional fixtures. All changes stay in memory for the current preview tab.
const days = [
  ["Monday", "30", "Nov"],
  ["Tuesday", "01", "Dec"],
  ["Wednesday", "02", "Dec"],
  ["Thursday", "03", "Dec"],
  ["Friday", "04", "Dec"],
  ["Saturday", "05", "Dec"],
];
const bookings = [
  [3, 5, 7, 4, 2, 4, 5, 2],
  [1, 3, 5, 7, 3, 2, 2, 1],
  [2, 5, 6, 3, 2, 3, 5, 3],
  [1, 2, 4, 6, 3, 5, 7, 4],
  [3, 4, 7, 5, 4, 2, 4, 2],
  [1, 3, 4, 3, 2, 1, 0, 0],
];
const doctors = [
  {
    name: "Dr. Leena Rao",
    initials: "LR",
    hours: [
      [9, 13],
      [9, 14],
      [9, 13],
      [10, 15],
      [9, 13],
      [9, 13],
    ],
  },
  {
    name: "Dr. Kabir Sen",
    initials: "KS",
    hours: [[10, 16], [10, 17], [10, 16], [10, 16], [10, 16], null],
  },
  {
    name: "Dr. Mira Shah",
    initials: "MS",
    hours: [
      [12, 17],
      [12, 17],
      [12, 17],
      [12, 17],
      [12, 17],
      [11, 15],
    ],
  },
];
const clinic = { name: "Neem Grove Clinic", address: "18 Garden Road, Pune", slot: 15 };
const patients = [
  { id: 41, name: "Aarav Patil", city: "Pune", dob: "1996-05-12", gender: "Male" },
  { id: 42, name: "Aditi Kale", city: "Pune", dob: "1988-09-08", gender: "Female" },
  { id: 43, name: "Diya Nair", city: "Pimpri", dob: "2001-08-10", gender: "Female" },
  { id: 44, name: "Ishaan Bose", city: "Pune", dob: "1992-11-09", gender: "Male" },
  { id: 45, name: "Meera Dev", city: "Pune", dob: "1982-02-17", gender: "Female" },
  { id: 46, name: "Nikhil Joshi", city: "Aundh", dob: "1978-03-14", gender: "Male" },
  { id: 47, name: "Riya Das", city: "Pune", dob: "1998-07-29", gender: "Female" },
  { id: 48, name: "Tara Roy", city: "Pune", dob: "1995-04-04", gender: "Female", archived: true },
];
const events = [
  {
    id: 105,
    time: "11:42",
    day: "Monday, 30 November",
    who: "Anika / Front desk",
    kind: "Create",
    what: "Registered Meera Dev",
    detail: "Patient demographics created.",
    record: "PCT-2026-0045",
  },
  {
    id: 104,
    time: "10:35",
    day: "Monday, 30 November",
    who: "Dev / Administrator",
    kind: "Update",
    what: "Updated doctor hours",
    detail: "Dr. Kabir Sen’s Monday shift was set to 10:00–16:00.",
    record: "Staff schedule",
  },
  {
    id: 103,
    time: "09:16",
    day: "Monday, 30 November",
    who: "Dev / Administrator",
    kind: "Update",
    what: "Updated clinic letterhead",
    detail: "Changed the clinic address used on printed stationery.",
    record: "Clinic settings",
  },
  {
    id: 102,
    time: "09:03",
    day: "Monday, 30 November",
    who: "Anika / Front desk",
    kind: "Sign-in",
    what: "Signed in at reception",
    detail: "A staff session started.",
    record: "Staff account",
  },
  {
    id: 101,
    time: "14:10",
    day: "Saturday, 28 November",
    who: "Dev / Administrator",
    kind: "Update",
    what: "Restored a patient profile",
    detail: "The demographic record returned to the active register.",
    record: "PCT-2026-0041",
  },
];
const clockLabel = (value) =>
  String(Math.floor(value)).padStart(2, "0") +
  ":" +
  String(Math.round((value % 1) * 60)).padStart(2, "0");
const patientCode = (id) => "PCT-2026-" + String(id).padStart(4, "0");
const dayName = (index) => days[index].join(" ").replace(" ", ", ");
