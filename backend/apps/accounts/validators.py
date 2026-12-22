import re

from django.core.exceptions import ValidationError

PHONE_RE = re.compile(r"^[0-9]{10}$")


def validate_phone(value):
    if not PHONE_RE.match(value or ""):
        raise ValidationError("Phone number must be exactly 10 digits.")
