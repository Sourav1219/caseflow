"""Appointment API tests: check-in draft visit, start time, discarding empty drafts, slots, tokens."""
import datetime
from typing import Any

from django.urls import reverse
from django.utils import timezone
from rest_framework import status

from apps.cases.models import ChiefComplaint, Visit, Vitals
from apps.core.testing import APITestBase

from .models import Appointment, DoctorSchedule


class CheckInDraftVisitTests(APITestBase):
    def book(self, status: str = Appointment.Status.CONFIRMED, start: datetime.time = datetime.time(10, 0),
             **extra: Any) -> Appointment:
        """Check-in is only possible on the appointment's day (Phase 11), so these book for today."""
        extra.setdefault("date", timezone.localdate())
        return super().book(status, start, **extra)

    def setUp(self) -> None:
        super().setUp()
        # The shared fixture's draft (same doctor and patient, today) would become the booking's visit.
        Visit.objects.filter(pk=self.visit.pk).delete()
        self.auth(self.receptionist)
        self.appt = self.book(Appointment.Status.CONFIRMED)
        self.url = reverse("appointment-detail", args=[self.appt.pk])

    def set_status(self, value: str) -> Any:
        return self.client.patch(self.url, {"status": value})

    def test_check_in_creates_waiting_draft_with_no_start_time(self) -> None:
        response = self.set_status("CHECKED_IN")
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        visit = Visit.objects.get(appointment=self.appt)
        self.assertEqual(visit.status, Visit.Status.DRAFT)
        self.assertIsNone(visit.started_at)  # waiting time is not consultation time
        self.assertEqual(visit.doctor, self.doctor)
        self.assertEqual(visit.visit_type, Visit.VisitType.FOLLOW_UP if visit.previous_visit else Visit.VisitType.NEW)

    def test_appointment_exposes_visit_id_so_receptionist_can_record_vitals(self) -> None:
        self.assertIsNone(self.client.get(self.url).data["visit_id"])
        visit_id = self.set_status("CHECKED_IN").data["visit_id"]
        self.assertEqual(visit_id, Visit.objects.get(appointment=self.appt).pk)
        vitals = self.client.put(reverse("visit-vitals", args=[visit_id]), {"pulse": 76, "spo2": 98})
        self.assertEqual(vitals.status_code, status.HTTP_201_CREATED)
        # ...while the visit itself stays off limits to the receptionist.
        self.assertEqual(self.client.get(reverse("visit-detail", args=[visit_id])).status_code, 403)

    def test_in_consultation_sets_started_at(self) -> None:
        self.set_status("CHECKED_IN")
        visit = Visit.objects.get(appointment=self.appt)
        self.assertIsNone(visit.started_at)
        self.auth(self.doctor)  # Phase 11: only the patient's doctor starts the consultation
        self.set_status("IN_CONSULTATION")
        visit.refresh_from_db()
        self.assertIsNotNone(visit.started_at)

    def test_doctor_opening_draft_moves_appointment_to_in_consultation(self) -> None:
        visit_id = self.set_status("CHECKED_IN").data["visit_id"]
        self.auth(self.doctor)
        self.client.get(reverse("visit-detail", args=[visit_id]))
        self.appt.refresh_from_db()
        self.assertEqual(self.appt.status, Appointment.Status.IN_CONSULTATION)

    def test_cancel_or_no_show_deletes_vitals_only_draft(self) -> None:
        for final in ("CANCELLED", "NO_SHOW"):
            with self.subTest(final=final):
                appt = self.book(Appointment.Status.CONFIRMED, start=datetime.time(11, 0) if final == "NO_SHOW"
                                 else datetime.time(11, 30))
                url = reverse("appointment-detail", args=[appt.pk])
                visit_id = self.client.patch(url, {"status": "CHECKED_IN"}).data["visit_id"]
                self.client.put(reverse("visit-vitals", args=[visit_id]), {"pulse": 80})
                response = self.client.patch(url, {"status": final})
                self.assertEqual(response.status_code, status.HTTP_200_OK)
                self.assertFalse(Visit.objects.filter(pk=visit_id).exists())
                self.assertFalse(Vitals.objects.filter(visit_id=visit_id).exists())
                self.assertIsNone(response.data["visit_id"])

    def test_cancel_keeps_draft_with_clinical_data(self) -> None:
        visit_id = self.set_status("CHECKED_IN").data["visit_id"]
        ChiefComplaint.objects.create(visit_id=visit_id, complaint="Chest pain")
        self.set_status("CANCELLED")
        self.assertTrue(Visit.objects.filter(pk=visit_id).exists())


