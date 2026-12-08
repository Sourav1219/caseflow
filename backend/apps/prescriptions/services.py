"""Applying a saved template to a prescription."""
from django.db import transaction
from rest_framework import serializers

from apps.core.validators import LIST_LIMITS

from .models import Drug, Prescription, PrescriptionItem, PrescriptionTemplate

LINE_FIELDS = ("drug_name", "dose", "frequency", "timing", "duration_days", "instructions")


@transaction.atomic
def apply_template(prescription: Prescription, template: PrescriptionTemplate) -> int:
    """Append the template's lines, skipping medicines already prescribed (same name, ignoring case).
    Returns how many lines were added."""
    existing = list(prescription.items.all())
    names = {item.drug_name.strip().casefold() for item in existing}
    order = max((item.order for item in existing), default=-1) + 1
    added = 0
    for line in template.items:
        name = str(line.get("drug_name", "")).strip()
        if not name or name.casefold() in names:
            continue
        if len(names) >= LIST_LIMITS["prescription_items"]:
            raise serializers.ValidationError(
                {"template": [f"A prescription holds at most {LIST_LIMITS['prescription_items']} medicines."]})
        names.add(name.casefold())
        drug = Drug.objects.filter(pk=line["drug"]).first() if line.get("drug") else None
        values = {key: line[key] for key in LINE_FIELDS if line.get(key) not in (None, "")}
        PrescriptionItem.objects.create(prescription=prescription, drug=drug, order=order + added, **values)
        added += 1
    prescription.save(update_fields=["updated_at"])
    return added
