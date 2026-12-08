"""Field rules shared by every form and endpoint, so a value means the same thing wherever it is typed.

The frontend mirrors these in `frontend/src/lib/validation.ts`; keep the two in step.

- Mobile numbers are Indian (+91): exactly 10 national digits starting with 6, 7, 8 or 9. Spaces,
  hyphens, dots and brackets are ignored, and one leading +91, 91 or 0 is dropped. They are stored as
  the 10 digits, so the same number typed two ways is the same value (and a duplicate is caught).
- The clinic's phone may be a landline: 10 national digits (STD code + number, or a mobile) starting
  with 2 to 9, stored as digits, keeping a typed trunk 0 ("080 2345 6789" -> "08023456789").
- Personal names: letters in any script with their combining marks (Hindi and Tamil vowel signs),
  separated by single spaces, hyphens, apostrophes or full stops. No digits, emoji or symbols.
- Emails are trimmed and lower-cased.
- Free text has a ceiling (TEXT_MAX for notes and narratives, ADDRESS_MAX for addresses), and lists a
  visit can hold have a count limit (LIST_LIMITS), so one request can't store megabytes.
- ICD-10 codes look like E11, E11.9 or S72.001 (stored in capitals); cities use the name characters.
- New passwords are at most PASSWORD_MAX characters and must differ from the current one.
"""
import re
import unicodedata

from rest_framework import serializers

PHONE_CHARACTERS = re.compile(r"\+?[\d\s().-]+")
MOBILE_MESSAGE = "Enter a 10-digit Indian mobile number starting with 6, 7, 8 or 9."
CLINIC_PHONE_MESSAGE = "Enter a 10-digit number: a mobile, or a landline with its STD code (e.g. 080 2345 6789)."
NAME_SEPARATORS = " .'’-"

TEXT_MAX = 4000  # notes, narratives, advice, examination text
ADDRESS_MAX = 500
SHORT_NOTE_MAX = 1000  # review-of-systems notes
LIST_LIMITS: dict[str, int] = {
    "chief_complaints": 20,
    "diagnoses": 20,
    "complaint_progress": 30,
    "body_map": 30,
    "prescription_items": 30,
    "ros_symptoms": 40,
}
FOLLOW_UP_MAX_DAYS = 365
BOOKING_MAX_DAYS = 365  # staff bookings; the portal allows 60
PASSWORD_MAX = 128
ICD10 = re.compile(r"[A-Z][0-9][0-9A-Z](\.[0-9A-Z]{1,4})?")
ICD10_MESSAGE = "Use an ICD-10 code such as E11 or E11.9, or leave it empty."


def too_many(name: str, label: str) -> str:
    """The message for a list over its limit."""
    return f"Add at most {LIST_LIMITS[name]} {label}."


def icd10_code(value: str) -> str:
    """Optional ICD-10 code, stored in capitals."""
    value = value.strip().upper()
    if value and not ICD10.fullmatch(value):
        raise serializers.ValidationError(ICD10_MESSAGE)
    return value


def national_digits(value: str) -> str | None:
    """The national digits of an Indian number, or None if it has other characters. Drops one
    leading +91 / 91 (when 12 digits) or 0 (when 11 digits)."""
    value = value.strip()
    if not PHONE_CHARACTERS.fullmatch(value):
        return None
    digits = re.sub(r"\D", "", value)
    if len(digits) == 12 and digits.startswith("91"):
        return digits[2:]
    if len(digits) == 11 and digits.startswith("0"):
        return digits[1:]
    return digits


def indian_mobile(value: str, required: bool = True) -> str:
    """The 10 digits of an Indian mobile number; "" when optional and blank."""
    if not value.strip():
        if required:
            raise serializers.ValidationError("Enter a mobile number.")
        return ""
    digits = national_digits(value)
    if digits is None or not re.fullmatch(r"[6-9]\d{9}", digits):
        raise serializers.ValidationError(MOBILE_MESSAGE)
    return digits


def clinic_phone(value: str) -> str:
    """A mobile or a landline with its STD code: 10 national digits starting with 2 to 9. Stored as those
    digits, with the trunk 0 kept when it was typed (landlines are written "080 2345 6789"); "" when blank."""
    if not value.strip():
        return ""
    digits = national_digits(value)
    if digits is None or not re.fullmatch(r"[2-9]\d{9}", digits):
        raise serializers.ValidationError(CLINIC_PHONE_MESSAGE)
    typed_zero = re.sub(r"\D", "", value).startswith("0")
    return f"0{digits}" if typed_zero else digits


def person_name(value: str, label: str, required: bool = True) -> str:
    """A personal name with spaces collapsed; letters (with marks) in any script and ordinary separators."""
    value = " ".join(value.split())
    if not value:
        if required:
            raise serializers.ValidationError(f"Enter the {label}.")
        return ""
    message = f"Use letters for the {label} (spaces, hyphens, apostrophes and full stops are fine)."
    previous_letter = False
    for index, char in enumerate(value):
        category = unicodedata.category(char)
        if category.startswith("L"):
            previous_letter = True
        elif category.startswith("M"):
            if not previous_letter:  # a vowel sign must follow a letter
                raise serializers.ValidationError(message)
        elif char in NAME_SEPARATORS:
            # Between letters, or a full stop closing an initial ("A. K. Rao", "Jr.").
            last = index == len(value) - 1
            if not previous_letter and not (char == " " and value[index - 1] == "."):
                raise serializers.ValidationError(message)
            if last and char != ".":
                raise serializers.ValidationError(message)
            previous_letter = False
        else:
            raise serializers.ValidationError(message)
    if not any(unicodedata.category(char).startswith("L") for char in value):
        raise serializers.ValidationError(message)
    return value


def email_address(value: str) -> str:
    """Trimmed and lower-cased (an email is also a sign-in name, compared without case)."""
    return value.strip().lower()
