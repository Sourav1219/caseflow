"""Phase 11: free slots, the status transition map, walk-ins and today's queue."""
import datetime
from typing import Any

from django.urls import reverse
from django.utils import timezone
from rest_framework import status

from apps.cases.models import Visit, Vitals
from apps.clinic.models import ClinicSettings
from apps.core.testing import APITestBase, make_patient

from . import services
from .models import Appointment, DoctorSchedule

T = datetime.time


class SlotTests(APITestBase):
    def setUp(self) -> None:
        super().setUp()
        clinic = ClinicSettings.load()
        clinic.working_days, clinic.slot_minutes = [0, 1, 2, 3, 4, 5, 6], 15
        clinic.save()
        self.day = timezone.localdate() + datetime.timedelta(days=7)
        DoctorSchedule.objects.create(doctor=self.doctor, weekday=self.day.weekday(), start_time=T(10, 0),
                                      end_time=T(11, 0))
        DoctorSchedule.objects.create(doctor=self.doctor, weekday=self.day.weekday(), start_time=T(17, 0),
                                      end_time=T(17, 40))

    def starts(self, day: datetime.date, now: datetime.datetime | None = None) -> list[str]:
        return [f"{s['start_time']:%H:%M}" for s in services.free_slots(self.doctor, day, now)]

    def test_schedule_cut_into_slots_minus_bookings_but_not_walk_ins_or_cancelled(self) -> None:
        self.book(Appointment.Status.CONFIRMED, date=self.day, start=T(10, 15))
        self.book(Appointment.Status.CANCELLED, date=self.day, start=T(10, 30))
        self.book(Appointment.Status.CHECKED_IN, date=self.day, start=T(10, 45), source="WALK_IN")
        # 17:40 leaves room for two slots only; 10:15 is booked.
        self.assertEqual(self.starts(self.day), ["10:00", "10:30", "10:45", "17:00", "17:15"])

    def test_past_days_and_times_are_excluded_and_days_off_are_empty(self) -> None:
        now = timezone.make_aware(datetime.datetime.combine(self.day, T(10, 20)))
        self.assertEqual(self.starts(self.day, now), ["10:30", "10:45", "17:00", "17:15"])
        self.assertEqual(self.starts(self.day - datetime.timedelta(days=8)), [])
        self.assertEqual(self.starts(self.day + datetime.timedelta(days=1)), [])  # no shift that weekday
        clinic = ClinicSettings.load()
        clinic.working_days = [d for d in range(7) if d != self.day.weekday()]
        clinic.save()
        self.assertEqual(self.starts(self.day), [])  # the clinic is closed

    def test_endpoint(self) -> None:
        self.auth(self.receptionist)
        response = self.client.get(reverse("appointment-slots"), {"doctor": self.doctor.pk, "date": self.day})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data[0], {"start_time": "10:00:00", "end_time": "10:15:00"})
        self.assertEqual(self.client.get(reverse("appointment-slots")).status_code, 400)


class TransitionTests(APITestBase):
    def setUp(self) -> None:
        super().setUp()
        Visit.objects.filter(pk=self.visit.pk).delete()
        self.appt = self.book(Appointment.Status.REQUESTED, date=timezone.localdate())

    def move(self, to: str, user: Any = None) -> Any:
        self.auth(user or self.receptionist)
        return self.client.post(reverse("appointment-transition", args=[self.appt.pk]), {"to": to})

    def test_happy_path_assigns_token_starts_and_completes_the_visit(self) -> None:
        confirmed = self.move("CONFIRMED")
        self.assertEqual(confirmed.status_code, status.HTTP_200_OK, confirmed.data)
        self.assertEqual(confirmed.data["token_number"], 1)
        checked_in = self.move("CHECKED_IN")
        self.assertIsNotNone(checked_in.data["checked_in_at"])
        self.assertIsNotNone(checked_in.data["visit_id"])
        started = self.move("IN_CONSULTATION", self.doctor)
        self.assertEqual(started.status_code, status.HTTP_200_OK, started.data)
        visit = Visit.objects.get(pk=started.data["visit_id"])
        self.assertIsNotNone(visit.started_at)
        # Completing the visit completes the appointment.
        self.auth(self.doctor)
        detail = reverse("visit-detail", args=[visit.pk])
        self.client.patch(detail, {"vitals": {"pulse": 80}, "chief_complaints": [{"complaint": "Cough"}],
                                   "diagnoses": [{"description": "URTI"}]}, format="json")
        self.client.post(reverse("visit-complete", args=[visit.pk]))
        self.appt.refresh_from_db()
        self.assertEqual(self.appt.status, Appointment.Status.COMPLETED)

    def test_invalid_transitions_are_400_whichever_way_they_are_sent(self) -> None:
        for to in ("CHECKED_IN", "IN_CONSULTATION", "COMPLETED", "NO_SHOW"):
            response = self.move(to)
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST, to)
            self.assertIn("to", response.data["errors"])
        patch = self.client.patch(reverse("appointment-detail", args=[self.appt.pk]), {"status": "COMPLETED"})
        self.assertEqual(patch.status_code, status.HTTP_400_BAD_REQUEST)
        self.move("CANCELLED")
        self.assertEqual(self.move("CONFIRMED").status_code, status.HTTP_400_BAD_REQUEST)  # final state
        self.assertEqual(self.move("SOMETHING").status_code, status.HTTP_400_BAD_REQUEST)

    def test_only_the_patients_doctor_starts_or_completes(self) -> None:
        self.move("CONFIRMED")
        self.move("CHECKED_IN")
        self.assertEqual(self.move("IN_CONSULTATION").status_code, status.HTTP_403_FORBIDDEN)
        # Another doctor's booking doesn't exist for them at all (cases/care.py).
        self.assertEqual(self.move("IN_CONSULTATION", self.doctor2).status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.move("IN_CONSULTATION", self.doctor).status_code, status.HTTP_200_OK)
        # The draft visit must be completed first; the appointment then follows.
        self.assertEqual(self.move("COMPLETED", self.doctor).status_code, status.HTTP_400_BAD_REQUEST)

    def test_check_in_and_no_show_respect_the_day(self) -> None:
        future = self.book(Appointment.Status.CONFIRMED, date=timezone.localdate() + datetime.timedelta(days=2))
        self.auth(self.receptionist)
        for to in ("CHECKED_IN", "NO_SHOW"):
            response = self.client.post(reverse("appointment-transition", args=[future.pk]), {"to": to})
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST, to)

    def test_new_bookings_cannot_skip_ahead(self) -> None:
        self.auth(self.receptionist)
        response = self.client.post(reverse("appointment-list"), {
            "patient": self.patient.pk, "doctor": self.doctor.pk, "date": "2026-12-10", "start_time": "11:00",
            "status": "COMPLETED"})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("status", response.data["errors"])


