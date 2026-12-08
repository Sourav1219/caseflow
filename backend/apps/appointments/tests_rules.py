"""Booking rules found in the audit: real slots only, a doctor books their own patients, rescheduling
keeps the slot length, a waiting patient moves to another doctor with their draft, and the admin sees no
reasons."""
import datetime

from django.urls import reverse
from django.utils import timezone
from rest_framework import status

from apps.cases.models import ChiefComplaint, Visit
from apps.core.testing import APITestBase, make_patient

from .models import Appointment, DoctorSchedule
from .tests_api import working_day


class BookingFixture(APITestBase):
    """Both doctors work 09:00-13:00 every day; post() books Meera with Dr 1 at 10:00 on a working day."""

    def setUp(self) -> None:
        super().setUp()
        self.day = working_day(1)
        for doctor in (self.doctor, self.doctor2):
            for weekday in range(7):
                DoctorSchedule.objects.create(doctor=doctor, weekday=weekday, start_time=datetime.time(9, 0),
                                              end_time=datetime.time(13, 0))

    def post(self, **extra: object) -> object:
        body: dict[str, object] = {"patient": self.patient.pk, "doctor": self.doctor.pk, "date": self.day.isoformat(),
                                   "start_time": "10:00", "status": "CONFIRMED", "source": "PHONE"}
        body.update(extra)
        return self.client.post(reverse("appointment-list"), body, format="json")


class BookingRuleTests(BookingFixture):
    def test_only_real_free_slots(self) -> None:
        self.auth(self.receptionist)
        past = timezone.localdate() - datetime.timedelta(days=2)
        self.assertEqual(self.post(date=past.isoformat()).status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.post(start_time="15:00").status_code, status.HTTP_400_BAD_REQUEST)  # after hours
        self.assertEqual(self.post(start_time="10:05").status_code, status.HTTP_400_BAD_REQUEST)  # not a slot
        checked_in = self.post(status="CHECKED_IN")  # checked in for another day
        self.assertEqual(checked_in.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("status", checked_in.data["errors"])
        self.assertEqual(self.post().status_code, status.HTTP_201_CREATED)

    def test_doctor_books_only_their_own_patients(self) -> None:
        self.auth(self.doctor2)
        response = self.post(doctor=self.doctor2.pk)  # Meera is Dr 1's patient
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.client.get(reverse("patient-detail", args=[self.patient.pk])).status_code, 404)
        own = make_patient(phone="9876500555", created_by=self.doctor2)
        self.assertEqual(self.post(doctor=self.doctor2.pk, patient=own.pk).status_code, status.HTTP_201_CREATED)

    def test_moving_the_start_keeps_the_slot_length(self) -> None:
        self.auth(self.receptionist)
        booking = self.post().data
        url = reverse("appointment-detail", args=[booking["id"]])
        later = self.client.patch(url, {"start_time": "11:00"}, format="json")
        self.assertEqual((later.status_code, later.data["end_time"]), (200, "11:15:00"))
        earlier = self.client.patch(url, {"start_time": "09:00"}, format="json")
        self.assertEqual(earlier.data["end_time"], "09:15:00")
        same_slot = self.client.patch(url, {"reason": "Review"}, format="json")  # its own slot isn't "taken"
        self.assertEqual(same_slot.status_code, status.HTTP_200_OK)

    def test_admin_sees_no_reason_or_visit(self) -> None:
        Appointment.objects.create(patient=self.patient, doctor=self.doctor, date=self.day,
                                   start_time=datetime.time(10, 0), end_time=datetime.time(10, 15),
                                   reason="Chest pain")
        self.auth(self.admin)
        row = self.client.get(reverse("appointment-list")).data["results"][0]
        self.assertNotIn("reason", row)
        self.assertNotIn("visit_id", row)
        self.auth(self.receptionist)
        self.assertEqual(self.client.get(reverse("appointment-list")).data["results"][0]["reason"], "Chest pain")


class DoctorChangeTests(APITestBase):
    def setUp(self) -> None:
        super().setUp()
        Visit.objects.filter(pk=self.visit.pk).delete()
        self.appt = Appointment.objects.create(
            patient=self.patient, doctor=self.doctor, date=timezone.localdate(), start_time=datetime.time(23, 0),
            end_time=datetime.time(23, 15), status=Appointment.Status.CONFIRMED)
        self.auth(self.receptionist)
        self.client.post(reverse("appointment-transition", args=[self.appt.pk]), {"to": "CHECKED_IN"})
        self.url = reverse("appointment-detail", args=[self.appt.pk])

    def test_untouched_draft_moves_with_the_patient(self) -> None:
        moved = self.client.patch(self.url, {"doctor": self.doctor2.pk}, format="json")
        self.assertEqual(moved.status_code, status.HTTP_200_OK, moved.data)
        self.auth(self.doctor2)
        visit_id = self.client.get(reverse("queue-today")).data["waiting"][0]["visit_id"]
        self.assertEqual(self.client.get(reverse("visit-detail", args=[visit_id])).status_code, 200)

    def test_a_started_case_stays_with_its_doctor(self) -> None:
        ChiefComplaint.objects.create(visit=Visit.objects.get(appointment=self.appt), complaint="Fever")
        moved = self.client.patch(self.url, {"doctor": self.doctor2.pk}, format="json")
        self.assertEqual(moved.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("doctor", moved.data["errors"])



class SlotIntegrityTests(BookingFixture):
    """Audit P-10 and VAL-02."""

    def test_p10_an_ordinary_booking_cant_become_a_walk_in(self) -> None:
        self.auth(self.receptionist)
        refused = self.post(source="WALK_IN", start_time="15:00")  # would skip the slot rules
        self.assertEqual(refused.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("source", refused.data["errors"])
        booking = self.post().data
        url = reverse("appointment-detail", args=[booking["id"]])
        self.assertEqual(self.client.patch(url, {"source": "WALK_IN"}, format="json").status_code,
                         status.HTTP_400_BAD_REQUEST)

    def test_val02_a_booking_is_exactly_one_slot(self) -> None:
        self.auth(self.receptionist)
        long = self.post(end_time="12:00")  # the client's end is ignored: the slot length decides
        self.assertEqual((long.status_code, long.data["end_time"]), (201, "10:15:00"))
        url = reverse("appointment-detail", args=[long.data["id"]])
        stretched = self.client.patch(url, {"end_time": "11:00"}, format="json")
        self.assertEqual(stretched.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("end_time", stretched.data["errors"])
