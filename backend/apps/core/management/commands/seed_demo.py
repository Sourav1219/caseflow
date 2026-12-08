"""python manage.py seed_demo [--reset] [--seed N]

Creates demo staff, clinic settings, a drug catalogue, 30 patients with histories, 60 past visits and
today's appointments. Demo users are recognised by username + an @caseflow.demo email, so --reset
never touches your own accounts.
"""
import datetime
import random
from decimal import Decimal
from typing import Any, TypedDict

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError, CommandParser
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from faker import Faker

from apps.accounts.models import DoctorProfile, User
from apps.appointments.models import Appointment, DoctorSchedule
from apps.cases.models import (
    ChiefComplaint,
    ComplaintProgress,
    Diagnosis,
    Examination,
    PresentIllness,
    ReviewOfSystems,
    Visit,
    Vitals,
    default_ros_data,
)
from apps.cases.services import active_complaints, ensure_draft_visit
from apps.clinic.models import ClinicSettings
from apps.documents.models import PatientDocument
from apps.patients.models import (
    Allergy,
    FamilyHistory,
    Immunization,
    Medication,
    PastMedicalCondition,
    Patient,
    PatientIdSequence,
    SocialHistory,
    SurgicalHistory,
)
from apps.patients.portal import issue_portal_login
from apps.prescriptions.models import Drug, Prescription, PrescriptionItem, PrescriptionTemplate

from ._demo_data import (
    ALLERGIES,
    CITIES,
    CONDITIONS,
    DRUGS,
    FAMILY_CONDITIONS,
    OCCUPATIONS,
    SCENARIOS,
    SURGERIES,
    VACCINES,
    Scenario,
)

DEMO_PASSWORD = "Demo@1234"
DEMO_DOMAIN = "caseflow.demo"
SLOT = datetime.timedelta(minutes=15)

T = datetime.time


class UserSpec(TypedDict):
    username: str
    first_name: str
    last_name: str
    role: str


DEMO_USERS: list[UserSpec] = [
    {"username": "admin_demo", "first_name": "Anita", "last_name": "Kulkarni", "role": User.Role.ADMIN},
    {"username": "dr_mehta", "first_name": "Rohan", "last_name": "Mehta", "role": User.Role.DOCTOR},
    {"username": "dr_iyer", "first_name": "Kavya", "last_name": "Iyer", "role": User.Role.DOCTOR},
    {"username": "reception", "first_name": "Pooja", "last_name": "Shinde", "role": User.Role.RECEPTIONIST},
]

# Portal logins for two of the seeded patients: (position by patient ID, must change password first).
# Positions are fixed, so running the command again resets the same two accounts.
DEMO_PATIENT_LOGINS: list[tuple[int, bool]] = [(1, False), (2, True)]

DOCTOR_PROFILES: dict[str, dict[str, str]] = {
    "dr_mehta": {"qualification": "MBBS, MD (General Medicine)", "specialization": "General Medicine",
                 "registration_number": "MMC-2011-048213"},
    "dr_iyer": {"qualification": "MBBS, DNB (Family Medicine)", "specialization": "Family Medicine",
                "registration_number": "MMC-2015-061877"},
}

# weekday -> list of (start, end) shifts
SCHEDULES: dict[str, dict[int, list[tuple[datetime.time, datetime.time]]]] = {
    "dr_mehta": {d: [(T(9, 0), T(13, 0)), (T(17, 0), T(20, 0))] for d in range(0, 6)},
    "dr_iyer": {**{d: [(T(10, 0), T(14, 0))] for d in range(0, 5)}, 5: [(T(10, 0), T(13, 0))]},
}

ROS_NEGATIVES: dict[str, list[str]] = {
    "general": ["weight loss", "night sweats"],
    "cardiovascular": ["chest pain", "palpitations"],
    "respiratory": ["breathlessness", "haemoptysis"],
    "gastrointestinal": ["vomiting", "blood in stool"],
    "genitourinary": ["dysuria", "haematuria"],
    "musculoskeletal": ["joint swelling"],
    "neurological": ["seizures", "weakness of limbs"],
    "skin": ["rash"],
    "endocrine": ["heat intolerance"],
    "psychiatric": ["low mood"],
    "ent": ["ear discharge"],
    "eyes": ["blurred vision"],
}


