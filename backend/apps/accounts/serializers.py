"""Serializers for auth, the current user, staff management and the doctor list."""
import re
from typing import Any

from django.contrib.auth import authenticate, password_validation
from django.db import transaction
from django.utils.crypto import get_random_string
from drf_spectacular.utils import extend_schema_field
from rest_framework import exceptions, serializers

from apps.appointments.models import DoctorSchedule
from apps.clinic.models import ClinicSettings
from apps.core import validators

from .models import DoctorProfile, User
from .staff import account_has_activity, temporary_staff_password


class LoginSerializer(serializers.Serializer[Any]):
    """Validates credentials. Every failure gives the same message, so accounts can't be probed."""

    username_or_email = serializers.CharField(max_length=254)
    password = serializers.CharField(write_only=True, trim_whitespace=False, max_length=validators.PASSWORD_MAX)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        identifier = attrs["username_or_email"].strip()
        # Portal usernames are patient IDs; accept them typed in lower case.
        username = identifier.upper() if re.fullmatch(r"(?i)pct-\d{4}-\d+", identifier) else identifier
        if "@" in identifier:
            matches = list(User.objects.filter(email__iexact=identifier).values_list("username", flat=True)[:2])
            if len(matches) == 1:
                username = matches[0]
        # authenticate() rejects inactive users and hashes even for unknown users (similar timing).
        user = authenticate(self.context.get("request"), username=username, password=attrs["password"])
        if user is None:
            raise exceptions.AuthenticationFailed("Invalid username/email or password.")
        attrs["user"] = user
        return attrs


class DoctorProfileSerializer(serializers.ModelSerializer[DoctorProfile]):
    """Doctor's professional details (registration number uniqueness is checked by the parent)."""

    class Meta:
        model = DoctorProfile
        fields = ["qualification", "specialization", "registration_number", "signature"]
        # The signature is upload-only: its file address isn't handed to everyone who lists doctors
        # (audit P-01); the prescription PDF reads the file itself.
        extra_kwargs = {"registration_number": {"validators": []},
                        "signature": {"required": False, "write_only": True}}


class MeSerializer(serializers.ModelSerializer[User]):
    """Payload of GET /api/auth/me/ and of a successful login."""

    full_name = serializers.SerializerMethodField()
    doctor_profile = serializers.SerializerMethodField()
    patient_id = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "username", "first_name", "last_name", "full_name", "email", "phone", "role",
                  "must_change_password", "date_joined", "last_login", "doctor_profile", "patient_id"]
        read_only_fields = fields

    def get_full_name(self, user: User) -> str:
        return user.get_full_name() or user.username

    @extend_schema_field(DoctorProfileSerializer(allow_null=True))
    def get_doctor_profile(self, user: User) -> dict[str, Any] | None:
        profile = DoctorProfile.objects.filter(user=user).first()
        return DoctorProfileSerializer(profile).data if profile else None

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_patient_id(self, user: User) -> str | None:
        patient = getattr(user, "patient_profile", None)
        return patient.patient_id if patient else None



class OwnDoctorProfileSerializer(serializers.ModelSerializer[DoctorProfile]):
    """What a doctor may change about their own professional details. The registration number stays
    with the admin."""

    class Meta:
        model = DoctorProfile
        fields = ["qualification", "specialization"]


def unique_account_email(value: str, instance: User | None) -> str:
    """Lower-cased; an email is also a sign-in name, so two accounts can't share one."""
    value = validators.email_address(value)
    taken = User.objects.filter(email__iexact=value)
    if instance is not None:
        taken = taken.exclude(pk=instance.pk)
    if value and taken.exists():
        raise serializers.ValidationError("Another account already uses this email.")
    return value


