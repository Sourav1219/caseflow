# CaseFlow — Entity Relationship Diagram (Phase 2)

GitHub and VS Code (with a Mermaid extension) render this diagram directly. Every table except
`AUDIT_LOG` and `PATIENT_ID_SEQUENCE` also has `created_at` and `updated_at` (from the abstract
`TimeStampedModel`); they are left out below to keep the diagram readable.

Delete rules: clinical records → patient/doctor are **PROTECT** (history can't vanish), a patient's
own history rows are **CASCADE**, everything "created/recorded/uploaded by" is **SET_NULL**, and
`AUDIT_LOG` → user/patient is **SET_NULL** so audit history is never deleted.

```mermaid
erDiagram
    USER ||--o| DOCTOR_PROFILE : "has (doctors)"
    USER ||--o| PATIENT : "portal login"
    USER ||--o{ DOCTOR_SCHEDULE : "works"
    USER ||--o{ APPOINTMENT : "doctor of"
    USER ||--o{ VISIT : "doctor of"
    USER ||--o{ PRESCRIPTION_TEMPLATE : "owns"
    USER ||--o{ AUDIT_LOG : "performed"

    PATIENT ||--o{ ALLERGY : has
    PATIENT ||--o{ PAST_MEDICAL_CONDITION : has
    PATIENT ||--o{ SURGICAL_HISTORY : has
    PATIENT ||--o{ FAMILY_HISTORY : has
    PATIENT ||--o{ MEDICATION : takes
    PATIENT ||--o| SOCIAL_HISTORY : has
    PATIENT ||--o{ IMMUNIZATION : received
    PATIENT ||--o{ APPOINTMENT : books
    PATIENT ||--o{ VISIT : attends
    PATIENT ||--o{ PATIENT_DOCUMENT : owns
    PATIENT |o--o{ AUDIT_LOG : "about"

    APPOINTMENT |o--o| VISIT : "becomes"
    VISIT |o--o{ VISIT : "previous_visit"
    VISIT ||--o| VITALS : records
    VISIT ||--o{ CHIEF_COMPLAINT : records
    VISIT ||--o| PRESENT_ILLNESS : records
    VISIT ||--o| REVIEW_OF_SYSTEMS : records
    VISIT ||--o| EXAMINATION : records
    VISIT ||--o{ DIAGNOSIS : records
    VISIT ||--o{ COMPLAINT_PROGRESS : "follow-up notes"
    VISIT ||--o| PRESCRIPTION : issues
    VISIT |o--o{ PATIENT_DOCUMENT : "attached to"

    PRESCRIPTION ||--o{ PRESCRIPTION_ITEM : contains
    DRUG |o--o{ PRESCRIPTION_ITEM : "chosen from"

    USER {
        bigint id PK
        string username UK
        string role "ADMIN DOCTOR RECEPTIONIST PATIENT"
        string phone
        bool must_change_password
    }
    DOCTOR_PROFILE {
        bigint id PK
        bigint user_id FK "1-1"
        string qualification
        string specialization
        string registration_number UK
        image signature
    }
    CLINIC_SETTINGS {
        bigint id PK "always 1 (singleton)"
        string name
        json working_days "0=Mon .. 6=Sun"
        time open_time
        time close_time
        int slot_minutes "default 15"
    }
    PATIENT_ID_SEQUENCE {
        int year PK
        int last_number "locked with select_for_update"
    }
    PATIENT {
        bigint id PK
        string patient_id UK "PCT-YYYY-NNNN"
        bigint user_id FK "nullable, 1-1"
        string first_name
        string last_name
        date date_of_birth
        string gender
        string blood_group
        string phone UK
        bigint created_by_id FK
        datetime archived_at "nullable: archived by the admin"
        bigint archived_by_id FK "nullable"
    }
    ALLERGY {
        bigint patient_id FK
        string substance
        string severity "MILD MODERATE SEVERE"
    }
    PAST_MEDICAL_CONDITION {
        bigint patient_id FK
        string condition
        int diagnosed_year
        string status "ACTIVE RESOLVED"
    }
    SURGICAL_HISTORY {
        bigint patient_id FK
        string procedure
        int year
    }
    FAMILY_HISTORY {
        bigint patient_id FK
        string relation
        string condition
        bool is_deceased
    }
    MEDICATION {
        bigint patient_id FK
        string name
        string dose
        bool is_current
    }
    SOCIAL_HISTORY {
        bigint patient_id FK "1-1"
        string smoking_status
        int cigarettes_per_day
        string alcohol
        string diet
    }
    IMMUNIZATION {
        bigint patient_id FK
        string vaccine
        date date_given
    }
    APPOINTMENT {
        bigint id PK
        bigint patient_id FK
        bigint doctor_id FK
        date date
        time start_time
        time end_time
        int token_number "nullable; set on CONFIRMED or CHECKED_IN"
        string status
        string source "WALK_IN PHONE PORTAL"
    }
    DOCTOR_SCHEDULE {
        bigint doctor_id FK
        int weekday
        time start_time
        time end_time
    }
    VISIT {
        bigint id PK
        bigint patient_id FK
        bigint doctor_id FK
        bigint appointment_id FK "nullable, 1-1"
        bigint previous_visit_id FK "nullable"
        string visit_type "NEW FOLLOW_UP"
        string status "DRAFT COMPLETED"
        datetime started_at
        text doctor_private_notes
    }
    VITALS {
        bigint visit_id FK "1-1"
        int bp_systolic
        int bp_diastolic
        decimal weight_kg
        decimal height_cm
        decimal bmi "computed on save"
    }
    CHIEF_COMPLAINT {
        bigint visit_id FK
        string complaint
        int duration_value
        string duration_unit
        int order
    }
    PRESENT_ILLNESS {
        bigint visit_id FK "1-1"
        string onset
        int severity "0-10"
        text narrative
    }
    REVIEW_OF_SYSTEMS {
        bigint visit_id FK "1-1"
        json data "system -> positives, negatives, notes"
    }
    EXAMINATION {
        bigint visit_id FK "1-1"
        text general_examination
        json systemic_examination
        json body_map
    }
    DIAGNOSIS {
        bigint visit_id FK
        string description
        string icd10_code
        string kind "PROVISIONAL FINAL"
    }
    COMPLAINT_PROGRESS {
        bigint visit_id FK
        string complaint_text
        string status "IMPROVED SAME WORSE RESOLVED NEW"
    }
    DRUG {
        bigint id PK
        string name
        string generic_name
        string form
        string strength
    }
    PRESCRIPTION {
        bigint visit_id FK "1-1"
        text notes
        bigint created_by_id FK
    }
    PRESCRIPTION_ITEM {
        bigint prescription_id FK
        bigint drug_id FK "nullable"
        string drug_name
        string frequency "e.g. 1-0-1"
        string timing
        int duration_days
    }
    PRESCRIPTION_TEMPLATE {
        bigint doctor_id FK
        string name
        json items
    }
    PATIENT_DOCUMENT {
        bigint patient_id FK
        bigint visit_id FK "nullable"
        file file
        string category
        bool uploaded_by_patient
    }
    AUDIT_LOG {
        bigint user_id FK "SET_NULL"
        bigint patient_id FK "SET_NULL"
        string action
        string model_name
        string object_id
        json details
        datetime timestamp
    }
```

## Key constraints and indexes

| Table | Rule |
|---|---|
| PATIENT | `patient_id` unique, `phone` unique, index on (last_name, first_name) |
| APPOINTMENT | unique (doctor, date, token_number). NULL tokens never clash |
| APPOINTMENT | unique (doctor, date, start_time) **where** status ≠ CANCELLED **and** source ≠ WALK_IN |
| APPOINTMENT | index on (doctor, date); check end_time > start_time |
| DOCTOR_SCHEDULE | unique (doctor, weekday, start_time); check end_time > start_time |
| CLINIC_SETTINGS | check `id = 1` (singleton) |
| DRUG | unique (name, form, strength) |
| PRESCRIPTION_TEMPLATE | unique (doctor, name) |
| AUDIT_LOG | indexes on (patient, timestamp) and (user, timestamp) |

## Regenerating as an image (optional)

`django-extensions` isn't a dependency. If you want a PNG generated from the models:

```bash
pip install django-extensions pydot     # also needs Graphviz: brew install graphviz / choco install graphviz
# add "django_extensions" to INSTALLED_APPS temporarily, then:
python manage.py graph_models accounts clinic patients appointments cases prescriptions documents audit -g -o docs/erd.png
```