def working_day(after: int = 1) -> datetime.date:
    """The `after`-th opening day (Monday to Saturday) after today."""
    day = timezone.localdate()
    while after:
        day += datetime.timedelta(days=1)
        after -= day.weekday() != 6
    return day


class BookingTests(APITestBase):
    def setUp(self) -> None:
        super().setUp()
        self.day, self.day2 = working_day(1), working_day(2)
        for weekday in range(7):  # Dr 1 works 9 to 1 every day
            DoctorSchedule.objects.create(doctor=self.doctor, weekday=weekday, start_time=datetime.time(9, 0),
                                          end_time=datetime.time(13, 0))
        self.auth(self.receptionist)

    def payload(self, **extra: object) -> dict[str, object]:
        body: dict[str, object] = {"patient": self.patient.pk, "doctor": self.doctor.pk,
                                   "date": self.day.isoformat(), "start_time": "10:15", "source": "PHONE"}
        body.update(extra)
        return body

    def test_end_time_defaults_to_slot_length_and_requested_has_no_token(self) -> None:
        response = self.client.post(reverse("appointment-list"), self.payload(status="REQUESTED"))
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["end_time"], "10:30:00")
        self.assertIsNone(response.data["token_number"])
        self.assertEqual(response.data["created_by"], self.receptionist.pk)

    def test_booked_slot_clash_is_readable_but_walk_in_is_allowed(self) -> None:
        self.client.post(reverse("appointment-list"), self.payload(status="CONFIRMED"))
        clash = self.client.post(reverse("appointment-list"), self.payload(status="CONFIRMED"))
        self.assertEqual(clash.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("already has a booking at 10:15", clash.data["errors"]["start_time"][0])
        # A walk-in comes from the walk-in action, never from an ordinary booking (audit P-10).
        sneaked = self.client.post(reverse("appointment-list"), self.payload(
            status="CHECKED_IN", source="WALK_IN", date=timezone.localdate().isoformat()))
        self.assertEqual(sneaked.status_code, status.HTTP_400_BAD_REQUEST)
        walk_in = self.client.post(reverse("appointment-walk-in"),
                                   {"patient": self.patient.pk, "doctor": self.doctor.pk}, format="json")
        self.assertEqual(walk_in.status_code, status.HTTP_201_CREATED, walk_in.data)
        self.assertEqual(walk_in.data["token_number"], 1)  # today; the clash above is on another day
        self.assertIsNotNone(walk_in.data["visit_id"])  # walk-in checked in -> draft visit

    def test_moving_to_another_day_gets_a_new_token(self) -> None:
        first = self.client.post(reverse("appointment-list"), self.payload(status="CONFIRMED")).data
        other = self.book(Appointment.Status.CONFIRMED, date=self.day2, start=datetime.time(9, 0))
        moved = self.client.patch(reverse("appointment-detail", args=[first["id"]]), {"date": self.day2.isoformat()})
        self.assertEqual(moved.status_code, status.HTTP_200_OK, moved.data)
        self.assertEqual(moved.data["token_number"], other.token_number + 1)

    def test_filters_and_no_delete(self) -> None:
        self.client.post(reverse("appointment-list"), self.payload(status="CONFIRMED"))
        self.assertEqual(self.client.get(reverse("appointment-list"), {"date": self.day.isoformat()}).data["count"], 1)
        self.assertEqual(self.client.get(reverse("appointment-list"), {"status": "CANCELLED"}).data["count"], 0)
        appt = Appointment.objects.get()
        self.assertEqual(self.client.delete(reverse("appointment-detail", args=[appt.pk])).status_code, 405)

    def test_patient_user_has_no_access(self) -> None:
        self.auth(self.patient_user)
        self.assertEqual(self.client.get(reverse("appointment-list")).status_code, status.HTTP_403_FORBIDDEN)
