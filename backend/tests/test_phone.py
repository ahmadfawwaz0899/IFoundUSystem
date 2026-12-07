import pytest

from app.utils.phone import is_valid_phone, normalize_phone


@pytest.mark.parametrize(
    "raw, expected",
    [
        ("012-345 6789", "60123456789"),
        ("+60 12 345 6789", "60123456789"),
        ("60123456789", "60123456789"),
        ("0060123456789", "60123456789"),
        ("", ""),
    ],
)
def test_normalize_phone(raw, expected):
    assert normalize_phone(raw) == expected


def test_is_valid_phone():
    assert is_valid_phone("60123456789")
    assert not is_valid_phone("123")
    assert not is_valid_phone("1" * 16)
    assert not is_valid_phone("")
