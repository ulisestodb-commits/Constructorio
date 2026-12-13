"""FastAPI application entry point."""

import logging
import time
from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware

from app.core.config import Settings, get_settings
from app.core.rate_limit import limiter, rate_limit_exceeded_handler
from app.features.audits.router import router as audits_router
from app.features.presets.router import router as presets_router
from app.features.projects.router import router as projects_router
from app.features.reports.router import router as reports_router

logger = logging.getLogger("uvicorn.error")
PRODUCTION_ORIGIN = "https://constructorio.xendar.com.ar"
_DEV_ALLOWED_ORIGINS = (
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    PRODUCTION_ORIGIN,
)


class HealthResponse(BaseModel):
    """Health check response schema."""

    status: str
    service: str
    environment: str


def _resolve_cors_origins(configured: list[str], *, is_production: bool) -> list[str]:
    """Allow only the production frontend origin in production; strip wildcards always."""
    if is_production:
        return [PRODUCTION_ORIGIN]
    merged: list[str] = []
    for origin in [*configured, *_DEV_ALLOWED_ORIGINS]:
        cleaned = origin.strip()
        if cleaned and cleaned != "*" and cleaned not in merged:
            merged.append(cleaned)
    return merged


async def _timing_middleware(
    request: Request, call_next: Callable[[Request], Awaitable[Response]]
) -> Response:
    start = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = (time.perf_counter() - start) * 1000.0
    logger.info(
        "%s %s -> %s (%.1f ms)", request.method, request.url.path, response.status_code, elapsed_ms
    )
    return response


async def _unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled error on %s %s: %s", request.method, request.url.path, exc)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "Error interno del servidor al procesar la solicitud."},
    )


def create_app(settings: Settings | None = None) -> FastAPI:
    """Build and configure the FastAPI application instance."""
    resolved = settings or get_settings()
    is_prod = resolved.is_production
    application = FastAPI(
        title=resolved.app_name,
        docs_url=None if is_prod else "/docs",
        redoc_url=None if is_prod else "/redoc",
        openapi_url=None if is_prod else "/openapi.json",
    )
    application.state.limiter = limiter
    application.middleware("http")(_timing_middleware)
    application.add_exception_handler(RateLimitExceeded, rate_limit_exceeded_handler)
    application.add_exception_handler(Exception, _unhandled_exception_handler)
    application.add_middleware(SlowAPIMiddleware)
    application.add_middleware(
        CORSMiddleware,
        allow_origins=_resolve_cors_origins(resolved.cors_origins, is_production=is_prod),
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @application.get("/health", response_model=HealthResponse, tags=["health"])
    async def health_check() -> HealthResponse:
        """Return service liveness status."""
        return HealthResponse(
            status="ok", service=resolved.app_name, environment=resolved.environment
        )

    application.include_router(projects_router, prefix=resolved.api_v1_prefix)
    application.include_router(presets_router, prefix=resolved.api_v1_prefix)
    application.include_router(audits_router, prefix=resolved.api_v1_prefix)
    application.include_router(reports_router, prefix=resolved.api_v1_prefix)
    return application


app = create_app()