class ProfileUpdateSerializer(serializers.ModelSerializer[User]):
    """PATCH /api/auth/me/: a staff member's own name, email, phone and (doctors) qualification and
    specialization. Username, role and registration number can't be changed here."""

    doctor_profile = OwnDoctorProfileSerializer(required=False)

    class Meta:
        model = User
        fields = ["first_name", "last_name", "email", "phone", "doctor_profile"]
        extra_kwargs = {"first_name": {"allow_blank": False}, "phone": {"max_length": 30}}

    def validate_email(self, value: str) -> str:
        return unique_account_email(value, self.instance)

    def validate_phone(self, value: str) -> str:
        return validators.indian_mobile(value, required=False)

    def validate_first_name(self, value: str) -> str:
        return validators.person_name(value, "first name")

    def validate_last_name(self, value: str) -> str:
        return validators.person_name(value, "last name", required=False)

    def validate_doctor_profile(self, value: dict[str, Any]) -> dict[str, Any]:
        if not DoctorProfile.objects.filter(user=self.instance).exists():
            raise serializers.ValidationError("This account has no doctor profile.")
        return value

    @transaction.atomic
    def update(self, instance: User, validated_data: dict[str, Any]) -> User:
        """Saves only what differs; `changed_fields` lists it for the audit log."""
        profile_data = validated_data.pop("doctor_profile", {})
        changed = [name for name, value in validated_data.items() if getattr(instance, name) != value]
        for name in changed:
            setattr(instance, name, validated_data[name])
        if changed:
            instance.save(update_fields=changed)
        if profile_data:
            profile = DoctorProfile.objects.get(user=instance)
            differs = [name for name, value in profile_data.items() if getattr(profile, name) != value]
            for name in differs:
                setattr(profile, name, profile_data[name])
            if differs:
                profile.save(update_fields=[*differs, "updated_at"])
            changed += differs
        self.changed_fields = changed
        return instance


class ChangePasswordSerializer(serializers.Serializer[Any]):
    old_password = serializers.CharField(write_only=True, trim_whitespace=False)
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_old_password(self, value: str) -> str:
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("Current password is incorrect.")
        return value

    def validate_new_password(self, value: str) -> str:
        if len(value) > validators.PASSWORD_MAX:
            raise serializers.ValidationError(f"Use at most {validators.PASSWORD_MAX} characters.")
        password_validation.validate_password(value, user=self.context["request"].user)
        return value

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if attrs["new_password"] == attrs["old_password"]:
            raise serializers.ValidationError(
                {"new_password": ["Choose a password different from your current one."]})
        return attrs


STAFF_ROLE_CHOICES = [(User.Role.DOCTOR.value, "Doctor"), (User.Role.RECEPTIONIST.value, "Receptionist")]


class ScheduleSerializer(serializers.ModelSerializer[DoctorSchedule]):
    """One weekly shift (0 = Monday). Several shifts on a day are allowed if they don't overlap."""

    class Meta:
        model = DoctorSchedule
        fields = ["weekday", "start_time", "end_time"]


def check_shifts(shifts: list[dict[str, Any]]) -> None:
    """Each shift ends after it starts, lies within the clinic's opening hours, and shifts on the same
    day don't overlap."""
    errors: dict[str, list[str]] = {}
    clinic = ClinicSettings.load()
    ordered = sorted(enumerate(shifts), key=lambda item: (item[1]["weekday"], item[1]["start_time"]))
    for position, (index, shift) in enumerate(ordered):
        if shift["end_time"] <= shift["start_time"]:
            errors[f"{index}.end_time"] = ["Must be after the start time."]
        elif shift["start_time"] < clinic.open_time or shift["end_time"] > clinic.close_time:
            errors[f"{index}.start_time"] = [
                f"Keep it within opening hours ({clinic.open_time:%H:%M} to {clinic.close_time:%H:%M})."
            ]
        previous = ordered[position - 1][1] if position else None
        if previous and previous["weekday"] == shift["weekday"] and shift["start_time"] < previous["end_time"]:
            errors[f"{index}.start_time"] = ["Overlaps another shift on the same day."]
    if errors:
        raise serializers.ValidationError({"schedules": errors})


