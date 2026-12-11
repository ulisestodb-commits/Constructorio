"""Google Gemini Vision integration for construction progress analysis."""

import logging
import os
from collections.abc import Mapping
from typing import Protocol

import httpx
from google import genai
from google.genai import types
from google.genai.errors import APIError
from pydantic import BaseModel, Field, ValidationError, create_model, field_validator

logger = logging.getLogger(__name__)
DEFAULT_GEMINI_MODEL = "gemini-2.5-flash"
PRESET_CATEGORY_KEYS = (
    "foundations", "structure", "masonry", "roofing", "subfloors", "plastering",
)
CATEGORY_ALIASES: dict[str, str] = {
    "fundaciones": "foundations", "estructura": "structure",
    "mamposteria": "masonry", "mampostería": "masonry",
    "cubierta": "roofing", "pisos_base": "subfloors",
    "pisos base": "subfloors", "revoques": "plastering",
}


class VisionAnalysisError(RuntimeError):
    """Raised when Gemini Vision fails to analyze a site photograph."""

def normalize_category_progress(raw: Mapping[str, float]) -> dict[str, float]:
    """Normalize category progress keys to canonical preset categories within 0..100."""
    normalized = {key: 0.0 for key in PRESET_CATEGORY_KEYS}
    for raw_key, raw_val in raw.items():
        cleaned = raw_key.strip().lower()
        key = CATEGORY_ALIASES.get(cleaned, cleaned)
        if key not in normalized:
            raise ValueError(f"Unsupported category_progress key: {raw_key}")
        value = float(raw_val)
        if value < 0.0 or value > 100.0:
            raise ValueError(f"Category progress for '{key}' must be between 0 and 100.")
        normalized[key] = round(value, 2)
    return normalized


class VisionAnalysisResult(BaseModel):
    """Structured civil engineering progress assessment from Gemini Vision."""

    progress_percentage: float = Field(ge=0, le=100)
    category_progress: dict[str, float] = Field(
        default_factory=lambda: {key: 0.0 for key in PRESET_CATEGORY_KEYS}
    )
    completed_tasks: list[str] = Field(default_factory=list)
    ai_observations: str = Field(min_length=1)

    @field_validator("category_progress")
    @classmethod
    def validate_category_progress(cls, value: dict[str, float]) -> dict[str, float]:
        """Validate and normalize category progress percentages."""
        return normalize_category_progress(value)

    def format_summary(self) -> str:
        """Return the dry Spanish site-log summary for the audit."""
        return self.ai_observations.strip()


_GeminiCategoryProgress = create_model(
    "_GeminiCategoryProgress",
    **{key: (float, Field(ge=0, le=100)) for key in PRESET_CATEGORY_KEYS},
)


class _GeminiVisionResponse(BaseModel):
    """Internal Gemini response schema mapped to VisionAnalysisResult."""
    progress_percentage: float = Field(ge=0, le=100)
    category_progress: _GeminiCategoryProgress  # type: ignore[valid-type]
    completed_tasks: list[str] = Field(default_factory=list)
    ai_observations: str = Field(min_length=1)

    def to_result(self) -> VisionAnalysisResult:
        return VisionAnalysisResult(
            progress_percentage=self.progress_percentage,
            category_progress=self.category_progress.model_dump(),  # type: ignore[attr-defined]
            completed_tasks=self.completed_tasks, ai_observations=self.ai_observations,
        )


class VisionAnalyzer(Protocol):
    """Contract for construction site progress vision analyzers."""

    def analyze_construction_progress(
        self, current_image_bytes: bytes, mime_type: str, previous_image_bytes: bytes | None,
        project_context: str, previous_mime_type: str = "image/jpeg",
        previous_category_progress: dict[str, float] | None = None,
    ) -> VisionAnalysisResult: ...


def _format_previous_progress(previous_category_progress: dict[str, float] | None) -> str:
    """Format consolidated previous category progress as prompt context."""
    if not previous_category_progress:
        return ""
    norm = normalize_category_progress(previous_category_progress)
    summary = ", ".join(f"{k}={v:.1f}%" for k, v in norm.items())
    return (
        f"Estado previo consolidado por rubro: {summary}. "
        "MEMORIA DE AVANCE: si una etapa previa quedo tapada por avance posterior "
        "(ej. revoque cubriendo mamposteria/columnas, o muros cubriendo cimientos), "
        "NO bajes su porcentaje; mantene al menos el valor previo y evalua lo nuevo."
    )


