"""What a patient sees of their own record. Built from scratch rather than reusing the staff
serializers, so nothing staff-only (private notes, examination details, other patients) can leak in
by a later change to those."""
import datetime
import os
from typing import Any

from django.urls import reverse
from django.utils import timezone
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.accounts.models import User
from apps.appointments import services as booking
from apps.appointments.models import Appointment, DoctorSchedule
from apps.cases.models import Visit
from apps.cases.serializers import KeyVitalsSerializer
from apps.cases.services import active_complaints
from apps.clinic.models import ClinicSettings
from apps.documents.models import PatientDocument
from apps.documents.serializers import validate_upload
from apps.patients.models import Patient
from apps.patients.portal import sync_login
from apps.patients.serializers import PatientContactRules, photo_url_for
from apps.prescriptions.models import Prescription, PrescriptionItem

BOOKING_WINDOW_DAYS = 60


def doctor_name(user: User) -> str:
    return f"Dr. {user.get_full_name() or user.username}"


class PortalAllergySerializer(serializers.Serializer[Any]):
    substance = serializers.CharField()
    severity = serializers.CharField()


class PortalProfileSerializer(PatientContactRules, serializers.ModelSerializer[Patient]):
    """Only phone, email, address, city and the emergency contact can be changed here; the clinic
    keeps everything else (name, date of birth...)."""

    full_name = serializers.CharField(read_only=True)
    age = serializers.IntegerField(read_only=True)
    photo_url = serializers.SerializerMethodField()
    allergies = PortalAllergySerializer(many=True, read_only=True)
    phone = serializers.CharField(max_length=30)  # stored as 10 digits (PatientContactRules)
    emergency_contact_phone = serializers.CharField(max_length=30, required=False, allow_blank=True)

    EDITABLE = ["phone", "email", "address", "city", "emergency_contact_name", "emergency_contact_phone"]

    class Meta:
        model = Patient
        fields = ["patient_id", "first_name", "last_name", "full_name", "date_of_birth", "age", "gender",
                  "blood_group", "phone", "email", "address", "city", "emergency_contact_name",
                  "emergency_contact_phone", "photo_url", "allergies"]
        read_only_fields = ["patient_id", "first_name", "last_name", "date_of_birth", "gender", "blood_group"]

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_photo_url(self, patient: Patient) -> str | None:
        return photo_url_for(patient)

    def update(self, instance: Patient, validated_data: dict[str, Any]) -> Patient:
        """The portal login follows the new email (and the rules of `login_email`)."""
        patient = super().update(instance, validated_data)
        sync_login(patient)
        return patient


class PortalDiagnosisSerializer(serializers.Serializer[Any]):
    description = serializers.CharField()
    kind = serializers.CharField()


class PortalProgressSerializer(serializers.Serializer[Any]):
    complaint_text = serializers.CharField()
    status = serializers.CharField()


class PortalMedicineSerializer(serializers.ModelSerializer[PrescriptionItem]):
    class Meta:
        model = PrescriptionItem
        fields = ["drug_name", "dose", "frequency", "timing", "duration_days", "instructions"]


class PortalVisitSerializer(serializers.ModelSerializer[Visit]):
    """A completed visit in plain terms. No private notes, no review of systems, no body map or
    systemic findings: the examination appears only as its general summary line."""

    date = serializers.SerializerMethodField()
    doctor_name = serializers.SerializerMethodField()
    complaints = serializers.SerializerMethodField()
    progress = PortalProgressSerializer(source="complaint_progress", many=True, read_only=True)
    diagnoses = PortalDiagnosisSerializer(many=True, read_only=True)
    vitals = serializers.SerializerMethodField()
    examination_summary = serializers.SerializerMethodField()
    prescription_id = serializers.SerializerMethodField()
    medicines = serializers.SerializerMethodField()

    class Meta:
        model = Visit
        fields = ["id", "date", "visit_type", "doctor_name", "complaints", "progress", "diagnoses", "vitals",
                  "examination_summary", "investigations_advised", "advice", "follow_up_date",
                  "prescription_id", "medicines"]

    def get_date(self, visit: Visit) -> datetime.date:
        return timezone.localtime(visit.completed_at or visit.started_at or visit.created_at).date()

    def get_doctor_name(self, visit: Visit) -> str:
        return doctor_name(visit.doctor)

    def get_complaints(self, visit: Visit) -> list[str]:
        return active_complaints(visit)

    @extend_schema_field(KeyVitalsSerializer(allow_null=True))
    def get_vitals(self, visit: Visit) -> dict[str, Any] | None:
        vitals = getattr(visit, "vitals", None)
        return KeyVitalsSerializer(vitals).data if vitals else None

    def get_examination_summary(self, visit: Visit) -> str:
        exam = getattr(visit, "examination", None)
        return exam.general_examination if exam else ""

    @extend_schema_field(serializers.IntegerField(allow_null=True))
    def get_prescription_id(self, visit: Visit) -> int | None:
        prescription = getattr(visit, "prescription", None)
        return prescription.pk if prescription and prescription.items.exists() else None

    @extend_schema_field(PortalMedicineSerializer(many=True))
    def get_medicines(self, visit: Visit) -> list[dict[str, Any]]:
        prescription = getattr(visit, "prescription", None)
        return PortalMedicineSerializer(prescription.items.all(), many=True).data if prescription else []


