"""Login check: verifies the Supabase access token sent by the frontend.

Every protected endpoint depends on `get_current_user`, which:
1. reads the `Authorization: Bearer <token>` header,
2. verifies the token's signature and audience,
3. returns the user's profile row (creating it if the signup trigger has not).
"""

import uuid
from functools import lru_cache
from typing import Any

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.models import Profile
from app.utils.phone import normalize_phone

bearer_scheme = HTTPBearer(auto_error=False)


def _unauthorized(detail: str = "Not authenticated") -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


@lru_cache
def _jwks_client() -> jwt.PyJWKClient:
    settings = get_settings()
    if not settings.supabase_url:
        raise RuntimeError("SUPABASE_URL is not set")
    return jwt.PyJWKClient(f"{settings.supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json")


def verify_token(token: str) -> dict[str, Any]:
    """Return the token's claims, or raise 401.

    Supports both Supabase signing methods:
    - legacy HS256 shared secret (SUPABASE_JWT_SECRET), and
    - newer asymmetric signing keys (ES256/RS256), checked against the project's JWKS.
    """
    settings = get_settings()
    try:
        alg = jwt.get_unverified_header(token).get("alg")
        if alg == "HS256":
            if not settings.supabase_jwt_secret:
                raise _unauthorized("Server is not configured for HS256 tokens")
            key: Any = settings.supabase_jwt_secret
            algorithms = ["HS256"]
        else:
            key = _jwks_client().get_signing_key_from_jwt(token).key
            algorithms = ["ES256", "RS256"]
        claims = jwt.decode(token, key, algorithms=algorithms, audience=settings.jwt_audience)
    except HTTPException:
        raise
    except jwt.ExpiredSignatureError:
        raise _unauthorized("Token expired")
    except (jwt.PyJWTError, RuntimeError):
        raise _unauthorized("Invalid token")

    if not claims.get("sub"):
        raise _unauthorized("Invalid token")
    return claims


def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> Profile:
    if creds is None or creds.scheme.lower() != "bearer":
        raise _unauthorized()
    claims = verify_token(creds.credentials)

    try:
        user_id = uuid.UUID(claims["sub"])
    except ValueError:
        raise _unauthorized("Invalid token")

    profile = db.get(Profile, user_id)
    if profile is None:
        # Fallback if the signup trigger did not create the profile.
        meta = claims.get("user_metadata") or {}
        profile = Profile(
            id=user_id,
            email=claims.get("email") or "",
            full_name=meta.get("full_name") or "",
            phone_whatsapp=normalize_phone(meta.get("phone_whatsapp") or ""),
        )
        db.add(profile)
        db.commit()
    return profile