class WalkInAndQueueTests(APITestBase):
    def setUp(self) -> None:
        super().setUp()
        Visit.objects.filter(pk=self.visit.pk).delete()

    def walk_in(self, patient: Any = None) -> Any:
        self.auth(self.receptionist)
        return self.client.post(reverse("appointment-walk-in"), {
            "patient": (patient or self.patient).pk, "doctor": self.doctor.pk, "reason": "Fever"})

    def test_walk_in_is_checked_in_now_with_the_next_token_once(self) -> None:
        self.book(Appointment.Status.CONFIRMED, date=timezone.localdate(), start=T(9, 0))  # token 1
        response = self.walk_in()
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual((response.data["status"], response.data["source"]), ("CHECKED_IN", "WALK_IN"))
        self.assertEqual(response.data["token_number"], 2)
        self.assertIsNotNone(response.data["visit_id"])
        self.assertEqual(self.walk_in().status_code, status.HTTP_400_BAD_REQUEST)  # already queued
        self.auth(self.doctor)
        self.assertEqual(self.client.post(reverse("appointment-walk-in"), {}).status_code, 403)

    def test_queue_groups_today_with_wait_times_and_vitals(self) -> None:
        today = timezone.localdate()
        other = make_patient(phone="9876500055", first_name="Ravi")
        booked = self.book(Appointment.Status.CONFIRMED, date=today, start=T(9, 0))
        waiting = Appointment.objects.get(pk=self.walk_in(other).data["id"])
        Appointment.objects.filter(pk=waiting.pk).update(checked_in_at=timezone.now() - datetime.timedelta(minutes=12))
        Vitals.objects.create(visit=waiting.visit, pulse=88)
        self.book(Appointment.Status.REQUESTED, date=today, start=T(9, 30))
        self.book(Appointment.Status.CONFIRMED, date=today + datetime.timedelta(days=1), start=T(9, 0))
        self.auth(self.doctor)  # a doctor sees their own queue by default
        data = self.client.get(reverse("queue-today")).data
        self.assertEqual([row["id"] for row in data["booked"]], [booked.pk])
        self.assertEqual(len(data["waiting"]), 1)
        row = data["waiting"][0]
        self.assertEqual((row["patient_name"], row["vitals_done"]), ("Ravi Joshi", True))
        self.assertGreaterEqual(row["wait_minutes"], 12)
        self.assertEqual(data["counts"]["requested"], 1)
        # A doctor can't ask for a colleague's queue: ?doctor= is ignored and they get their own.
        mine = self.client.get(reverse("queue-today"), {"doctor": self.doctor2.pk}).data
        self.assertEqual([row["id"] for row in mine["waiting"]], [waiting.pk])
        self.assertEqual((data["counts"]["booked"], data["counts"]["waiting"]), (1, 1))
        # The clinic admin gets the same counts but no entries (no names, reasons, visits or vitals).
        self.auth(self.admin)
        data = self.client.get(reverse("queue-today")).data
        self.assertEqual((data["counts"]["booked"], data["counts"]["waiting"]), (1, 1))
        self.assertEqual([data[group] for group in ("booked", "waiting", "in_consultation", "done")], [[]] * 4)
        self.auth(self.patient_user)
        self.assertEqual(self.client.get(reverse("queue-today")).status_code, status.HTTP_403_FORBIDDEN)
