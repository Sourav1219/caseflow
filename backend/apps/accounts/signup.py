"""Patients create their own portal account (the public sign-up page).

Staff accounts are never made here: only the admin creates them. A sign-up makes the Patient record
(with a new patient ID) and its portal login together; the username is the patient ID, and the person
can also sign in with their email.
"""
import datetime
from typing import Any

from django.contrib.auth import password_validation
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers

from apps.core import validators
from apps.core.dates import MAX_AGE, years_between
from apps.patients.models import Patient

from .models import User

MIN_AGE = 18


class SignupSerializer(serializers.Serializer[Any]):
    """POST /api/auth/signup/: the patient's details, an email and a password."""

    first_name = serializers.CharField(max_length=80)
    last_name = serializers.CharField(max_length=80, required=False, allow_blank=True, default="")
    date_of_birth = serializers.DateField()
    gender = serializers.ChoiceField(choices=Patient.Gender.choices)
    phone = serializers.CharField(max_length=30)
    email = serializers.EmailField(max_length=254, required=False, allow_blank=True, default="")
    password = serializers.CharField(write_only=True, required=False, allow_blank=True, trim_whitespace=False,
                                     max_length=validators.PASSWORD_MAX,
                                     error_messages={"max_length": f"Use at most {validators.PASSWORD_MAX} characters."})
    accept_terms = serializers.BooleanField()

    def validate_first_name(self, value: str) -> str:
        return validators.person_name(value, "first name")

    def validate_last_name(self, value: str) -> str:
        return validators.person_name(value, "last name", required=False)

    def validate_date_of_birth(self, value: datetime.date) -> datetime.date:
        today = timezone.localdate()
        if value > today:
            raise serializers.ValidationError("Date of birth can't be in the future.")
        age = years_between(value, today)
        if age > MAX_AGE:
            raise serializers.ValidationError("Check the year of birth.")
        if age < MIN_AGE:
            raise serializers.ValidationError(
                f"You need to be {MIN_AGE} or older to make an account. A parent or guardian can register "
                "a child at the front desk."
            )
        return value

    def validate_phone(self, value: str) -> str:
        """An Indian mobile, stored as its 10 digits like the front desk stores it, so a number already
        at the clinic is recognised however it is typed."""
        phone = validators.indian_mobile(value)
        if Patient.objects.filter(phone=phone).exists():
            raise serializers.ValidationError(
                "This number is already registered at the clinic. Log in with your patient ID, or ask the "
                "front desk for your login."
            )
        return phone

    def validate_email(self, value: str) -> str:
        value = validators.email_address(value)
        if value and User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("An account already uses this email. Log in instead.")
        return value

    def validate_accept_terms(self, value: bool) -> bool:
        if not value:
            raise serializers.ValidationError("Please accept the terms to continue.")
        return value

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if not attrs.get("email"):
            raise serializers.ValidationError({"email": ["Enter your email: you can sign in with it."]})
        password = attrs.get("password", "")
        if not password:
            raise serializers.ValidationError({"password": ["Choose a password."]})
        # Django's rules, including "too similar to your name or email".
        candidate = User(username=attrs["email"], email=attrs["email"],
                         first_name=attrs["first_name"], last_name=attrs["last_name"])
        try:
            password_validation.validate_password(password, user=candidate)
        except Exception as error:  # django.core.exceptions.ValidationError
            raise serializers.ValidationError({"password": list(getattr(error, "messages", [str(error)]))}) from error
        return attrs

    @transaction.atomic
    def create(self, validated_data: dict[str, Any]) -> User:
        patient = Patient.objects.create(
            first_name=validated_data["first_name"], last_name=validated_data["last_name"],
            date_of_birth=validated_data["date_of_birth"], gender=validated_data["gender"],
            phone=validated_data["phone"], email=validated_data["email"],
        )
        if User.objects.filter(username=patient.patient_id).exists():
            raise serializers.ValidationError({"detail": "Sign-up failed. Please try again."})
        user = User(username=patient.patient_id, role=User.Role.PATIENT, email=patient.email,
                    first_name=patient.first_name, last_name=patient.last_name)
        user.set_password(validated_data["password"])
        user.save()
        patient.user = user
        patient.created_by = user  # self-registered: the front desk sees the patient made it themselves
        patient.save(update_fields=["user", "created_by", "updated_at"])
        user.signup_patient = patient  # type: ignore[attr-defined]
        return user
