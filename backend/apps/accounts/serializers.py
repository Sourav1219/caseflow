"""Serializers for auth, the current user, staff management and the doctor list."""
import re
from typing import Any

from django.contrib.auth import authenticate, password_validation
from django.db import transaction
from django.utils.crypto import get_random_string
from drf_spectacular.utils import extend_schema_field
from rest_framework import exceptions, serializers

from apps.appointments.models import DoctorSchedule

from .models import DoctorProfile, User


class LoginSerializer(serializers.Serializer[Any]):
    """Validates credentials. Every failure gives the same message, so accounts can't be probed."""

    username_or_email = serializers.CharField()
    password = serializers.CharField(write_only=True, trim_whitespace=False)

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
        extra_kwargs = {"registration_number": {"validators": []}, "signature": {"required": False}}


class MeSerializer(serializers.ModelSerializer[User]):
    """Payload of GET /api/auth/me/ and of a successful login."""

    full_name = serializers.SerializerMethodField()
    doctor_profile = serializers.SerializerMethodField()
    patient_id = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "username", "full_name", "email", "role", "must_change_password",
                  "doctor_profile", "patient_id"]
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


class ChangePasswordSerializer(serializers.Serializer[Any]):
    old_password = serializers.CharField(write_only=True, trim_whitespace=False)
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_old_password(self, value: str) -> str:
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("Current password is incorrect.")
        return value

    def validate_new_password(self, value: str) -> str:
        password_validation.validate_password(value, user=self.context["request"].user)
        return value


STAFF_ROLE_CHOICES = [(User.Role.DOCTOR.value, "Doctor"), (User.Role.RECEPTIONIST.value, "Receptionist")]


class StaffSerializer(serializers.ModelSerializer[User]):
    """Admin management of doctor and receptionist accounts.

    On create the server generates a temporary password, returned once as `temporary_password`.
    """

    full_name = serializers.SerializerMethodField()
    doctor_profile = DoctorProfileSerializer(required=False, allow_null=True)
    role = serializers.ChoiceField(choices=STAFF_ROLE_CHOICES)

    class Meta:
        model = User
        fields = ["id", "username", "first_name", "last_name", "full_name", "email", "phone", "role",
                  "is_active", "must_change_password", "doctor_profile", "date_joined", "last_login"]
        read_only_fields = ["is_active", "must_change_password", "date_joined", "last_login"]

    def get_full_name(self, user: User) -> str:
        return user.get_full_name() or user.username

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        role = attrs.get("role", self.instance.role if self.instance else None)
        if self.instance and "role" in attrs and attrs["role"] != self.instance.role:
            raise serializers.ValidationError({"role": "Role can't be changed. Create a new account instead."})
        profile = attrs.get("doctor_profile")
        if role == User.Role.DOCTOR and not self.instance and not profile:
            raise serializers.ValidationError({"doctor_profile": "Required for doctors."})
        if role != User.Role.DOCTOR and profile:
            raise serializers.ValidationError({"doctor_profile": "Only doctors have a doctor profile."})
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
        temporary_password = get_random_string(12, "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789") + "@1"
        user = User(**validated_data, must_change_password=True)
        user.set_password(temporary_password)
        user.save()
        if profile:
            DoctorProfile.objects.create(user=user, **profile)
        user.temporary_password = temporary_password  # type: ignore[attr-defined]
        return user

    @transaction.atomic
    def update(self, instance: User, validated_data: dict[str, Any]) -> User:
        profile = validated_data.pop("doctor_profile", None)
        validated_data.pop("role", None)
        user = super().update(instance, validated_data)
        if profile:
            DoctorProfile.objects.update_or_create(user=user, defaults=profile)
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


class ScheduleSerializer(serializers.ModelSerializer[DoctorSchedule]):
    class Meta:
        model = DoctorSchedule
        fields = ["weekday", "start_time", "end_time"]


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