class VisitPlan(TypedDict):
    patient: Patient
    doctor: User
    day: datetime.date
    start: datetime.time
    scenario: Scenario
    follow_up_of: int | None  # index into the plan list


class Command(BaseCommand):
    help = "Load demo data (users, clinic, drugs, patients, visits, today's appointments)."

    def add_arguments(self, parser: CommandParser) -> None:
        parser.add_argument("--reset", action="store_true", help="Delete existing clinical data and demo users first.")
        parser.add_argument("--seed", type=int, default=42, help="Random seed (default 42) for repeatable data.")
        parser.add_argument(
            "--logins", action="store_true",
            help="Only create or reset the demo logins; patients, visits and settings are not touched.",
        )
        parser.add_argument(
            "--if-empty", action="store_true",
            help="Do nothing (and succeed) when patients already exist: for seeding at start-up, where "
                 "Render's free plan has no shell (Dockerfile, SEED_DEMO=1).",
        )
        parser.add_argument(
            "--demo-site", action="store_true",
            help="Outside development: confirm this deployment holds demo data only (its logins share a "
                 "public password).",
        )

    def handle(self, *args: Any, **options: Any) -> None:
        if not settings.DEBUG and not options["demo_site"]:
            # A real clinic must never get the demo accounts, one of them a superuser (audit D03).
            raise CommandError("This isn't a development server. seed_demo creates logins with a public "
                               "password; add --demo-site only if this deployment is a demo with no real patients.")
        if options["reset"] and not settings.DEBUG:
            raise CommandError("--reset is only allowed with DEBUG=True (it deletes all clinical data).")
        if options["logins"]:
            if options["reset"]:
                raise CommandError("Use either --logins or --reset, not both.")
            if not settings.DEBUG:
                raise CommandError("--logins is only allowed with DEBUG=True (the demo password is public).")
        elif options["if_empty"] and Patient.objects.exists():
            self.stdout.write("Demo data already there; nothing to do.")
            return
        elif not options["reset"] and Patient.objects.exists():
            raise CommandError("Patients already exist. Run `python manage.py seed_demo --reset` to wipe and reseed.")

        self.rng = random.Random(options["seed"])
        self.fake = Faker("en_IN")
        self.fake.seed_instance(options["seed"])
        self.used_phones: set[str] = set()
        self.used_slots: set[tuple[int, datetime.date, datetime.time]] = set()
        self.patient_logins: list[tuple[Patient, bool]] = []

        if options["logins"]:
            with transaction.atomic():
                self.refresh_logins()
            self.print_logins()
            return

        with transaction.atomic():
            if options["reset"]:
                self.reset()
            self.seed()
        self.print_logins()

    # ------------------------------------------------------------------ reset
    def reset(self) -> None:
        """Delete children before parents so PROTECT foreign keys never block the delete."""
        # Portal logins are named after patient IDs, which restart below: remove them too.
        portal_users = list(
            User.objects.filter(role=User.Role.PATIENT)
            .filter(Q(patient_profile__isnull=False) | Q(username__regex=r"^PCT-\d{4}-\d+$"))
            .values_list("pk", flat=True)
        )
        counts = {
            "documents": PatientDocument.objects.all().delete()[0],
            # Cascades vitals, complaints, ROS, exam, diagnoses, progress, prescriptions and items.
            "visit rows": Visit.objects.all().delete()[0],
            "appointments": Appointment.objects.all().delete()[0],
            # Cascades allergies, history, medications, social history, immunizations; audit rows keep NULL.
            "patient rows": Patient.objects.all().delete()[0],
        }
        PatientIdSequence.objects.all().delete()
        counts["portal logins"] = len(portal_users)
        User.objects.filter(pk__in=portal_users).delete()
        demo = User.objects.filter(
            username__in=[u["username"] for u in DEMO_USERS], email__endswith=f"@{DEMO_DOMAIN}"
        )
        counts["demo users"] = demo.count()
        demo.delete()  # cascades doctor profiles, schedules and templates
        summary = ", ".join(f"{v} {k}" for k, v in counts.items())
        self.stdout.write(self.style.WARNING(f"Reset: deleted {summary}."))

    # ------------------------------------------------------------------ seed
    def seed(self) -> None:
        users = self.create_users()
        self.doctors = [users["dr_mehta"], users["dr_iyer"]]
        self.receptionist = users["reception"]
        self.create_clinic()
        self.drugs = self.create_drugs()
        self.create_templates()
        patients = [self.create_patient() for _ in range(30)]
        visits = self.create_past_visits(patients, total=60)
        today = self.create_today(patients)
        self.create_patient_logins()
        self.stdout.write(self.style.SUCCESS(
            f"Created {len(self.drugs)} drugs, {len(patients)} patients, {visits} past visits, "
            f"{today} appointments today."
        ))

    def refresh_logins(self) -> None:
        """Make every demo login work again with the demo password, leaving all other data alone."""
        names = [spec["username"] for spec in DEMO_USERS]
        existing = list(User.objects.filter(username__in=names))
        for user in existing:
            if not user.email.endswith(f"@{DEMO_DOMAIN}"):
                raise CommandError(f"User '{user.username}' exists and is not a demo user. Rename it first.")
        if len(existing) < len(names):
            self.create_users()
        else:
            for user in existing:  # keep phone numbers and schedules as they are
                user.set_password(DEMO_PASSWORD)
                user.is_active = True
                user.must_change_password = False
                user.save(update_fields=["password", "is_active", "must_change_password"])
        self.create_patient_logins()

    def create_patient_logins(self) -> None:
        """Portal logins (username = patient ID) with the demo password."""
        patients = list(Patient.objects.select_related("user").order_by("patient_id")[:3])
        for position, must_change in DEMO_PATIENT_LOGINS:
            if position >= len(patients):
                self.stdout.write(self.style.WARNING("Not enough patients for the demo portal logins."))
                return
            patient = patients[position]
            issue_portal_login(patient)
            user = patient.user
            user.set_password(DEMO_PASSWORD)
            user.must_change_password = must_change
            user.is_active = True
            user.save(update_fields=["password", "must_change_password", "is_active"])
            self.patient_logins.append((patient, must_change))

    def create_users(self) -> dict[str, User]:
        users: dict[str, User] = {}
        for spec in DEMO_USERS:
            user = User.objects.filter(username=spec["username"]).first()
            if user and not user.email.endswith(f"@{DEMO_DOMAIN}"):
                raise CommandError(f"User '{spec['username']}' exists and is not a demo user. Rename it first.")
            user = user or User(username=spec["username"])
            user.first_name = spec["first_name"]
            user.last_name = spec["last_name"]
            user.email = f"{spec['username']}@{DEMO_DOMAIN}"
            user.role = spec["role"]
            user.phone = self.phone()
            is_admin = spec["role"] == User.Role.ADMIN
            user.is_staff = is_admin
            user.is_superuser = is_admin
            user.set_password(DEMO_PASSWORD)
            user.save()
            users[spec["username"]] = user

        for username, profile in DOCTOR_PROFILES.items():
            DoctorProfile.objects.update_or_create(user=users[username], defaults=profile)
        for username, days in SCHEDULES.items():
            DoctorSchedule.objects.filter(doctor=users[username]).delete()
            for weekday, shifts in days.items():
                for start, end in shifts:
                    DoctorSchedule.objects.create(doctor=users[username], weekday=weekday, start_time=start, end_time=end)
        return users

    def create_clinic(self) -> None:
        clinic = ClinicSettings.load()
        clinic.name = "CaseFlow Family Clinic"
        clinic.tagline = "Unhurried, thorough general medicine"
        clinic.address = "2nd Floor, Shanti Arcade, FC Road, Shivajinagar, Pune 411005"
        clinic.phone = "020 4000 1234"
        clinic.email = f"hello@{DEMO_DOMAIN}"
        clinic.working_days = [0, 1, 2, 3, 4, 5]
        clinic.open_time = T(9, 0)
        clinic.close_time = T(20, 0)
        clinic.slot_minutes = 15
        clinic.save()

    def create_drugs(self) -> dict[tuple[str, str], Drug]:
        drugs: dict[tuple[str, str], Drug] = {}
        for name, form, strength in DRUGS:
            drug, _ = Drug.objects.get_or_create(
                name=name, form=form, strength=strength, defaults={"generic_name": name}
            )
            drugs[(name, strength)] = drug
        for scenario in SCENARIOS:  # catch typos in scenario drugs early
            for line in scenario["rx"]:
                if (line["drug"], line["strength"]) not in drugs:
                    raise CommandError(f"Scenario drug not in catalogue: {line['drug']} {line['strength']}")
        return drugs

    def create_templates(self) -> None:
        for doctor, scenarios in zip(self.doctors, (SCENARIOS[:3], SCENARIOS[5:8]), strict=True):
            for scenario in scenarios:
                PrescriptionTemplate.objects.update_or_create(
                    doctor=doctor,
                    name=scenario["diagnosis"][0],
                    defaults={"items": [
                        {"drug_name": f"{line['drug']} {line['strength']}", "dose": line["dose"],
                         "frequency": line["frequency"], "timing": line["timing"], "duration_days": line["days"]}
                        for line in scenario["rx"]
                    ]},
                )

    # ------------------------------------------------------------------ patients
    def phone(self) -> str:
        while True:
            number = self.rng.choice("6789") + "".join(self.rng.choice("0123456789") for _ in range(9))
            if number not in self.used_phones:
                self.used_phones.add(number)
                return number

    def create_patient(self) -> Patient:
        rng, fake = self.rng, self.fake
        gender = rng.choices(["MALE", "FEMALE", "OTHER"], weights=[48, 48, 4])[0]
        first = fake.first_name_male() if gender == "MALE" else fake.first_name_female()
        last = fake.last_name()
        dob = fake.date_of_birth(minimum_age=6, maximum_age=82)
        age = (timezone.localdate() - dob).days // 365
        adult = age >= 18
        patient = Patient.objects.create(
            first_name=first,
            last_name=last,
            date_of_birth=dob,
            gender=gender,
            blood_group=rng.choice([c for c, _ in Patient.BloodGroup.choices]),
            phone=self.phone(),
            email=f"{first}.{last}{rng.randint(1, 99)}@example.com".lower() if rng.random() < 0.7 else "",
            address=fake.street_address(),
            city=rng.choice(CITIES),
            marital_status=(rng.choice(["SINGLE", "MARRIED", "MARRIED", "WIDOWED"]) if adult else "SINGLE"),
            occupation=rng.choice(OCCUPATIONS) if adult else "Student",
            emergency_contact_name=fake.name(),
            emergency_contact_phone=self.phone(),
            created_by=self.receptionist,
        )
        self.add_history(patient, age)
        return patient

    def add_history(self, patient: Patient, age: int) -> None:
        rng = self.rng
        this_year = timezone.localdate().year
        for substance, reaction, severity in rng.sample(ALLERGIES, rng.choice([0, 0, 0, 1, 1, 2])):
            Allergy.objects.create(patient=patient, substance=substance, reaction=reaction, severity=severity)

        n_conditions = rng.choice([0, 1, 1, 2]) if age >= 35 else rng.choice([0, 0, 1])
        for condition, drug, dose, frequency in rng.sample(CONDITIONS, n_conditions):
            resolved = "treated" in condition or condition == "Typhoid fever"
            year = rng.randint(max(this_year - age + 5, this_year - 20), this_year - 1)
            PastMedicalCondition.objects.create(
                patient=patient, condition=condition, diagnosed_year=year,
                status="RESOLVED" if resolved else "ACTIVE",
                notes="Completed treatment" if resolved else "On regular follow-up",
            )
            if drug:
                Medication.objects.create(
                    patient=patient, name=drug, dose=dose, frequency=frequency,
                    started_on=datetime.date(year, rng.randint(1, 12), 1), is_current=True,
                )

        if age >= 20 and rng.random() < 0.3:
            procedure, hospital = rng.choice(SURGERIES)
            SurgicalHistory.objects.create(
                patient=patient, procedure=procedure, hospital=hospital,
                year=rng.randint(this_year - min(age - 15, 25), this_year - 1), notes="Uneventful recovery",
            )

        relations = ["FATHER", "MOTHER", "BROTHER", "SISTER", "GRANDFATHER", "GRANDMOTHER"]
        for relation in rng.sample(relations, rng.randint(1, 3)):
            FamilyHistory.objects.create(
                patient=patient, relation=relation, condition=rng.choice(FAMILY_CONDITIONS),
                age_at_onset=rng.randint(35, 70), is_deceased=rng.random() < 0.2,
            )

        smoking = rng.choices(["NEVER", "FORMER", "CURRENT"], weights=[70, 15, 15])[0] if age >= 18 else "NEVER"
        SocialHistory.objects.create(
            patient=patient,
            smoking_status=smoking,
            cigarettes_per_day=rng.randint(2, 15) if smoking != "NEVER" else None,
            alcohol=rng.choices(["NEVER", "OCCASIONAL", "REGULAR", "FORMER"], weights=[55, 30, 10, 5])[0]
            if age >= 18 else "NEVER",
            diet=rng.choice(["VEG", "VEG", "NON_VEG", "NON_VEG", "EGG", "VEGAN"]),
            sleep_hours=Decimal(rng.choice(["5.5", "6.0", "6.5", "7.0", "7.5", "8.0"])),
            exercise=rng.choice(["SEDENTARY", "LIGHT", "MODERATE", "ACTIVE"]),
            occupation_hazards="Long hours of sitting" if patient.occupation in ("Software engineer", "Accountant",
                                                                                   "Bank clerk") else "",
            living_situation=rng.choice(["Lives with family", "Lives with spouse", "Lives alone", "Joint family"]),
        )

        for vaccine in rng.sample(VACCINES, rng.randint(1, 3)):
            Immunization.objects.create(
                patient=patient, vaccine=vaccine,
                date_given=timezone.localdate() - datetime.timedelta(days=rng.randint(60, 1800)),
            )

    # ------------------------------------------------------------------ scheduling helpers
    def slots(self, doctor: User, day: datetime.date) -> list[datetime.time]:
        """All 15-minute slot start times for a doctor on a day, from the demo schedule."""
        out: list[datetime.time] = []
        for start, end in SCHEDULES[doctor.username].get(day.weekday(), []):
            cur, stop = datetime.datetime.combine(day, start), datetime.datetime.combine(day, end)
            while cur + SLOT <= stop:
                out.append(cur.time())
                cur += SLOT
        return out

    def free_slot(self, doctor: User, day: datetime.date) -> tuple[datetime.date, datetime.time]:
        """Move back to the nearest working day for the doctor and take a random free slot."""
        while True:
            free = [s for s in self.slots(doctor, day) if (doctor.pk, day, s) not in self.used_slots]
            if free:
                slot = self.rng.choice(free)
                self.used_slots.add((doctor.pk, day, slot))
                return day, slot
            day -= datetime.timedelta(days=1)

    @staticmethod
    def end_of(start: datetime.time) -> datetime.time:
        return (datetime.datetime.combine(datetime.date.today(), start) + SLOT).time()

    @staticmethod
    def aware(day: datetime.date, time: datetime.time, minutes: int = 0) -> datetime.datetime:
        return timezone.make_aware(datetime.datetime.combine(day, time)) + datetime.timedelta(minutes=minutes)

    def book(self, patient: Patient, doctor: User, day: datetime.date, start: datetime.time,
             status: str, source: str, reason: str) -> Appointment:
        """Create an appointment, passing through CONFIRMED/CHECKED_IN first when the final status needs a token."""
        first = status
        if status in ("IN_CONSULTATION", "COMPLETED"):
            first = "CHECKED_IN"
        elif status == "NO_SHOW":
            first = "CONFIRMED"
        appt = Appointment.objects.create(
            patient=patient, doctor=doctor, date=day, start_time=start, end_time=self.end_of(start),
            status=first, source=source, reason=reason,
            created_by=None if source == "PORTAL" else self.receptionist,
        )
        if status != first:
            appt.status = status
            appt.save(update_fields=["status", "updated_at"])
        return appt

    # ------------------------------------------------------------------ visits
    def create_past_visits(self, patients: list[Patient], total: int) -> int:
        rng = self.rng
        today = timezone.localdate()
        per_patient = [1] * len(patients)
        for _ in range(total - len(patients)):
            per_patient[rng.randrange(len(patients))] += 1

        plans: list[VisitPlan] = []
        for patient, count in zip(patients, per_patient, strict=True):
            doctor = rng.choice(self.doctors)
            # Days ago, at least 3 apart: free_slot may step back one day (Sunday), which keeps the order.
            offsets = sorted(rng.sample(range(2, 181, 3), count), reverse=True)
            prev_index: int | None = None
            prev_day: datetime.date | None = None
            scenario = rng.choice(SCENARIOS)
            for offset in offsets:
                day, start = self.free_slot(doctor, today - datetime.timedelta(days=offset))
                follow_up = prev_index is not None and prev_day is not None and (day - prev_day).days <= 60 \
                    and rng.random() < 0.75
                if not follow_up:
                    scenario = rng.choice(SCENARIOS)
                plans.append({"patient": patient, "doctor": doctor, "day": day, "start": start,
                              "scenario": scenario, "follow_up_of": prev_index if follow_up else None})
                prev_index, prev_day = len(plans) - 1, day

        # Create in time order so tokens and "previous visit" links read naturally.
        order = sorted(range(len(plans)), key=lambda i: (plans[i]["day"], plans[i]["start"]))
        created: dict[int, Visit] = {}
        for i in order:
            plan = plans[i]
            source = rng.choices(["WALK_IN", "PHONE", "PORTAL"], weights=[40, 50, 10])[0]
            appt = self.book(plan["patient"], plan["doctor"], plan["day"], plan["start"], "COMPLETED", source,
                             plan["scenario"]["complaints"][0][0])
            previous = created[plan["follow_up_of"]] if plan["follow_up_of"] is not None else None
            created[i] = self.create_visit(plan["patient"], plan["doctor"], appt, plan["scenario"], previous,
                                           completed=True)

        for patient in patients:  # registration date = first visit
            first = Visit.objects.filter(patient=patient).order_by("started_at").first()
            if first:
                Patient.objects.filter(pk=patient.pk).update(created_at=first.started_at)
        return len(created)

    def create_visit(self, patient: Patient, doctor: User, appt: Appointment, scenario: Scenario,
                     previous: Visit | None, completed: bool) -> Visit:
        rng = self.rng
        started = self.aware(appt.date, appt.start_time, rng.randint(0, 5))
        is_follow_up = previous is not None
        chronic = scenario["diagnosis"][1] in ("I10", "E11.9", "M17.9", "D50.9")
        visit = Visit.objects.create(
            patient=patient,
            doctor=doctor,
            appointment=appt,
            visit_type="FOLLOW_UP" if is_follow_up else "NEW",
            previous_visit=previous,
            status="COMPLETED" if completed else "DRAFT",
            started_at=started,
            completed_at=started + datetime.timedelta(minutes=rng.randint(10, 20)) if completed else None,
            investigations_advised="" if is_follow_up else scenario["investigations"],
            advice=scenario["advice"] if completed else "",
            follow_up_date=(appt.date + datetime.timedelta(days=30 if chronic else 7))
            if completed and (chronic or rng.random() < 0.3) else None,
            doctor_private_notes=rng.choice(["", "", "", "Patient anxious, reassured.",
                                             "Check adherence at next visit.", "Consider referral if no response."]),
        )
        self.add_vitals(visit, patient, scenario)

        complaints = scenario["complaints"]
        if is_follow_up:
            for text in active_complaints(previous):
                status = rng.choices(["IMPROVED", "RESOLVED", "SAME", "WORSE"], weights=[45, 30, 18, 7])[0]
                ComplaintProgress.objects.create(visit=visit, complaint_text=text, status=status,
                                                 note="" if status in ("IMPROVED", "RESOLVED") else "Review needed")
            complaints = []  # a follow-up records progress; chief complaints are only new ones
        for order, (text, value, unit) in enumerate(complaints):
            ChiefComplaint.objects.create(visit=visit, complaint=text, duration_value=value or None,
                                          duration_unit=unit, order=order)
        if not completed:
            return visit  # a visit in progress has only vitals and complaints so far

        self.add_case_notes(visit, patient, scenario)
        description, code = scenario["diagnosis"]
        kind = "FINAL" if is_follow_up or not scenario["investigations"] else "PROVISIONAL"
        Diagnosis.objects.create(visit=visit, description=description, icd10_code=code, kind=kind)

        prescription = Prescription.objects.create(visit=visit, created_by=doctor)
        for order, line in enumerate(scenario["rx"]):
            PrescriptionItem.objects.create(
                prescription=prescription, drug=self.drugs[(line["drug"], line["strength"])], dose=line["dose"],
                frequency=line["frequency"], timing=line["timing"], duration_days=line["days"], order=order,
            )
        return visit

    def add_vitals(self, visit: Visit, patient: Patient, scenario: Scenario) -> None:
        rng = self.rng
        child = patient.age < 15
        height = rng.uniform(115, 160) if child else (rng.uniform(160, 182) if patient.gender == "MALE"
                                                       else rng.uniform(148, 168))
        bmi_target = rng.uniform(15, 20) if child else rng.uniform(19, 31)
        weight = bmi_target * (height / 100) ** 2
        code = scenario["diagnosis"][1]
        febrile = code in ("B34.9", "J06.9")
        hypertensive = code == "I10"
        Vitals.objects.create(
            visit=visit,
            bp_systolic=rng.randint(145, 165) if hypertensive else rng.randint(108, 132),
            bp_diastolic=rng.randint(92, 102) if hypertensive else rng.randint(68, 86),
            pulse=rng.randint(92, 110) if febrile else rng.randint(66, 90),
            temperature_c=Decimal(f"{rng.uniform(38.0, 39.2) if febrile else rng.uniform(36.5, 37.2):.1f}"),
            respiratory_rate=rng.randint(14, 20),
            spo2=rng.randint(96, 99),
            weight_kg=Decimal(f"{weight:.1f}"),
            height_cm=Decimal(f"{height:.1f}"),
            recorded_by=self.receptionist,
        )

    def add_case_notes(self, visit: Visit, patient: Patient, scenario: Scenario) -> None:
        rng = self.rng
        hpi = scenario["hpi"]
        complaints = [c[0].lower() for c in scenario["complaints"]]
        first_text, value, unit = scenario["complaints"][0]
        duration = f"{value} {unit.lower()}"
        gender = {"MALE": "man", "FEMALE": "woman"}.get(patient.gender, "person")
        PresentIllness.objects.create(
            visit=visit,
            onset=hpi.get("onset", ""),
            location=hpi.get("location", ""),
            duration_text=duration,
            character=hpi.get("character", ""),
            aggravating_factors=hpi.get("aggravating", ""),
            relieving_factors=hpi.get("relieving", ""),
            radiation=hpi.get("radiation", ""),
            timing=hpi.get("timing", ""),
            severity=scenario["severity"],
            associated_symptoms=", ".join(complaints[1:]),
            treatments_tried=rng.choice(["None", "Paracetamol at home", "Home remedies", "Over-the-counter antacid"]),
            narrative=(f"{patient.age}-year-old {gender} presents with {', '.join(complaints)} for {duration}. "
                       f"{hpi.get('character', '')}."),
        )
        data = default_ros_data()
        for system, entry in data.items():
            positives = scenario["ros"].get(system, [])
            if positives:
                entry["positives"] = positives
            else:
                entry["negatives"] = ROS_NEGATIVES[system]
        ReviewOfSystems.objects.create(visit=visit, data=data)
        Examination.objects.create(
            visit=visit,
            general_examination=scenario["exam_general"],
            systemic_examination=scenario["exam_systemic"],
            body_map=scenario["body_map"],
        )

    # ------------------------------------------------------------------ today
    def create_today(self, patients: list[Patient]) -> int:
        today = timezone.localdate()
        pool = self.rng.sample(patients, 11)
        plans: list[tuple[User, int, str, str]] = [
            # (doctor, slot index, status, source)
            (self.doctors[0], 0, "COMPLETED", "PHONE"),
            (self.doctors[0], 1, "IN_CONSULTATION", "PHONE"),
            (self.doctors[0], 2, "CHECKED_IN", "PHONE"),
            (self.doctors[0], 2, "CHECKED_IN", "WALK_IN"),  # walk-in sharing a booked slot is allowed
            (self.doctors[0], 3, "CONFIRMED", "PORTAL"),
            (self.doctors[0], 4, "REQUESTED", "PORTAL"),  # no token until confirmed
            (self.doctors[0], 5, "CANCELLED", "PHONE"),
            (self.doctors[1], 0, "NO_SHOW", "PHONE"),
            (self.doctors[1], 1, "CHECKED_IN", "WALK_IN"),
            (self.doctors[1], 2, "CONFIRMED", "PHONE"),
            (self.doctors[1], 3, "REQUESTED", "PORTAL"),
        ]
        for patient, (doctor, index, status, source) in zip(pool, plans, strict=True):
            slots = self.slots(doctor, today) or [T(10, 0), T(10, 15), T(10, 30), T(10, 45), T(11, 0), T(11, 15)]
            scenario = self.rng.choice(SCENARIOS)
            appt = self.book(patient, doctor, today, slots[index], status, source, scenario["complaints"][0][0])
            if status in ("CHECKED_IN", "IN_CONSULTATION", "COMPLETED"):  # arrived a little early
                appt.checked_in_at = self.aware(today, slots[index], -self.rng.randint(2, 10))
                appt.save(update_fields=["checked_in_at", "updated_at"])
            if status in ("COMPLETED", "IN_CONSULTATION"):
                # Today's visits are treated as new problems (no previous_visit link).
                self.create_visit(patient, doctor, appt, scenario, None, completed=status == "COMPLETED")
            elif status == "CHECKED_IN":
                # Same as the API: check-in creates a waiting DRAFT visit (started_at empty) for vitals.
                ensure_draft_visit(appt)
        return len(plans)

    # ------------------------------------------------------------------ output
    def print_logins(self) -> None:
        self.stdout.write("")
        self.stdout.write(self.style.SUCCESS(f"Demo logins (password for all: {DEMO_PASSWORD})"))
        for spec in DEMO_USERS:
            note = "  <- can log into /admin/" if spec["role"] == User.Role.ADMIN else ""
            self.stdout.write(f"  {spec['role']:<13} {spec['username']}{note}")
        for patient, must_change in self.patient_logins:
            note = "  <- asked to change the password first" if must_change else ""
            self.stdout.write(f"  {'PATIENT':<13} {patient.patient_id}  ({patient.full_name}){note}")
