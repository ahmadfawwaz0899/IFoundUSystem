import time
import uuid

import jwt
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.auth import verify_token
from app.config import get_settings
from app.main import app


def make_token(sub: str | None = None, aud: str = "authenticated", exp_offset: int = 3600, secret: str | None = None):
    payload = {"sub": sub or str(uuid.uuid4()), "aud": aud, "exp": int(time.time()) + exp_offset}
    return jwt.encode(payload, secret or get_settings().supabase_jwt_secret, algorithm="HS256")


def test_valid_token():
    sub = str(uuid.uuid4())
    assert verify_token(make_token(sub))["sub"] == sub


@pytest.mark.parametrize(
    "token_kwargs",
    [
        {"aud": "anon"},
        {"exp_offset": -10},
        {"secret": "wrong-secret-wrong-secret-wrong-secret"},
    ],
)
def test_invalid_tokens_rejected(token_kwargs):
    with pytest.raises(HTTPException) as exc:
        verify_token(make_token(**token_kwargs))
    assert exc.value.status_code == 401


def test_garbage_token_rejected():
    with pytest.raises(HTTPException):
        verify_token("not-a-jwt")


def test_health_and_auth_required():
    client = TestClient(app)
    assert client.get("/health").json()["status"] == "ok"
    for path in ("/me", "/items", "/claims/incoming"):
        assert client.get(path).status_code == 401
