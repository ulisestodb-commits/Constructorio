"""FastAPI application entry point."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from app.core.config import get_settings
from app.features.audits.router import router as audits_router
from app.features.presets.router import router as presets_router
from app.features.projects.router import router as projects_router


class HealthResponse(BaseModel):
    """Health check response schema."""

    status: str
    service: str
    environment: str


def create_app() -> FastAPI:
    """Build and configure the FastAPI application instance."""
    settings = get_settings()
    application = FastAPI(title=settings.app_name)

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @application.get("/health", response_model=HealthResponse, tags=["health"])
    async def health_check() -> HealthResponse:
        """Return service liveness status."""
        return HealthResponse(
            status="ok",
            service=settings.app_name,
            environment=settings.environment,
        )

    application.include_router(projects_router, prefix=settings.api_v1_prefix)
    application.include_router(presets_router, prefix=settings.api_v1_prefix)
    application.include_router(audits_router, prefix=settings.api_v1_prefix)

    return application


app = create_app()
