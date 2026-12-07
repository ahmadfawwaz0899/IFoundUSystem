import re

DEFAULT_COUNTRY_CODE = "60"  # Malaysia


def normalize_phone(raw: str, default_country_code: str = DEFAULT_COUNTRY_CODE) -> str:
    """Turn a typed phone number into WhatsApp format: digits only, with country code.

    "012-345 6789" -> "60123456789", "+60 12 345 6789" -> "60123456789",
    "0060123456789" -> "60123456789".
    """
    digits = re.sub(r"\D", "", raw or "")
    if digits.startswith("00"):
        digits = digits[2:]
    elif digits.startswith("0"):
        digits = default_country_code + digits[1:]
    return digits


def is_valid_phone(digits: str) -> bool:
    """E.164 numbers have at most 15 digits; anything under 8 is not a real mobile number."""
    return digits.isdigit() and 8 <= len(digits) <= 15
