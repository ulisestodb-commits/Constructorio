"""Google Gemini Vision integration for construction progress analysis."""

import logging
import os
from typing import Protocol

import httpx
from google import genai
from google.genai import types
from google.genai.errors import APIError
from pydantic import BaseModel, Field, ValidationError

logger = logging.getLogger(__name__)
DEFAULT_GEMINI_MODEL = "gemini-2.5-flash"


class VisionAnalysisError(RuntimeError):
    """Raised when Gemini Vision fails to analyze a site photograph."""


class VisionAnalysisResult(BaseModel):
    """Structured civil engineering progress assessment from Gemini Vision."""

    progress_percentage: float = Field(ge=0, le=100)
    completed_tasks: list[str] = Field(default_factory=list)
    ai_observations: str = Field(min_length=1)

    def format_summary(self) -> str:
        """Format observations and detected tasks into a Spanish technical summary."""
        if not self.completed_tasks:
            return self.ai_observations
        tasks = "\n".join(f"- {task}" for task in self.completed_tasks)
        return f"{self.ai_observations}\n\nTareas detectadas:\n{tasks}"


class VisionAnalyzer(Protocol):
    """Contract for construction site progress vision analyzers."""

    def analyze_construction_progress(
        self,
        current_image_bytes: bytes,
        mime_type: str,
        previous_image_bytes: bytes | None,
        project_context: str,
        previous_mime_type: str = "image/jpeg",
    ) -> VisionAnalysisResult: ...


def _build_engineering_prompt(has_previous_image: bool, project_context: str) -> str:
    """Build the civil engineering prompt in Spanish for Day 0 or delta comparison."""
    if not has_previous_image:
        mode_instruction = (
            "Esta fotografia corresponde al DIA 0 (estado inicial de la obra). "
            "Evalua el estado de partida del terreno o construccion existente, "
            "identifica si hay tareas preliminares ya ejecutadas (limpieza, replanteo, "
            "excavaciones o fundaciones) y estima el porcentaje de avance fisico global inicial."
        )
    else:
        mode_instruction = (
            "Se adjuntan dos fotografias en orden cronologico: primero la auditoria ANTERIOR "
            "y luego la auditoria ACTUAL. Compara ambos estados para identificar con rigor "
            "que tareas constructivas se ejecutaron en el intervalo y actualiza el porcentaje "
            "de avance fisico global acumulado de la obra."
        )
    return (
        "Actua como un Director de Obra e Ingeniero Civil senior especialista en "
        "construccion tradicional argentina.\n"
        f"Contexto de la obra: {project_context}\n"
        f"{mode_instruction}\n"
        "Responde exclusivamente segun el esquema JSON requerido, redactando "
        "`completed_tasks` y `ai_observations` en español tecnico claro y conciso."
    )


def _build_contents(
    current_bytes: bytes,
    mime_type: str,
    previous_bytes: bytes | None,
    previous_mime: str,
    project_context: str,
) -> list[object]:
    """Assemble multimodal image parts and prompt for Gemini."""
    parts: list[object] = []
    if previous_bytes is not None:
        parts.append(types.Part.from_bytes(data=previous_bytes, mime_type=previous_mime))
    parts.append(types.Part.from_bytes(data=current_bytes, mime_type=mime_type))
    parts.append(_build_engineering_prompt(previous_bytes is not None, project_context))
    return parts


class GeminiVisionClient:
    """Isolated client encapsulating Google Gemini Vision API calls."""

    def __init__(self, api_key: str, model: str | None = None) -> None:
        self._api_key = api_key.strip()
        resolved_model = (model or os.getenv("GEMINI_MODEL", DEFAULT_GEMINI_MODEL)).strip()
        self._model = resolved_model or DEFAULT_GEMINI_MODEL

    def analyze_construction_progress(
        self,
        current_image_bytes: bytes,
        mime_type: str,
        previous_image_bytes: bytes | None,
        project_context: str,
        previous_mime_type: str = "image/jpeg",
    ) -> VisionAnalysisResult:
        """Analyze site progress from current photo and optional previous audit photo."""
        if not self._api_key:
            raise VisionAnalysisError("Gemini API key is not configured.")
        if not current_image_bytes:
            raise VisionAnalysisError("Current image payload is empty.")

        contents = _build_contents(
            current_image_bytes, mime_type, previous_image_bytes,
            previous_mime_type, project_context,
        )
        config = types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=VisionAnalysisResult,
            temperature=0.2,
        )
        return self._call_model(contents, config)

    def _call_model(
        self, contents: list[object], config: types.GenerateContentConfig
    ) -> VisionAnalysisResult:
        try:
            client = genai.Client(api_key=self._api_key)
            response = client.models.generate_content(
                model=self._model, contents=contents, config=config  # type: ignore[arg-type]
            )
            if isinstance(response.parsed, VisionAnalysisResult):
                return response.parsed
            if not response.text:
                raise VisionAnalysisError("Gemini Vision returned an empty response.")
            return VisionAnalysisResult.model_validate_json(response.text)
        except APIError as exc:
            logger.error("Gemini Vision API error (%s): %s", exc.code, exc.message)
            raise VisionAnalysisError("External AI vision service returned an error.") from exc
        except (httpx.HTTPError, TimeoutError) as exc:
            logger.error("Network error calling Gemini Vision: %s", type(exc).__name__)
            raise VisionAnalysisError("Network error while contacting AI vision service.") from exc
        except (ValidationError, ValueError) as exc:
            logger.error("Invalid structured payload from Gemini Vision: %s", type(exc).__name__)
            raise VisionAnalysisError("AI vision response did not match expected schema.") from exc
