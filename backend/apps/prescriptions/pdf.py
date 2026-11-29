"""The printable prescription: a Django template turned into an A4 PDF by WeasyPrint.

Caching: the PDF is stored under a hash of the rendered HTML (which embeds the logo, signature and QR
code), so it is rebuilt exactly when something printed on it changes: the visit, its vitals,
diagnoses or medicines, the patient, their allergies, the doctor or the clinic settings.
"""
import base64
import hashlib
import io
import mimetypes
from typing import Any

import qrcode
from django.core.cache import cache
from django.db.models.fields.files import FieldFile
from django.template.loader import render_to_string

from apps.accounts.models import DoctorProfile
from apps.cases.models import Visit, Vitals
from apps.clinic.models import ClinicSettings

from .models import Prescription
from .verification import doctor_name, issued_on, verify_url

CACHE_SECONDS = 24 * 60 * 60


def data_uri(content: bytes, mime: str) -> str:
    return f"data:{mime};base64,{base64.b64encode(content).decode()}"


def image_uri(field: FieldFile | None) -> str | None:
    """An uploaded image embedded in the page; None if there is none (or the file is gone)."""
    if not field or not field.storage.exists(field.name):
        return None
    with field.open("rb") as handle:
        return data_uri(handle.read(), mimetypes.guess_type(field.name)[0] or "image/png")


def qr_uri(text: str) -> str:
    buffer = io.BytesIO()
    qrcode.make(text, border=1).save(buffer, format="PNG")
    return data_uri(buffer.getvalue(), "image/png")


def vitals_line(visit: Visit) -> str:
    v = Vitals.objects.filter(visit=visit).first()
    if v is None:
        return ""
    parts = []
    if v.bp_systolic or v.bp_diastolic:
        parts.append(f"BP {v.bp_systolic or '–'}/{v.bp_diastolic or '–'} mmHg")
    for value, text in (
        (v.pulse, "Pulse {}/min"), (v.temperature_c, "Temp {} °C"), (v.respiratory_rate, "RR {}/min"),
        (v.spo2, "SpO₂ {}%"), (v.weight_kg, "Weight {} kg"), (v.height_cm, "Height {} cm"), (v.bmi, "BMI {}"),
    ):
        if value is not None:
            parts.append(text.format(f"{value.normalize():f}" if hasattr(value, "normalize") else value))
    return "  ·  ".join(parts)


def context(prescription: Prescription) -> dict[str, Any]:
    """Everything printed. Private notes are deliberately not part of it."""
    visit = prescription.visit
    patient = visit.patient
    clinic = ClinicSettings.load()
    profile = DoctorProfile.objects.filter(user=visit.doctor).first()
    return {
        "clinic": clinic,
        "logo": image_uri(clinic.logo),
        "doctor_name": doctor_name(prescription),
        "profile": profile,
        "signature": image_uri(profile.signature) if profile else None,
        "date": issued_on(prescription),
        "patient": patient,
        "gender": patient.get_gender_display(),
        "vitals": vitals_line(visit),
        "allergies": list(patient.allergies.all()),
        "diagnoses": list(visit.diagnoses.all()),
        "items": list(prescription.items.all()),
        "notes": prescription.notes,
        "visit": visit,
        "draft": visit.status != Visit.Status.COMPLETED,
        # A draft has nothing to verify yet.
        "qr": qr_uri(verify_url(prescription)) if visit.status == Visit.Status.COMPLETED else None,
    }


def render_html(prescription: Prescription) -> str:
    return render_to_string("prescriptions/rx.html", context(prescription))


def write_pdf(html: str) -> bytes:
    from weasyprint import HTML  # imported here: it needs system libraries (Pango)

    return HTML(string=html).write_pdf()


def pdf_for(prescription: Prescription) -> bytes:
    html = render_html(prescription)
    key = f"rx-pdf:{prescription.pk}:{hashlib.sha256(html.encode()).hexdigest()}"
    pdf = cache.get(key)
    if pdf is None:
        pdf = write_pdf(html)
        cache.set(key, pdf, CACHE_SECONDS)
    return pdf
