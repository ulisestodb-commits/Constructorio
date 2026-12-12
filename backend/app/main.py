"""FastAPI application entry point."""

import logging
import time
from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from app.core.config import get_settings
from app.features.audits.router import router as audits_router
from app.features.presets.router import router as presets_router
from app.features.projects.router import router as projects_router
from app.features.reports.router import router as reports_router

logger = logging.getLogger("uvicorn.error")
_DEFAULT_ALLOWED_ORIGINS = (
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "https://constructorio.xendar.com.ar",
)


class HealthResponse(BaseModel):
    """Health check response schema."""

    status: str
    service: str
    environment: str


def _resolve_cors_origins(configured: list[str]) -> list[str]:
    """Ensure production and local Next.js origins are always permitted alongside env origins."""
    merged = list(configured)
    for origin in _DEFAULT_ALLOWED_ORIGINS:
        if origin not in merged:
            merged.append(origin)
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


def create_app() -> FastAPI:
    """Build and configure the FastAPI application instance."""
    settings = get_settings()
    application = FastAPI(title=settings.app_name)
    application.middleware("http")(_timing_middleware)
    application.add_exception_handler(Exception, _unhandled_exception_handler)
    application.add_middleware(
        CORSMiddleware,
        allow_origins=_resolve_cors_origins(settings.cors_origins),
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @application.get("/health", response_model=HealthResponse, tags=["health"])
    async def health_check() -> HealthResponse:
        """Return service liveness status."""
        return HealthResponse(
            status="ok", service=settings.app_name, environment=settings.environment
        )

    application.include_router(projects_router, prefix=settings.api_v1_prefix)
    application.include_router(presets_router, prefix=settings.api_v1_prefix)
    application.include_router(audits_router, prefix=settings.api_v1_prefix)
    application.include_router(reports_router, prefix=settings.api_v1_prefix)
    return application


app = create_app()
