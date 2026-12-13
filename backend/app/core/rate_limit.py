"""SlowAPI rate limiting with verified JWT/IP keying and Spanish HTTP 429 responses."""

from collections.abc import Callable

from fastapi import HTTPException, Request, status
from fastapi.responses import JSONResponse
from jwt import PyJWKClient
from slowapi import Limiter
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from app.core.config import get_settings
from app.core.security import decode_supabase_jwt, get_jwk_client

_settings = get_settings()
GENERAL_RATE_LIMIT = f"{_settings.rate_limit_per_minute}/minute"
AI_RATE_LIMIT = f"{_settings.ai_rate_limit_per_hour}/hour"

GENERAL_RATE_LIMIT_MESSAGE = (
    "Demasiadas solicitudes. Superaste el límite de 60 solicitudes por minuto. "
    "Esperá un momento e intentá nuevamente."
)
AI_RATE_LIMIT_MESSAGE = (
    "Superaste el límite de análisis con IA (máximo 10 solicitudes por hora). "
    "Intentá nuevamente más tarde."
)


def _resolve_jwk_client(request: Request) -> PyJWKClient | None:
    """Resolve the active PyJWKClient, honoring FastAPI dependency overrides in tests."""
    overrides: dict[object, Callable[[], PyJWKClient | None]] = getattr(
        request.app, "dependency_overrides", {}
    )
    override = overrides.get(get_jwk_client)
    if override is not None:
        return override()
    return get_jwk_client(get_settings())


def _extract_verified_user_id(request: Request) -> str | None:
    """Return cryptographically verified Supabase user_id from Bearer JWT, or None."""
    cached = getattr(request.state, "rate_limit_user_id", None)
    if isinstance(cached, str) and cached:
        return cached
    auth_header = request.headers.get("authorization", "")
    scheme, _, token = auth_header.partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        return None
    try:
        user = decode_supabase_jwt(token.strip(), _resolve_jwk_client(request))
    except HTTPException:
        return None
    request.state.rate_limit_user_id = user.user_id
    return user.user_id


def get_rate_limit_key(request: Request) -> str:
    """Key general endpoints by verified authenticated user_id or client IP address."""
    user_id = _extract_verified_user_id(request)
    if user_id is not None:
        return f"user:{user_id}"
    return f"ip:{get_remote_address(request)}"


def get_authenticated_user_key(request: Request) -> str:
    """Key Gemini AI endpoints strictly by authenticated user_id (fallback to IP)."""
    user_id = _extract_verified_user_id(request)
    if user_id is not None:
        return f"ai-user:{user_id}"
    return f"ai-ip:{get_remote_address(request)}"


def rate_limit_exceeded_handler(request: Request, exc: Exception) -> JSONResponse:
    """Return HTTP 429 with a clear Spanish message when a rate limit is hit."""
    detail = GENERAL_RATE_LIMIT_MESSAGE
    if isinstance(exc, RateLimitExceeded) and exc.limit and exc.limit.error_message:
        detail = str(exc.detail)
    response = JSONResponse(
        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
        content={"detail": detail},
    )
    app_limiter = getattr(request.app.state, "limiter", None)
    view_rate_limit = getattr(request.state, "view_rate_limit", None)
    if app_limiter is not None and view_rate_limit is not None:
        response = app_limiter._inject_headers(response, view_rate_limit)
    return response


limiter = Limiter(
    key_func=get_rate_limit_key,
    application_limits=[GENERAL_RATE_LIMIT],
    key_style="endpoint",
)
