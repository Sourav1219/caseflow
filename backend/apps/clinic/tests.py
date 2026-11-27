"""ClinicSettings singleton tests."""
from django.core.exceptions import ValidationError
from django.test import TestCase

from .models import ClinicSettings


class ClinicSettingsSingletonTests(TestCase):
    def test_load_creates_one_row(self) -> None:
        first = ClinicSettings.load()
        second = ClinicSettings.load()
        self.assertEqual(first.pk, 1)
        self.assertEqual(second.pk, 1)
        self.assertEqual(ClinicSettings.objects.count(), 1)

    def test_second_instance_overwrites_instead_of_adding(self) -> None:
        ClinicSettings(name="First").save()
        ClinicSettings(name="Second").save()
        self.assertEqual(ClinicSettings.objects.count(), 1)
        self.assertEqual(ClinicSettings.load().name, "Second")

    def test_cannot_delete(self) -> None:
        settings = ClinicSettings.load()
        with self.assertRaises(ValidationError):
            settings.delete()
        self.assertEqual(ClinicSettings.objects.count(), 1)

    def test_default_slot_minutes(self) -> None:
        self.assertEqual(ClinicSettings.load().slot_minutes, 15)
