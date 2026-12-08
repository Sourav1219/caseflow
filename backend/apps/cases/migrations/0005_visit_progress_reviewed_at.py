"""Visit.progress_reviewed_at: a follow-up's step 2 counts once the doctor has answered it."""
from typing import Any

from django.db import migrations, models
from django.db.models import Q


def backfill(apps: Any, schema_editor: Any) -> None:
    """Open follow-ups where the doctor already changed a carried-over row count as answered."""
    Visit = apps.get_model("cases", "Visit")
    answered = Visit.objects.filter(follow_up_form=True, status="DRAFT").filter(
        Q(complaint_progress__note__gt="") | Q(complaint_progress__status__in=["IMPROVED", "WORSE", "RESOLVED", "NEW"])
    ).distinct()
    for visit in answered:
        visit.progress_reviewed_at = visit.updated_at
        visit.save(update_fields=["progress_reviewed_at"])


class Migration(migrations.Migration):

    dependencies = [
        ("cases", "0004_visit_follow_up_form"),
    ]

    operations = [
        migrations.AddField(
            model_name="visit",
            name="progress_reviewed_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.RunPython(backfill, migrations.RunPython.noop),
    ]