def _build_engineering_prompt(
    has_previous_image: bool, project_context: str,
    previous_category_progress: dict[str, float] | None = None,
) -> str:
    """Build the civil engineering prompt in Spanish for Day 0 or delta comparison."""
    mode = (
        "Fotografias cronologicas (ANTERIOR y ACTUAL). Informa el avance acumulado."
        if has_previous_image
        else "Fotografia del DIA 0. Evalua el estado inicial y el avance por rubro."
    )
    categories = (
        "Rubros en `category_progress` (0.0 a 100.0): `foundations` (Fundaciones), "
        "`structure` (Estructura), `masonry` (Mamposteria), `roofing` (Cubierta), "
        "`subfloors` (Pisos base), `plastering` (Revoques). "
        "Sin evidencia visual ni avance previo consolidado, el valor es 0.0."
    )
    tone = (
        "Redacta `ai_observations` como asiento de Libro de Obra: maximo 2 a 3 oraciones cortas, "
        "lenguaje tecnico seco y directo. PROHIBIDO usar descripciones literarias o de paisaje "
        "('terreno baldio con vegetacion herbacea espontanea', 'se observa', 'se aprecia', "
        "'se evidencia', 'parece'). "
        "Ej. Dia 0: 'Terreno nivelado y delimitado. Sin tareas preliminares ni acopio. "
        "Apto para inicio de replanteo y excavacion.' "
        "Ej. Obra avanzada: 'Estructura de H°A° y mamposteria portante completas. "
        "Revoque grueso interior y exterior ejecutado. Pendiente: cubierta de chapa y contrapisos.'"
    )
    parts = [
        f"Obra: {project_context}", mode, _format_previous_progress(previous_category_progress),
        categories, tone, "Responde exclusivamente segun el esquema JSON requerido.",
    ]
    return "\n".join(filter(None, parts))


class GeminiVisionClient:
    """Isolated client encapsulating Google Gemini Vision API calls."""

    def __init__(self, api_key: str, model: str | None = None) -> None:
        self._api_key = api_key.strip()
        resolved = (model or os.getenv("GEMINI_MODEL", DEFAULT_GEMINI_MODEL)).strip()
        self._model = resolved or DEFAULT_GEMINI_MODEL

    def analyze_construction_progress(
        self, current_image_bytes: bytes, mime_type: str, previous_image_bytes: bytes | None,
        project_context: str, previous_mime_type: str = "image/jpeg",
        previous_category_progress: dict[str, float] | None = None,
    ) -> VisionAnalysisResult:
        """Analyze site progress from current photo and optional previous audit context."""
        if not self._api_key:
            raise VisionAnalysisError("Falta configurar GEMINI_API_KEY en el servidor.")
        if not current_image_bytes:
            raise VisionAnalysisError("La imagen enviada está vacía.")
        prompt = _build_engineering_prompt(
            previous_image_bytes is not None, project_context, previous_category_progress
        )
        parts: list[object] = (
            [types.Part.from_bytes(data=previous_image_bytes, mime_type=previous_mime_type)]
            if previous_image_bytes is not None else []
        )
        parts.extend([types.Part.from_bytes(data=current_image_bytes, mime_type=mime_type), prompt])
        cfg = types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=_GeminiVisionResponse, temperature=0.2,
        )
        return self._call_model(parts, cfg)

    def _call_model(
        self, contents: list[object], config: types.GenerateContentConfig
    ) -> VisionAnalysisResult:
        try:
            client = genai.Client(api_key=self._api_key)
            resp = client.models.generate_content(
                model=self._model, contents=contents, config=config  # type: ignore[arg-type]
            )
            if isinstance(resp.parsed, VisionAnalysisResult):
                return resp.parsed
            if isinstance(resp.parsed, _GeminiVisionResponse):
                return resp.parsed.to_result()
            if not resp.text:
                raise VisionAnalysisError("El modelo de IA devolvió una respuesta vacía.")
            return _GeminiVisionResponse.model_validate_json(resp.text).to_result()
        except APIError as exc:
            logger.error("Gemini Vision API error (%s): %s", exc.code, exc.message)
            raise VisionAnalysisError("Error en Gemini Vision. Verificá API key o cuota.") from exc
        except (httpx.HTTPError, TimeoutError) as exc:
            logger.error("Network error calling Gemini Vision: %s", type(exc).__name__)
            raise VisionAnalysisError("Error de red al conectar con Gemini Vision.") from exc
        except (ValidationError, ValueError) as exc:
            logger.error("Invalid structured payload from Gemini Vision: %s", type(exc).__name__)
            raise VisionAnalysisError("Respuesta de Gemini Vision inválida.") from exc
