"""Authentication and Supabase ES256 JWKS JWT verification."""

import logging
from typing import Annotated
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient
from pydantic import BaseModel

from app.core.config import Settings, get_settings

logger = logging.getLogger(__name__)
bearer_scheme = HTTPBearer(auto_error=False)

_UNAUTHORIZED_HEADERS = {"WWW-Authenticate": "Bearer"}
_ALLOWED_ALGORITHMS = ["ES256"]
_EXPECTED_AUDIENCE = "authenticated"
_JWKS_LIFESPAN_SECONDS = 3600

_jwk_client_singleton: PyJWKClient | None = None
_jwk_client_url: str = ""


class AuthenticatedUser(BaseModel):
    """Represents the authenticated tenant extracted from a Supabase JWT."""

    user_id: str
    email: str | None = None
    access_token: str = ""


def _unauthorized(detail: str) -> HTTPException:
    """Build a consistent 401 HTTPException without leaking internal details."""
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers=_UNAUTHORIZED_HEADERS,
    )


def get_jwk_client(
    settings: Annotated[Settings, Depends(get_settings)],
) -> PyJWKClient | None:
    """Return a module-level cached PyJWKClient singleton for Supabase JWKS."""
    global _jwk_client_singleton, _jwk_client_url
    if not settings.supabase_url:
        return None
    jwks_url = f"{settings.supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json"
    if _jwk_client_singleton is None or _jwk_client_url != jwks_url:
        _jwk_client_singleton = PyJWKClient(
            jwks_url,
            cache_keys=True,
            cache_jwk_set=True,
            lifespan=_JWKS_LIFESPAN_SECONDS,
        )
        _jwk_client_url = jwks_url
    return _jwk_client_singleton


def decode_supabase_jwt(token: str, jwk_client: PyJWKClient | None) -> AuthenticatedUser:
    """Decode and validate a Supabase ES256 JWT using its cached public JWKS."""
    if jwk_client is None:
        logger.error("SUPABASE_URL is not configured for JWKS verification.")
        raise _unauthorized("Invalid or expired authentication token.")

    try:
        signing_key = jwk_client.get_signing_key_from_jwt(token)
        payload = jwt.decode(
            token,
            signing_key.key,
            algorithms=_ALLOWED_ALGORITHMS,
            audience=_EXPECTED_AUDIENCE,
        )
    except jwt.ExpiredSignatureError as exc:
        logger.info("Rejected expired authentication token.")
        raise _unauthorized("Invalid or expired authentication token.") from exc
    except (jwt.PyJWKClientError, jwt.InvalidTokenError) as exc:
        logger.warning("Rejected invalid authentication token.")
        raise _unauthorized("Invalid or expired authentication token.") from exc

    subject = payload.get("sub")
    if not isinstance(subject, str) or not subject:
        raise _unauthorized("Invalid or expired authentication token.")

    try:
        normalized_user_id = str(UUID(subject))
    except ValueError as exc:
        raise _unauthorized("Invalid or expired authentication token.") from exc

    email_claim = payload.get("email")
    email = email_claim if isinstance(email_claim, str) else None
    return AuthenticatedUser(user_id=normalized_user_id, email=email, access_token=token)


async def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
    jwk_client: Annotated[PyJWKClient | None, Depends(get_jwk_client)],
) -> AuthenticatedUser:
    """Validate the Bearer ES256 JWT from Authorization header and return the user."""
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise _unauthorized("Missing authentication credentials.")
    return decode_supabase_jwt(credentials.credentials, jwk_client)