class StaffSerializer(serializers.ModelSerializer[User]):
    """Admin management of doctor and receptionist accounts.

    On create the server generates a temporary password, returned once as `temporary_password`.
    """

    full_name = serializers.SerializerMethodField()
    doctor_profile = DoctorProfileSerializer(required=False, allow_null=True)
    schedules = ScheduleSerializer(many=True, required=False)
    role = serializers.ChoiceField(choices=STAFF_ROLE_CHOICES)
    can_delete = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "username", "first_name", "last_name", "full_name", "email", "phone", "role",
                  "is_active", "must_change_password", "doctor_profile", "schedules", "date_joined",
                  "last_login", "can_delete"]
        read_only_fields = ["is_active", "must_change_password", "date_joined", "last_login"]
        extra_kwargs = {"first_name": {"required": True, "allow_blank": False}, "phone": {"max_length": 30}}

    def get_full_name(self, user: User) -> str:
        return user.get_full_name() or user.username

    def validate_first_name(self, value: str) -> str:
        return validators.person_name(value, "first name")

    def validate_last_name(self, value: str) -> str:
        return validators.person_name(value, "last name", required=False)

    def validate_email(self, value: str) -> str:
        return unique_account_email(value, self.instance)

    def validate_phone(self, value: str) -> str:
        return validators.indian_mobile(value, required=False)

    def get_can_delete(self, user: User) -> bool:
        """True only for accounts that were never used; the rest can be deactivated instead."""
        if user.pk is None:
            return False
        activity = getattr(user, "has_activity", None)  # annotated by the viewset's queryset
        return not (account_has_activity(user) if activity is None else activity)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        role = attrs.get("role", self.instance.role if self.instance else None)
        if self.instance and "role" in attrs and attrs["role"] != self.instance.role:
            raise serializers.ValidationError({"role": "Role can't be changed. Create a new account instead."})
        profile = attrs.get("doctor_profile")
        if role == User.Role.DOCTOR and not self.instance and not profile:
            raise serializers.ValidationError({"doctor_profile": "Required for doctors."})
        if role != User.Role.DOCTOR and profile:
            raise serializers.ValidationError({"doctor_profile": "Only doctors have a doctor profile."})
        shifts = attrs.get("schedules")
        if shifts:
            if role != User.Role.DOCTOR:
                raise serializers.ValidationError({"schedules": "Only doctors have a schedule."})
            check_shifts(shifts)
        if profile and profile.get("registration_number"):
            taken = DoctorProfile.objects.filter(registration_number=profile["registration_number"])
            if self.instance:
                taken = taken.exclude(user=self.instance)
            if taken.exists():
                raise serializers.ValidationError(
                    {"doctor_profile": {"registration_number": ["This registration number is already used."]}}
                )
        return attrs

    @transaction.atomic
    def create(self, validated_data: dict[str, Any]) -> User:
        profile = validated_data.pop("doctor_profile", None)
        shifts = validated_data.pop("schedules", None)
        temporary_password = temporary_staff_password()
        user = User(**validated_data, must_change_password=True)
        user.set_password(temporary_password)
        user.save()
        if profile:
            DoctorProfile.objects.create(user=user, **profile)
        if shifts:
            DoctorSchedule.objects.bulk_create(DoctorSchedule(doctor=user, **shift) for shift in shifts)
        user.temporary_password = temporary_password  # type: ignore[attr-defined]
        return user

    @transaction.atomic
    def update(self, instance: User, validated_data: dict[str, Any]) -> User:
        profile = validated_data.pop("doctor_profile", None)
        shifts = validated_data.pop("schedules", None)
        validated_data.pop("role", None)
        user = super().update(instance, validated_data)
        if profile:
            DoctorProfile.objects.update_or_create(user=user, defaults=profile)
        if shifts is not None:  # sent: replaces the whole week (an empty list clears it)
            user.schedules.all().delete()
            DoctorSchedule.objects.bulk_create(DoctorSchedule(doctor=user, **shift) for shift in shifts)
        return user

    def to_representation(self, instance: User) -> dict[str, Any]:
        data = super().to_representation(instance)
        if hasattr(instance, "temporary_password"):
            data["temporary_password"] = instance.temporary_password
        return data


class StaffCreatedSerializer(StaffSerializer):
    """Schema-only: the create response also carries the one-time temporary password."""

    temporary_password = serializers.CharField(read_only=True)

    class Meta(StaffSerializer.Meta):
        fields = [*StaffSerializer.Meta.fields, "temporary_password"]


class DoctorListSerializer(serializers.ModelSerializer[User]):
    """Doctors for appointment booking: name, profile and weekly schedule."""

    full_name = serializers.SerializerMethodField()
    doctor_profile = DoctorProfileSerializer(read_only=True)
    schedules = ScheduleSerializer(many=True, read_only=True)

    class Meta:
        model = User
        fields = ["id", "full_name", "doctor_profile", "schedules"]

    def get_full_name(self, user: User) -> str:
        return user.get_full_name() or user.username