class PortalPrescriptionSerializer(serializers.ModelSerializer[Prescription]):
    """pdf_url is the Phase 10 endpoint, which lets a patient download only their own."""

    date = serializers.SerializerMethodField()
    doctor_name = serializers.SerializerMethodField()
    diagnoses = serializers.SerializerMethodField()
    items = PortalMedicineSerializer(many=True, read_only=True)
    pdf_url = serializers.SerializerMethodField()

    class Meta:
        model = Prescription
        fields = ["id", "visit", "date", "doctor_name", "diagnoses", "items", "pdf_url"]

    def get_date(self, prescription: Prescription) -> datetime.date:
        visit = prescription.visit
        return timezone.localtime(visit.completed_at or visit.started_at or visit.created_at).date()

    def get_doctor_name(self, prescription: Prescription) -> str:
        return doctor_name(prescription.visit.doctor)

    def get_diagnoses(self, prescription: Prescription) -> list[str]:
        return [item.description for item in prescription.visit.diagnoses.all()]

    def get_pdf_url(self, prescription: Prescription) -> str:
        return reverse("prescription-pdf", args=[prescription.pk])


IMAGE_EXTENSIONS = (".jpg", ".jpeg", ".png", ".webp")


class PortalDocumentSerializer(serializers.ModelSerializer[PatientDocument]):
    """The patient's documents: their own uploads and the clinic's. Upload with multipart; files are
    read only through download_url / thumbnail_url (checked against the signed-in patient)."""

    file = serializers.FileField(write_only=True, validators=[validate_upload])
    file_name = serializers.SerializerMethodField()
    file_size = serializers.SerializerMethodField()
    download_url = serializers.SerializerMethodField()
    thumbnail_url = serializers.SerializerMethodField()
    uploaded_by_name = serializers.SerializerMethodField()
    can_delete = serializers.SerializerMethodField()

    class Meta:
        model = PatientDocument
        fields = ["id", "title", "category", "file", "file_name", "file_size", "download_url", "thumbnail_url",
                  "uploaded_by_patient", "uploaded_by_name", "can_delete", "created_at"]
        read_only_fields = ["uploaded_by_patient", "created_at"]

    def get_file_name(self, doc: PatientDocument) -> str:
        return os.path.basename(doc.file.name) if doc.file else ""

    def get_file_size(self, doc: PatientDocument) -> int | None:
        try:
            return doc.file.size if doc.file else None
        except OSError:
            return None

    def get_download_url(self, doc: PatientDocument) -> str:
        return reverse("portal-document-download", args=[doc.pk])

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_thumbnail_url(self, doc: PatientDocument) -> str | None:
        name = doc.file.name.lower() if doc.file else ""
        return reverse("portal-document-thumbnail", args=[doc.pk]) if name.endswith(IMAGE_EXTENSIONS) else None

    def get_uploaded_by_name(self, doc: PatientDocument) -> str:
        if doc.uploaded_by_patient:
            return "You"
        return "The clinic"

    def get_can_delete(self, doc: PatientDocument) -> bool:
        return doc.uploaded_by_patient


class PortalAppointmentSerializer(serializers.ModelSerializer[Appointment]):
    """A booking request: doctor, date, a free slot from /portal/slots/ and a reason. It starts as
    REQUESTED; the clinic confirms it."""

    doctor_name = serializers.SerializerMethodField()
    can_cancel = serializers.SerializerMethodField()

    class Meta:
        model = Appointment
        fields = ["id", "doctor", "doctor_name", "date", "start_time", "end_time", "status", "token_number",
                  "reason", "source", "can_cancel", "created_at"]
        read_only_fields = ["end_time", "status", "token_number", "source", "created_at"]
        extra_kwargs = {"doctor": {"queryset": User.objects.filter(role="DOCTOR", is_active=True)},
                        "reason": {"max_length": 500}}
        validators: list[Any] = []

    def get_doctor_name(self, appt: Appointment) -> str:
        return doctor_name(appt.doctor)

    def get_can_cancel(self, appt: Appointment) -> bool:
        return appt.status in (Appointment.Status.REQUESTED, Appointment.Status.CONFIRMED)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        today = timezone.localdate()
        date, doctor, start = attrs["date"], attrs["doctor"], attrs["start_time"]
        if date < today or date > today + datetime.timedelta(days=BOOKING_WINDOW_DAYS):
            raise serializers.ValidationError({"date": f"Choose a day in the next {BOOKING_WINDOW_DAYS} days."})
        if not booking.is_free(doctor, date, start):
            raise serializers.ValidationError({"start_time": "That time isn't free any more. Pick another."})
        patient = self.context["patient"]
        if Appointment.objects.filter(patient=patient, doctor=doctor, date=date,
                                      status__in=booking.OPEN_STATUSES).exists():
            raise serializers.ValidationError(
                {"date": "You already have an appointment with this doctor that day."}
            )
        attrs["end_time"] = booking.add_minutes(start, ClinicSettings.load().slot_minutes)
        return attrs


class PortalDoctorSerializer(serializers.ModelSerializer[User]):
    full_name = serializers.SerializerMethodField()
    qualification = serializers.SerializerMethodField()
    specialization = serializers.SerializerMethodField()
    working_days = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "full_name", "qualification", "specialization", "working_days"]

    def get_full_name(self, user: User) -> str:
        return doctor_name(user)

    def _profile(self, user: User) -> Any:
        return getattr(user, "doctor_profile", None)

    def get_qualification(self, user: User) -> str:
        profile = self._profile(user)
        return profile.qualification if profile else ""

    def get_specialization(self, user: User) -> str:
        profile = self._profile(user)
        return profile.specialization if profile else ""

    def get_working_days(self, user: User) -> list[int]:
        """Weekdays (0 = Monday) the doctor works and the clinic is open."""
        open_days = set(ClinicSettings.load().working_days)
        days = {shift.weekday for shift in user.schedules.all() if isinstance(shift, DoctorSchedule)}
        return sorted(days & open_days)
