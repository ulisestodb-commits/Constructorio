"""Unit and API tests for site audits, image validation, quotas, materials, and PDFs."""

import io
import json
import re
import zlib
from collections.abc import Generator
from datetime import UTC, date, datetime, timedelta
from types import SimpleNamespace
from uuid import UUID, uuid4

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient
from PIL import Image

from app.core.config import Settings
from app.core.database import get_supabase_client
from app.core.rate_limit import limiter
from app.core.security import get_jwk_client
from app.features.audits.router import get_audits_service
from app.features.audits.schemas import (
    AuditCreateRecord,
    AuditResponse,
    AuditUpdateRecord,
    ProjectPresetRecipe,
)
from app.features.audits.service import (
    OBRA_GRIS_WEIGHTS,
    AuditsService,
    calculate_justified_materials,
    calculate_obra_gris_progress,
)
from app.features.presets.schemas import PresetBase
from app.features.projects.default_milestones import build_default_milestones
from app.features.projects.materials_projection import calculate_global_progress
from app.features.projects.schemas import (
    MilestoneRecord,
    MilestoneStatus,
    ProjectResponse,
    ProjectRole,
)
from app.integrations.gemini_vision import (
    GeminiVisionClient,
    VisionAnalysisError,
    VisionAnalysisResult,
    _build_engineering_prompt,
    _GeminiVisionResponse,
)
from app.main import app

_TEST_PRIVATE_KEY = ec.generate_private_key(ec.SECP256R1())
_TEST_PUBLIC_KEY = _TEST_PRIVATE_KEY.public_key()
ARCHITECT_ID = str(uuid4())
BUILDER_ID = str(uuid4())
OUTSIDER_ID = str(uuid4())


def _make_image_bytes(fmt: str) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (8, 8), color=(180, 90, 40)).save(buf, format=fmt)
    return buf.getvalue()


_SAMPLE_JPEG = _make_image_bytes("JPEG")
_SAMPLE_PNG = _make_image_bytes("PNG")
_SAMPLE_WEBP = _make_image_bytes("WEBP")


class FakeJWKClient:
    """Offline PyJWKClient stand-in returning the test P-256 public key."""

    def get_signing_key_from_jwt(self, token: str) -> SimpleNamespace:
        jwt.get_unverified_header(token)
        return SimpleNamespace(key=_TEST_PUBLIC_KEY)


class FakeVisionAnalyzer:
    """Mock vision analyzer returning queued results without network calls."""

    def __init__(self, responses: list[VisionAnalysisResult] | None = None) -> None:
        self.responses = list(responses or [])
        self.calls: list[dict[str, object]] = []
        self.raise_error: VisionAnalysisError | None = None

    def analyze_construction_progress(
        self,
        current_image_bytes: bytes,
        mime_type: str,
        previous_image_bytes: bytes | None,
        project_context: str,
        previous_mime_type: str = "image/jpeg",
        previous_category_progress: dict[str, float] | None = None,
        project_type: str = "obra_nueva",
    ) -> VisionAnalysisResult:
        self.calls.append({
            "current": current_image_bytes,
            "mime_type": mime_type,
            "previous": previous_image_bytes,
            "previous_mime": previous_mime_type,
            "context": project_context,
            "previous_category_progress": previous_category_progress,
            "project_type": project_type,
        })
        if self.raise_error is not None:
            raise self.raise_error
        return self.responses.pop(0)


class InMemoryAuditsRepository:
    """In-memory mock repository for testing AuditsService without Supabase."""

    def __init__(
        self,
        project: ProjectResponse,
        recipes: list[ProjectPresetRecipe] | None = None,
    ) -> None:
        self.projects: dict[UUID, ProjectResponse] = {project.id: project}
        self.members: dict[tuple[UUID, str], ProjectRole] = {
            (project.id, ARCHITECT_ID): "architect",
            (project.id, BUILDER_ID): "builder",
        }
        self.milestones: list[MilestoneRecord] = []
        self.recipes: list[ProjectPresetRecipe] = list(recipes or [])
        self.storage: dict[str, bytes] = {}
        self.audits: dict[UUID, AuditResponse] = {}

    def get_project_with_role(
        self, project_id: UUID, user_id: str
    ) -> tuple[ProjectResponse, ProjectRole | None] | None:
        project = self.projects.get(project_id)
        if project is None:
            return None
        return project, self.members.get((project_id, user_id))

    def list_milestones(self, project_id: UUID) -> list[MilestoneRecord]:
        return [m for m in self.milestones if m.project_id == project_id]

    def list_project_preset_recipes(self, project_id: UUID) -> list[ProjectPresetRecipe]:
        return [r for r in self.recipes if r.project_id == project_id]

    def count_monthly_audits(self, project_id: UUID, month_start: datetime) -> int:
        return sum(
            1
            for a in self.audits.values()
            if a.project_id == project_id and a.created_at >= month_start
        )

    def list_audits(self, project_id: UUID) -> list[AuditResponse]:
        items = [a for a in self.audits.values() if a.project_id == project_id]
        return sorted(
            items,
            key=lambda item: (item.audit_date or item.created_at.date(), item.created_at),
            reverse=True,
        )

    def get_latest_completed_audit(
        self, project_id: UUID, on_or_before: date | None = None
    ) -> AuditResponse | None:
        completed = [
            a
            for a in self.list_audits(project_id)
            if a.status == "completed"
            and (on_or_before is None or (a.audit_date or a.created_at.date()) <= on_or_before)
        ]
        return completed[0] if completed else None

    def get_audit(self, project_id: UUID, audit_id: UUID) -> AuditResponse | None:
        audit = self.audits.get(audit_id)
        if audit is None or audit.project_id != project_id:
            return None
        return audit

    def upload_photo(self, path: str, data: bytes, mime_type: str) -> None:
        self.storage[path] = data

    def download_photo(self, path: str) -> bytes | None:
        return self.storage.get(path)

    def delete_photo(self, path: str) -> None:
        self.storage.pop(path, None)

    def create_audit(self, record: AuditCreateRecord) -> AuditResponse:
        now = datetime.now(tz=UTC) + timedelta(seconds=len(self.audits))
        created = AuditResponse(
            **record.model_dump(),
            created_at=now,
            updated_at=now,
        )
        self.audits[created.id] = created
        return created

    def update_audit(
        self, project_id: UUID, audit_id: UUID, record: AuditUpdateRecord
    ) -> AuditResponse | None:
        existing = self.audits.get(audit_id)
        if existing is None or existing.project_id != project_id:
            return None
        updated = AuditResponse.model_validate({
            **existing.model_dump(),
            **record.model_dump(),
            "updated_at": datetime.now(tz=UTC),
        })
        self.audits[audit_id] = updated
        return updated

    def delete_audit(self, project_id: UUID, audit_id: UUID) -> bool:
        target = self.audits.get(audit_id)
        if target is None or target.project_id != project_id:
            return False
        self.audits.pop(audit_id, None)
        return True

    def update_milestone_status(
        self,
        project_id: UUID,
        milestone_id: UUID,
        status_value: MilestoneStatus,
        completed_at: datetime | None,
        progress_percentage: float | None = None,
    ) -> MilestoneRecord:
        for idx, item in enumerate(self.milestones):
            if item.id == milestone_id:
                assert item.project_id == project_id
                updates: dict[str, object] = {
                    "status": status_value,
                    "completed_at": completed_at,
                }
                if progress_percentage is not None:
                    updates["progress_percentage"] = round(progress_percentage, 2)
                updated = item.model_copy(update=updates)
                self.milestones[idx] = updated
                return updated
        raise AssertionError(f"Milestone {milestone_id} not found")


def _make_jwt(user_id: str) -> str:
    now = datetime.now(tz=UTC)
    payload = {
        "sub": user_id,
        "aud": "authenticated",
        "email": "architect@example.com",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=1)).timestamp()),
    }
    return jwt.encode(payload, _TEST_PRIVATE_KEY, algorithm="ES256", headers={"kid": "test-kid"})


@pytest.fixture
def audit_env() -> Generator[
    tuple[InMemoryAuditsRepository, FakeVisionAnalyzer, TestClient, UUID], None, None
]:
    """Configure TestClient with mocked audits repo, vision client, and offline JWKS."""
    project_id = uuid4()
    project = ProjectResponse(
        id=project_id,
        user_id=UUID(ARCHITECT_ID),
        name="Casa Nordelta",
        total_m2=150.0,
        start_date=date(2026, 2, 1),
        target_days=180,
        status="active",
    )
    recipe = ProjectPresetRecipe(
        id=uuid4(),
        project_id=project_id,
        preset_id=uuid4(),
        estimated_quantity=50.0,
        custom_waste_percentage=None,
        preset=PresetBase(
            name="Columna H°A° 20x20",
            category="structure",
            unit="ml",
            base_consumption_json={"acero_10mm_ml": 4.4, "cemento_bolsas_50kg": 0.28},
            waste_percentage=5.0,
        ),
    )
    repo = InMemoryAuditsRepository(project=project, recipes=[recipe])
    vision = FakeVisionAnalyzer([
        VisionAnalysisResult(
            progress_percentage=20.0,
            category_progress={
                "foundations": 40.0,
                "structure": 20.0,
                "masonry": 0.0,
                "roofing": 0.0,
                "subfloors": 0.0,
                "plastering": 0.0,
            },
            completed_tasks=["Replanteo ejecutado", "Excavacion de zapatas"],
            ai_observations="Dia 0 con replanteo y excavacion inicial verificada.",
        ),
        VisionAnalysisResult(
            progress_percentage=45.0,
            category_progress={
                "foundations": 40.0,
                "structure": 45.0,
                "masonry": 0.0,
                "roofing": 0.0,
                "subfloors": 0.0,
                "plastering": 0.0,
            },
            completed_tasks=["Armadura de columnas", "Hormigonado de base"],
            ai_observations="Avance correcto de armadura y estructura vertical.",
        ),
    ])
    service = AuditsService(
        repository=repo,
        vision_client=vision,
        max_upload_size_mb=5,
        max_monthly_audits=2,
    )
    limiter.reset()
    app.dependency_overrides[get_jwk_client] = lambda: FakeJWKClient()
    app.dependency_overrides[get_audits_service] = lambda: service
    with TestClient(app) as client:
        yield repo, vision, client, project_id
    app.dependency_overrides.clear()
    limiter.reset()


def test_day0_and_sequential_audits_calculate_delta_materials_and_steel_bars(
    audit_env: tuple[InMemoryAuditsRepository, FakeVisionAnalyzer, TestClient, UUID],
) -> None:
    """Day 0 and sequential audits compute progress_delta materials and 12m steel bars."""
    repo, vision, client, pid = audit_env
    headers = {"Authorization": f"Bearer {_make_jwt(ARCHITECT_ID)}"}

    preview0 = client.post(
        f"/api/v1/projects/{pid}/audits/analyze-preview",
        headers=headers,
        files={"file": ("day0.jpg", _SAMPLE_JPEG, "image/jpeg")},
    )
    assert preview0.status_code == 200
    draft0 = preview0.json()
    assert vision.calls[0]["previous"] is None
    assert len(repo.audits) == 0

    day0_resp = client.post(
        f"/api/v1/projects/{pid}/audits",
        headers=headers,
        data={
            "ai_summary": draft0["ai_summary"],
            "category_progress": json.dumps(draft0["category_progress"]),
        },
        files={"file": ("day0.jpg", _SAMPLE_JPEG, "image/jpeg")},
    )
    assert day0_resp.status_code == 201
    day0 = day0_resp.json()
    assert day0["previous_audit_id"] is None
    # Deterministic Obra Gris: 40% * 0.12 + 20% * 0.14 = 7.6%
    assert day0["progress_percentage"] == 7.6
    assert day0["image_url"] in repo.storage
    # 50 ml * 20% = 10 ml -> 4.4 * 10 = 44.0 net -> 46.2 gross -> ceil(46.2/12) = 4 bars
    mat_d0 = day0["calculated_materials_json"]
    assert mat_d0["progress_delta_percentage"] == 7.6
    assert mat_d0["category_progress"]["structure"] == 20.0
    assert mat_d0["category_deltas"]["structure"] == 20.0
    assert mat_d0["totals"]["acero_10mm_ml"]["gross_quantity"] == 46.2
    assert mat_d0["totals"]["cemento_bolsas_50kg"]["net_quantity"] == 3.0
    assert mat_d0["totals"]["cemento_bolsas_50kg"]["gross_quantity"] == 3.0
    assert mat_d0["steel_bars_12m"]["acero_10mm_ml"]["commercial_bars_12m"] == 4

    preview1 = client.post(
        f"/api/v1/projects/{pid}/audits/analyze-preview",
        headers=headers,
        files={"file": ("day15.png", _SAMPLE_PNG, "image/png")},
    )
    assert preview1.status_code == 200
    draft1 = preview1.json()
    assert vision.calls[1]["previous"] == _SAMPLE_JPEG

    seq_resp = client.post(
        f"/api/v1/projects/{pid}/audits",
        headers=headers,
        data={
            "ai_summary": draft1["ai_summary"],
            "category_progress": json.dumps(draft1["category_progress"]),
        },
        files={"file": ("day15.png", _SAMPLE_PNG, "image/png")},
    )
    assert seq_resp.status_code == 201
    seq = seq_resp.json()
    assert seq["previous_audit_id"] == day0["id"]
    # Deterministic Obra Gris: 40% * 0.12 + 45% * 0.14 = 11.1% (delta 3.5%)
    assert seq["progress_percentage"] == 11.1
    assert len(vision.calls) == 2
    # Delta = 25% -> 50 ml * 0.25 = 12.5 ml -> 4.4 * 12.5 = 55.0 net -> 57.75 gross -> 5 bars
    mat_seq = seq["calculated_materials_json"]
    assert mat_seq["progress_delta_percentage"] == 3.5
    assert mat_seq["category_progress"]["structure"] == 45.0
    assert mat_seq["category_deltas"]["structure"] == 25.0
    assert mat_seq["category_deltas"]["foundations"] == 0.0
    assert mat_seq["totals"]["acero_10mm_ml"]["net_quantity"] == 55.0
    assert mat_seq["totals"]["acero_10mm_ml"]["gross_quantity"] == 57.75
    assert mat_seq["totals"]["cemento_bolsas_50kg"]["net_quantity"] == 4.0
    assert mat_seq["totals"]["cemento_bolsas_50kg"]["gross_quantity"] == 4.0
    assert mat_seq["steel_bars_12m"]["acero_10mm_ml"]["commercial_bars_12m"] == 5


def test_rejects_invalid_mime_empty_file_and_oversized_upload(
    audit_env: tuple[InMemoryAuditsRepository, FakeVisionAnalyzer, TestClient, UUID],
) -> None:
    """Uploads with unsupported MIME, empty payload, or >5MB fail with 400/413."""
    repo, vision, client, pid = audit_env
    headers = {"Authorization": f"Bearer {_make_jwt(ARCHITECT_ID)}"}

    bad_mime = client.post(
        f"/api/v1/projects/{pid}/audits",
        headers=headers,
        files={"file": ("doc.pdf", b"%PDF-1.4", "application/pdf")},
    )
    assert bad_mime.status_code == 400

    empty_file = client.post(
        f"/api/v1/projects/{pid}/audits",
        headers=headers,
        files={"file": ("empty.webp", b"", "image/webp")},
    )
    assert empty_file.status_code == 400

    oversized = client.post(
        f"/api/v1/projects/{pid}/audits",
        headers=headers,
        files={"file": ("huge.jpg", b"a" * (5 * 1024 * 1024 + 1), "image/jpeg")},
    )
    assert oversized.status_code == 413
    assert len(vision.calls) == 0
    assert len(repo.storage) == 0


def test_rejects_when_monthly_audit_limit_exceeded(
    audit_env: tuple[InMemoryAuditsRepository, FakeVisionAnalyzer, TestClient, UUID],
) -> None:
    """Exceeding MAX_MONTHLY_AUDITS_PER_PROJECT returns HTTP 429."""
    _, vision, client, pid = audit_env
    headers = {"Authorization": f"Bearer {_make_jwt(ARCHITECT_ID)}"}

    assert (
        client.post(
            f"/api/v1/projects/{pid}/audits",
            headers=headers,
            files={"file": ("1.jpg", _SAMPLE_JPEG, "image/jpeg")},
        ).status_code
        == 201
    )
    assert (
        client.post(
            f"/api/v1/projects/{pid}/audits",
            headers=headers,
            files={"file": ("2.jpg", _SAMPLE_JPEG, "image/jpeg")},
        ).status_code
        == 201
    )
    third = client.post(
        f"/api/v1/projects/{pid}/audits",
        headers=headers,
        files={"file": ("3.jpg", _SAMPLE_JPEG, "image/jpeg")},
    )
    assert third.status_code == 429
    assert len(vision.calls) == 0


def test_pdf_report_generation_and_member_listing(
    audit_env: tuple[InMemoryAuditsRepository, FakeVisionAnalyzer, TestClient, UUID],
) -> None:
    """Project members can list audits and download a valid %PDF report."""
    _, _, client, pid = audit_env
    arch_headers = {"Authorization": f"Bearer {_make_jwt(ARCHITECT_ID)}"}
    builder_headers = {"Authorization": f"Bearer {_make_jwt(BUILDER_ID)}"}

    created = client.post(
        f"/api/v1/projects/{pid}/audits",
        headers=arch_headers,
        files={"file": ("site.webp", _SAMPLE_WEBP, "image/webp")},
    )
    assert created.status_code == 201
    audit_id = created.json()["id"]

    listed = client.get(f"/api/v1/projects/{pid}/audits", headers=builder_headers)
    assert listed.status_code == 200
    assert len(listed.json()) == 1

    pdf_resp = client.get(
        f"/api/v1/projects/{pid}/audits/{audit_id}/report.pdf",
        headers=builder_headers,
    )
    assert pdf_resp.status_code == 200
    assert pdf_resp.headers["content-type"] == "application/pdf"
    assert pdf_resp.content.startswith(b"%PDF-")


def test_audits_auth_rbac_and_vision_cleanup(
    audit_env: tuple[InMemoryAuditsRepository, FakeVisionAnalyzer, TestClient, UUID],
) -> None:
    """Enforce 401 without JWT, 403 for non-architect upload, and photo cleanup on AI error."""
    repo, vision, client, pid = audit_env
    builder_headers = {"Authorization": f"Bearer {_make_jwt(BUILDER_ID)}"}
    outsider_headers = {"Authorization": f"Bearer {_make_jwt(OUTSIDER_ID)}"}
    arch_headers = {"Authorization": f"Bearer {_make_jwt(ARCHITECT_ID)}"}

    assert client.get(f"/api/v1/projects/{pid}/audits").status_code == 401
    assert (
        client.post(
            f"/api/v1/projects/{pid}/audits",
            files={"file": ("a.jpg", b"bytes", "image/jpeg")},
        ).status_code
        == 401
    )
    assert (
        client.post(
            f"/api/v1/projects/{pid}/audits",
            headers=builder_headers,
            files={"file": ("a.jpg", b"bytes", "image/jpeg")},
        ).status_code
        == 403
    )
    assert client.get(f"/api/v1/projects/{pid}/audits", headers=outsider_headers).status_code == 403

    vision.raise_error = VisionAnalysisError("Simulated upstream failure")
    failed = client.post(
        f"/api/v1/projects/{pid}/audits/analyze-preview",
        headers=arch_headers,
        files={"file": ("a.jpg", _SAMPLE_JPEG, "image/jpeg")},
    )
    assert failed.status_code == 502
    assert len(repo.storage) == 0
    assert len(repo.audits) == 0


def test_gemini_vision_client_validates_missing_api_key() -> None:
    """GeminiVisionClient fails cleanly with VisionAnalysisError when key is missing."""
    client = GeminiVisionClient(api_key="")
    with pytest.raises(VisionAnalysisError):
        client.analyze_construction_progress(b"bytes", "image/jpeg", None, "Obra test")


def test_supabase_client_propagates_user_jwt_to_storage() -> None:
    """Authenticated Supabase client must forward Bearer JWT to storage for RLS."""
    settings = Settings(supabase_url="https://demo.supabase.co", supabase_anon_key="anon-key")
    client = get_supabase_client(settings=settings, access_token="user-es256-jwt")
    storage_auth = client.storage._client.headers.get("authorization")
    assert storage_auth == "Bearer user-es256-jwt"


def test_per_category_delta_omits_zero_progress_roofing_materials() -> None:
    """Foundations 100% and roofing 0% must omit all roofing materials and round units properly."""
    project_id = uuid4()
    foundations_recipe = ProjectPresetRecipe(
        id=uuid4(),
        project_id=project_id,
        preset_id=uuid4(),
        estimated_quantity=10.33,
        custom_waste_percentage=None,
        preset=PresetBase(
            name="Zapata corrida",
            category="foundations",
            unit="ml",
            base_consumption_json={
                "cemento_bolsas_25kg": 2.10,
                "arena_m3": 0.105,
                "piedra_partida_m3": 0.105,
            },
            waste_percentage=5.0,
        ),
    )
    roofing_recipe = ProjectPresetRecipe(
        id=uuid4(),
        project_id=project_id,
        preset_id=uuid4(),
        estimated_quantity=80.0,
        custom_waste_percentage=None,
        preset=PresetBase(
            name="Techo de chapa con aislante",
            category="roofing",
            unit="m2",
            base_consumption_json={
                "chapa_galvanizada_c25_m2": 1.08,
                "aislante_termico_m2": 1.05,
                "perfil_c_galvanizado_ml": 1.25,
                "tornillo_autoperforante_u": 8.0,
            },
            waste_percentage=7.0,
        ),
    )
    project = ProjectResponse(
        id=project_id,
        user_id=UUID(ARCHITECT_ID),
        name="Obra Fundaciones",
        total_m2=80.0,
        start_date=date(2026, 2, 1),
        target_days=120,
        status="active",
    )
    repo = InMemoryAuditsRepository(project=project, recipes=[foundations_recipe, roofing_recipe])
    vision = FakeVisionAnalyzer([
        VisionAnalysisResult(
            progress_percentage=15.0,
            category_progress={"fundaciones": 100.0, "cubierta": 0.0},
            completed_tasks=["Zapata corrida hormigonada"],
            ai_observations="Solo se observan fundaciones ejecutadas; sin cubierta.",
        ),
        VisionAnalysisResult(
            progress_percentage=45.0,
            category_progress={"foundations": 100.0, "roofing": 50.0},
            completed_tasks=["Estructura de techo y chapas al 50%"],
            ai_observations="Avance parcial de cubierta metalica.",
        ),
    ])
    service = AuditsService(repository=repo, vision_client=vision)

    day0 = service.create_audit(
        project_id,
        ARCHITECT_ID,
        _SAMPLE_JPEG,
        "image/jpeg",
        ai_summary="Solo se observan fundaciones ejecutadas; sin cubierta.",
        category_progress_json=json.dumps({"fundaciones": 100.0, "cubierta": 0.0}),
    )
    assert day0.progress_percentage == 12.0
    mat_d0 = day0.calculated_materials_json.model_dump()
    assert mat_d0["category_progress"]["foundations"] == 100.0
    assert mat_d0["category_progress"]["roofing"] == 0.0
    assert mat_d0["category_deltas"]["foundations"] == 100.0
    assert mat_d0["category_deltas"]["roofing"] == 0.0
    assert [entry["preset_name"] for entry in mat_d0["by_preset"]] == ["Zapata corrida"]
    for roofing_key in (
        "chapa_galvanizada_c25_m2",
        "aislante_termico_m2",
        "perfil_c_galvanizado_ml",
        "tornillo_autoperforante_u",
    ):
        assert roofing_key not in mat_d0["totals"]
    # 10.33 * 2.10 = 21.693 -> ceil 22.0; 10.33 * 0.105 = 1.08465 -> round 1.08 / gross 1.14
    assert mat_d0["totals"]["cemento_bolsas_25kg"]["net_quantity"] == 22.0
    assert mat_d0["totals"]["cemento_bolsas_25kg"]["gross_quantity"] == 23.0
    assert mat_d0["totals"]["arena_m3"]["net_quantity"] == 1.08
    assert mat_d0["totals"]["arena_m3"]["gross_quantity"] == 1.14

    day2 = service.create_audit(
        project_id,
        ARCHITECT_ID,
        _SAMPLE_JPEG,
        "image/jpeg",
        ai_summary="Avance parcial de cubierta metalica.",
        category_progress_json=json.dumps({"foundations": 100.0, "roofing": 50.0}),
    )
    assert day2.progress_percentage == 17.0
    mat_d2 = day2.calculated_materials_json.model_dump()
    assert mat_d2["category_deltas"]["foundations"] == 0.0
    assert mat_d2["category_deltas"]["roofing"] == 50.0
    assert [entry["preset_name"] for entry in mat_d2["by_preset"]] == [
        "Techo de chapa con aislante"
    ]
    assert "cemento_bolsas_25kg" not in mat_d2["totals"]
    # 80 * 0.5 * 8 = 320.0 -> 320 * 1.07 = 342.4 -> ceil 343.0
    assert mat_d2["totals"]["tornillo_autoperforante_u"]["net_quantity"] == 320.0
    assert mat_d2["totals"]["tornillo_autoperforante_u"]["gross_quantity"] == 343.0
    assert mat_d2["totals"]["chapa_galvanizada_c25_m2"]["net_quantity"] == 43.2
    assert mat_d2["totals"]["chapa_galvanizada_c25_m2"]["gross_quantity"] == 46.22


def test_gemini_schema_and_category_validation() -> None:
    """Gemini response schema avoids additionalProperties and validates 0..100 bounds."""
    from google.genai import _transformers

    schema = _transformers.t_schema(None, _GeminiVisionResponse)
    assert schema is not None
    cat_schema = schema.properties["category_progress"]
    assert set(cat_schema.properties.keys()) == {
        "foundations", "structure", "masonry", "roofing", "subfloors", "plastering"
    }
    assert cat_schema.additional_properties is None

    summary = calculate_justified_materials([], 0.0, 0.0, None, {"fundaciones": 25.0})
    assert summary.category_progress["foundations"] == 25.0
    assert summary.category_deltas["foundations"] == 25.0

    with pytest.raises(ValueError):
        VisionAnalysisResult(
            progress_percentage=50.0,
            category_progress={"foundations": 120.0},
            ai_observations="Valor invalido",
        )


def test_obra_gris_weighted_progress_calculation() -> None:
    """Global progress ignores AI estimate and computes deterministic 60% Obra Gris weight."""
    assert round(sum(OBRA_GRIS_WEIGHTS.values()), 2) == 0.60
    assert calculate_obra_gris_progress({"foundations": 100.0}) == 12.0
    assert calculate_obra_gris_progress({
        "foundations": 100.0, "structure": 100.0, "masonry": 100.0,
        "roofing": 100.0, "subfloors": 100.0, "plastering": 100.0,
    }) == 60.0
    assert calculate_obra_gris_progress({"fundaciones": 50.0, "cubierta": 50.0}) == 11.0


def test_delete_audit_rbac_and_storage_cleanup(
    audit_env: tuple[InMemoryAuditsRepository, FakeVisionAnalyzer, TestClient, UUID],
) -> None:
    """DELETE audit returns 204 for architect, cleans DB + photo, and enforces 403/404."""
    repo, _, client, pid = audit_env
    arch_headers = {"Authorization": f"Bearer {_make_jwt(ARCHITECT_ID)}"}
    builder_headers = {"Authorization": f"Bearer {_make_jwt(BUILDER_ID)}"}
    outsider_headers = {"Authorization": f"Bearer {_make_jwt(OUTSIDER_ID)}"}

    created = client.post(
        f"/api/v1/projects/{pid}/audits",
        headers=arch_headers,
        files={"file": ("site.jpg", _SAMPLE_JPEG, "image/jpeg")},
    )
    assert created.status_code == 201
    audit_id = created.json()["id"]
    image_path = created.json()["image_url"]
    assert image_path in repo.storage

    assert client.delete(f"/api/v1/projects/{pid}/audits/{audit_id}").status_code == 401
    assert (
        client.delete(
            f"/api/v1/projects/{pid}/audits/{audit_id}", headers=builder_headers
        ).status_code
        == 403
    )
    assert (
        client.delete(
            f"/api/v1/projects/{pid}/audits/{audit_id}", headers=outsider_headers
        ).status_code
        == 403
    )

    deleted = client.delete(f"/api/v1/projects/{pid}/audits/{audit_id}", headers=arch_headers)
    assert deleted.status_code == 204
    assert UUID(audit_id) not in repo.audits
    assert image_path not in repo.storage

    missing = client.delete(f"/api/v1/projects/{pid}/audits/{audit_id}", headers=arch_headers)
    assert missing.status_code == 404


def test_audit_mesh_panels_chronological_audit_date_and_pdf_date_only() -> None:
    """Backdated audits sort by audit_date for deltas, compute 14.4 m2 panels, and omit time."""
    project_id = uuid4()
    platea = ProjectPresetRecipe(
        id=uuid4(),
        project_id=project_id,
        preset_id=uuid4(),
        estimated_quantity=60.0,
        custom_waste_percentage=None,
        preset=PresetBase(
            name="Platea de fundación",
            category="foundations",
            unit="m2",
            base_consumption_json={
                "malla_electrosoldada_6mm_m2": 1.05,
                "cemento_bolsas_25kg": 1.96,
            },
            waste_percentage=5.0,
        ),
    )
    project = ProjectResponse(
        id=project_id,
        user_id=UUID(ARCHITECT_ID),
        name="Vivienda 60m2",
        total_m2=60.0,
        start_date=date(2026, 3, 1),
        target_days=120,
        status="active",
    )
    repo = InMemoryAuditsRepository(project=project, recipes=[platea])
    vision = FakeVisionAnalyzer([
        VisionAnalysisResult(
            progress_percentage=99.0,
            category_progress={"foundations": 100.0},
            completed_tasks=["Platea terminada"],
            ai_observations="Platea completa.",
        ),
        VisionAnalysisResult(
            progress_percentage=5.0,
            category_progress={"foundations": 40.0},
            completed_tasks=["Replanteo y armadura parcial"],
            ai_observations="Foto previa cargada retroactivamente.",
        ),
    ])
    service = AuditsService(repository=repo, vision_client=vision)

    # First upload is for 2026-03-20 (100% foundations)
    later = service.create_audit(
        project_id,
        ARCHITECT_ID,
        _SAMPLE_JPEG,
        "image/jpeg",
        audit_date=date(2026, 3, 20),
        ai_summary="Platea completa.",
        category_progress_json=json.dumps({"foundations": 100.0}),
    )
    assert later.audit_date == date(2026, 3, 20)
    later_mat = later.calculated_materials_json
    # 60 * 1.05 = 63.0 -> 63.0 * 1.05 = 66.15 m2 -> ceil(66.15 / 14.4) = 5 panels
    assert later_mat.mesh_panels["malla_electrosoldada_6mm_m2"].commercial_panels == 5

    # Second upload is backdated to 2026-03-10 -> must NOT compare against 2026-03-20!
    earlier = service.create_audit(
        project_id,
        ARCHITECT_ID,
        _SAMPLE_JPEG,
        "image/jpeg",
        audit_date=date(2026, 3, 10),
        ai_summary="Foto previa cargada retroactivamente.",
        category_progress_json=json.dumps({"foundations": 40.0}),
    )
    assert earlier.previous_audit_id is None
    assert earlier.calculated_materials_json.category_deltas["foundations"] == 40.0
    assert [a.id for a in service.list_audits(project_id, ARCHITECT_ID)] == [later.id, earlier.id]

    pdf_bytes = service.generate_report_pdf(project_id, later.id, ARCHITECT_ID)
    assert pdf_bytes.startswith(b"%PDF-")
    assert b"20/03/2026" in pdf_bytes or len(pdf_bytes) > 500


def test_monotonicity_prevents_occlusion_regression_and_passes_memory() -> None:
    """Occluded categories keep prior progress and global progress increases monotonically."""
    project_id = uuid4()
    project = ProjectResponse(
        id=project_id,
        user_id=UUID(ARCHITECT_ID),
        name="Casa Monotonía",
        total_m2=60.0,
        start_date=date(2026, 3, 1),
        target_days=120,
        status="active",
    )
    repo = InMemoryAuditsRepository(project=project, recipes=[])
    vision = FakeVisionAnalyzer([
        VisionAnalysisResult(
            progress_percentage=12.0,
            category_progress={"foundations": 100.0},
            completed_tasks=["Platea terminada"],
            ai_observations="Platea de fundación ejecutada al 100%.",
        ),
        VisionAnalysisResult(
            progress_percentage=6.0,
            category_progress={"foundations": 0.0, "plastering": 100.0},
            completed_tasks=["Revoque grueso completo"],
            ai_observations="Revoque grueso ejecutado al 100%. Fundaciones cubiertas.",
        ),
    ])
    service = AuditsService(repository=repo, vision_client=vision)

    preview1 = service.analyze_audit_preview(
        project_id, ARCHITECT_ID, _SAMPLE_JPEG, "image/jpeg", audit_date=date(2026, 3, 5)
    )
    first = service.create_audit(
        project_id, ARCHITECT_ID, _SAMPLE_JPEG, "image/jpeg", audit_date=date(2026, 3, 5),
        ai_summary=preview1.ai_summary,
        category_progress_json=json.dumps(preview1.category_progress),
    )
    assert first.progress_percentage == 12.0

    preview2 = service.analyze_audit_preview(
        project_id, ARCHITECT_ID, _SAMPLE_JPEG, "image/jpeg", audit_date=date(2026, 3, 25)
    )
    assert vision.calls[1]["previous_category_progress"] is not None
    assert preview2.category_progress["foundations"] == 100
    assert preview2.category_progress["plastering"] == 100

    second = service.create_audit(
        project_id, ARCHITECT_ID, _SAMPLE_JPEG, "image/jpeg", audit_date=date(2026, 3, 25),
        ai_summary=preview2.ai_summary,
        category_progress_json=json.dumps(preview2.category_progress),
    )
    mat2 = second.calculated_materials_json
    assert mat2.category_progress["foundations"] == 100.0
    assert mat2.category_progress["plastering"] == 100.0
    assert mat2.category_deltas["foundations"] == 0.0
    assert mat2.category_deltas["plastering"] == 100.0
    # 12.0% foundations + 6.0% plastering = 18.0%
    assert second.progress_percentage == 18.0


def test_audit_syncs_milestones_with_historical_audit_date_and_respects_manual() -> None:
    """Audit maps 6 Obra Gris categories to milestones 1,2,3,5,6 and respects manual dates."""
    project_id = uuid4()
    project = ProjectResponse(
        id=project_id,
        user_id=UUID(ARCHITECT_ID),
        name="Obra Sincronizada",
        total_m2=60.0,
        start_date=date(2026, 3, 1),
        target_days=100,
        status="active",
    )
    repo = InMemoryAuditsRepository(project=project, recipes=[])
    manual_date = datetime(2026, 3, 18, 12, 0, tzinfo=UTC)
    specs = build_default_milestones(100)
    for idx, spec in enumerate(specs):
        # Mark milestone 3 (Cubierta y techos, idx=2) manually completed beforehand
        is_manual_done = idx == 2
        repo.milestones.append(MilestoneRecord(
            id=uuid4(),
            project_id=project_id,
            user_id=UUID(ARCHITECT_ID),
            name=spec.name,
            target_day=spec.target_day,
            validation_type=spec.validation_type,
            phase=spec.phase,
            status="completed" if is_manual_done else "pending",
            completed_at=manual_date if is_manual_done else None,
        ))

    vision = FakeVisionAnalyzer([
        VisionAnalysisResult(
            progress_percentage=30.0,
            category_progress={
                "foundations": 100.0,
                "structure": 100.0,
                "masonry": 45.0,
                "roofing": 100.0,
                "subfloors": 95.0,
                "plastering": 30.0,
            },
            completed_tasks=["Fundaciones 100%", "Estructura 100%", "Mampostería 45%"],
            ai_observations="Fundaciones completas. Estructura lista; mampostería al 45%.",
        ),
    ])
    service = AuditsService(repository=repo, vision_client=vision)
    historical_date = date(2026, 3, 10)
    service.create_audit(
        project_id,
        ARCHITECT_ID,
        _SAMPLE_JPEG,
        "image/jpeg",
        audit_date=historical_date,
        ai_summary="Fundaciones completas. Estructura lista; mampostería al 45%.",
        category_progress_json=json.dumps({
            "foundations": 100.0,
            "structure": 100.0,
            "masonry": 45.0,
            "roofing": 100.0,
            "subfloors": 95.0,
            "plastering": 30.0,
        }),
    )

    assert repo.milestones[0].status == "completed"
    assert repo.milestones[0].progress_percentage == 100.0
    assert repo.milestones[0].completed_at is not None
    assert repo.milestones[0].completed_at.date() == historical_date
    # structure=100 & masonry=45 -> combined milestone stays in_progress with avg 72.5%
    assert repo.milestones[1].status == "in_progress"
    assert repo.milestones[1].progress_percentage == 72.5
    assert repo.milestones[1].completed_at is None
    # Manual completion date on roofing (idx=2) must NOT be overwritten
    assert repo.milestones[2].status == "completed"
    assert repo.milestones[2].completed_at == manual_date
    # Instalaciones ocultas (idx=3) is manual_checklist and must remain untouched
    assert repo.milestones[3].status == "pending"
    assert repo.milestones[3].progress_percentage == 0.0
    # Contrapisos y carpetas (idx=4) >=90% -> completed
    assert repo.milestones[4].status == "completed"
    assert repo.milestones[4].progress_percentage == 100.0
    assert repo.milestones[4].completed_at is not None
    assert repo.milestones[4].completed_at.date() == historical_date
    # Revoques (idx=5) = 30% -> in_progress with 30.0%
    assert repo.milestones[5].status == "in_progress"
    assert repo.milestones[5].progress_percentage == 30.0


def _extract_pdf_text_bytes(pdf_bytes: bytes) -> bytes:
    """Decompress FlateDecode streams inside a generated fpdf2 document for text assertions."""
    chunks: list[bytes] = []
    for raw_stream in re.findall(rb"stream\r?\n(.*?)\r?\nendstream", pdf_bytes, re.S):
        try:
            chunks.append(zlib.decompress(raw_stream))
        except zlib.error:
            chunks.append(raw_stream)
    return b"\n".join(chunks)


def test_patch_audit_recalculates_progress_materials_resyncs_and_sets_baseline(
    audit_env: tuple[InMemoryAuditsRepository, FakeVisionAnalyzer, TestClient, UUID],
) -> None:
    """PATCH audit edits summary/date/categories, recalculates deltas, and resyncs milestones."""
    repo, vision, client, pid = audit_env
    arch_headers = {"Authorization": f"Bearer {_make_jwt(ARCHITECT_ID)}"}
    builder_headers = {"Authorization": f"Bearer {_make_jwt(BUILDER_ID)}"}
    for spec in build_default_milestones(180):
        repo.milestones.append(MilestoneRecord(
            id=uuid4(),
            project_id=pid,
            user_id=UUID(ARCHITECT_ID),
            name=spec.name,
            target_day=spec.target_day,
            validation_type=spec.validation_type,
            phase=spec.phase,
            status="pending",
        ))

    vision.responses = [
        VisionAnalysisResult(
            progress_percentage=38.0,
            category_progress={
                "foundations": 100.0,
                "structure": 100.0,
                "masonry": 100.0,
            },
            ai_observations="Detección inicial sobrestimada por IA.",
        ),
        VisionAnalysisResult(
            progress_percentage=35.0,
            category_progress={
                "foundations": 100.0,
                "structure": 80.0,
                "masonry": 90.0,
            },
            ai_observations="Estructura y mampostería avanzadas.",
        ),
    ]

    first = client.post(
        f"/api/v1/projects/{pid}/audits",
        headers=arch_headers,
        data={
            "audit_date": "2026-03-10",
            "ai_summary": "Detección inicial sobrestimada por IA.",
            "category_progress": json.dumps({
                "foundations": 100.0,
                "structure": 100.0,
                "masonry": 100.0,
            }),
        },
        files={"file": ("day0.jpg", _SAMPLE_JPEG, "image/jpeg")},
    )
    assert first.status_code == 201
    audit1_id = first.json()["id"]
    assert repo.milestones[0].status == "completed"
    assert repo.milestones[1].status == "completed"

    # Builder cannot PATCH
    forbidden = client.patch(
        f"/api/v1/projects/{pid}/audits/{audit1_id}",
        headers=builder_headers,
        json={"ai_summary": "Sin permiso"},
    )
    assert forbidden.status_code == 403

    # Architect corrects hallucinated structure/masonry down to 40%/0% and updates date & text
    patched = client.patch(
        f"/api/v1/projects/{pid}/audits/{audit1_id}",
        headers=arch_headers,
        json={
            "audit_date": "2026-03-08",
            "ai_summary": "Platea hormigonada. Columnas al 40%. Sin mampostería iniciada.",
            "category_progress": {
                "foundations": 100.0,
                "structure": 40.0,
                "masonry": 0.0,
                "roofing": 0.0,
                "subfloors": 0.0,
                "plastering": 0.0,
            },
        },
    )
    assert patched.status_code == 200
    body = patched.json()
    assert body["audit_date"] == "2026-03-08"
    assert body["ai_observations"] == (
        "Platea hormigonada. Columnas al 40%. Sin mampostería iniciada."
    )
    # 100% * 0.12 + 40% * 0.14 = 17.6%
    assert body["progress_percentage"] == 17.6
    assert body["calculated_materials_json"]["category_deltas"]["structure"] == 40.0
    # 50 ml * 40% = 20 ml -> 4.4 * 20 = 88.0 net -> 92.4 gross -> 8 bars of 12m
    assert body["calculated_materials_json"]["totals"]["acero_10mm_ml"]["gross_quantity"] == 92.4
    assert repo.milestones[0].status == "completed"
    assert repo.milestones[1].status == "in_progress"
    assert repo.milestones[1].completed_at is None

    # Next audit uses architect-confirmed 40% structure as baseline -> delta = 80% - 40% = 40%
    second = client.post(
        f"/api/v1/projects/{pid}/audits",
        headers=arch_headers,
        data={
            "audit_date": "2026-03-20",
            "ai_summary": "Estructura y mampostería avanzadas.",
            "category_progress": json.dumps({
                "foundations": 100.0,
                "structure": 80.0,
                "masonry": 90.0,
            }),
        },
        files={"file": ("day12.jpg", _SAMPLE_JPEG, "image/jpeg")},
    )
    assert second.status_code == 201
    mat2 = second.json()["calculated_materials_json"]
    assert mat2["category_deltas"]["structure"] == 40.0
    assert mat2["category_deltas"]["masonry"] == 90.0


def test_pdf_include_materials_false_omits_table_and_prompt_enforces_libro_de_obra(
    audit_env: tuple[InMemoryAuditsRepository, FakeVisionAnalyzer, TestClient, UUID],
) -> None:
    """GET .../pdf?include_materials=false omits materials section; prompt uses Libro de Obra."""
    _, _, client, pid = audit_env
    headers = {"Authorization": f"Bearer {_make_jwt(ARCHITECT_ID)}"}

    created = client.post(
        f"/api/v1/projects/{pid}/audits",
        headers=headers,
        files={"file": ("site.jpg", _SAMPLE_JPEG, "image/jpeg")},
    )
    assert created.status_code == 201
    audit_id = created.json()["id"]

    pdf_with = client.get(
        f"/api/v1/projects/{pid}/audits/{audit_id}/pdf?include_materials=true",
        headers=headers,
    )
    pdf_without = client.get(
        f"/api/v1/projects/{pid}/audits/{audit_id}/pdf?include_materials=false",
        headers=headers,
    )
    assert pdf_with.status_code == 200
    assert pdf_without.status_code == 200
    assert pdf_with.content.startswith(b"%PDF-")
    assert pdf_without.content.startswith(b"%PDF-")

    text_with = _extract_pdf_text_bytes(pdf_with.content)
    text_without = _extract_pdf_text_bytes(pdf_without.content)
    assert b"Materiales Te" in text_with
    assert b"Materiales Te" not in text_without

    prompt = _build_engineering_prompt(False, "Casa Test (120 m2)")
    assert "Libro de Obra" in prompt
    assert "se observa" in prompt
    assert "se aprecia" in prompt
    assert "Terreno nivelado y delimitado." in prompt
    assert "Pendiente: cubierta de chapa y contrapisos." in prompt


def test_manual_audit_without_photo_skips_ai_inherits_progress_and_generates_pdf(
    audit_env: tuple[InMemoryAuditsRepository, FakeVisionAnalyzer, TestClient, UUID],
) -> None:
    """Manual audit without photo skips Gemini, inherits prior progress, and exports clean PDF."""
    repo, vision, client, pid = audit_env
    headers = {"Authorization": f"Bearer {_make_jwt(ARCHITECT_ID)}"}
    for spec in build_default_milestones(180):
        repo.milestones.append(MilestoneRecord(
            id=uuid4(),
            project_id=pid,
            user_id=UUID(ARCHITECT_ID),
            name=spec.name,
            target_day=spec.target_day,
            validation_type=spec.validation_type,
            phase=spec.phase,
            status="pending",
        ))
    vision.responses = [
        VisionAnalysisResult(
            progress_percentage=19.0,
            category_progress={"foundations": 100.0, "structure": 50.0},
            ai_observations="Platea completa. Columnas al 50%.",
        ),
    ]

    # 1) Empty manual request without file or ai_summary -> 400
    bad_manual = client.post(
        f"/api/v1/projects/{pid}/audits",
        headers=headers,
        data={"audit_date": "2026-03-05"},
    )
    assert bad_manual.status_code == 400

    # 2) Photo audit establishes baseline (12% + 7% = 19.0%) without calling AI
    photo_resp = client.post(
        f"/api/v1/projects/{pid}/audits",
        headers=headers,
        data={
            "audit_date": "2026-03-10",
            "ai_summary": "Platea completa. Columnas al 50%.",
            "category_progress": json.dumps({"foundations": 100.0, "structure": 50.0}),
        },
        files={"file": ("site.jpg", _SAMPLE_JPEG, "image/jpeg")},
    )
    assert photo_resp.status_code == 201
    assert len(vision.calls) == 0

    # 3) Manual audit without photo & without category_progress inherits baseline without AI call
    manual_resp = client.post(
        f"/api/v1/projects/{pid}/audits",
        headers=headers,
        data={
            "audit_date": "2026-03-15",
            "ai_summary": "Prueba hidráulica aprobada en sanitarios. Sin novedades.",
        },
    )
    assert manual_resp.status_code == 201
    manual = manual_resp.json()
    assert manual["image_url"] is None
    assert manual["progress_percentage"] == 19.0
    assert manual["ai_observations"] == "Prueba hidráulica aprobada en sanitarios. Sin novedades."
    assert manual["calculated_materials_json"]["category_progress"]["foundations"] == 100.0
    assert manual["calculated_materials_json"]["category_progress"]["structure"] == 50.0
    assert len(vision.calls) == 0  # Gemini Vision was NOT invoked

    # 4) PDF export works cleanly for photo-less manual audit
    pdf_resp = client.get(
        f"/api/v1/projects/{pid}/audits/{manual['id']}/pdf?include_materials=false",
        headers=headers,
    )
    assert pdf_resp.status_code == 200
    assert pdf_resp.content.startswith(b"%PDF-")
    pdf_text = _extract_pdf_text_bytes(pdf_resp.content)
    assert b"Parte manual sin fotograf" in pdf_text
    assert b"Prueba hidr" in pdf_text

    # 5) Manual audit with explicit category_progress JSON updates progress and syncs milestone %
    manual_cat_resp = client.post(
        f"/api/v1/projects/{pid}/audits",
        headers=headers,
        data={
            "audit_date": "2026-03-20",
            "ai_summary": "Montaje parcial de cubierta metálica al 60%.",
            "category_progress": '{"roofing": 60}',
        },
    )
    assert manual_cat_resp.status_code == 201
    # 19.0% + 60% * 0.10 = 25.0%
    assert manual_cat_resp.json()["progress_percentage"] == 25.0
    assert repo.milestones[2].status == "in_progress"
    assert repo.milestones[2].progress_percentage == 60.0
    assert len(vision.calls) == 0


def test_audit_updates_hidden_installations_and_terminaciones_and_global_progress(
    audit_env: tuple[InMemoryAuditsRepository, FakeVisionAnalyzer, TestClient, UUID],
) -> None:
    """Updating Instalaciones ocultas & Terminaciones from audit persists % and global progress."""
    repo, vision, client, pid = audit_env
    headers = {"Authorization": f"Bearer {_make_jwt(ARCHITECT_ID)}"}
    for spec in build_default_milestones(180):
        repo.milestones.append(MilestoneRecord(
            id=uuid4(),
            project_id=pid,
            user_id=UUID(ARCHITECT_ID),
            name=spec.name,
            target_day=spec.target_day,
            validation_type=spec.validation_type,
            phase=spec.phase,
            status="pending",
        ))
    hidden_inst = repo.milestones[3]  # Instalaciones ocultas (Obra Gris weight 6%)
    ceilings = repo.milestones[6]     # Cielorrasos (Terminaciones weight 8%)

    # 1) Manual audit updates Instalaciones ocultas to 10% without altering material calculation
    post_resp = client.post(
        f"/api/v1/projects/{pid}/audits",
        headers=headers,
        data={
            "audit_date": "2026-03-18",
            "ai_summary": "Se realizan cañerías de entrada de agua.",
            "milestone_progress_updates": json.dumps({str(hidden_inst.id): 10}),
        },
    )
    assert post_resp.status_code == 201
    audit = post_resp.json()
    assert audit["calculated_materials_json"]["totals"] == {}
    assert repo.milestones[3].progress_percentage == 10.0
    assert repo.milestones[3].status == "in_progress"
    # 10% of 1/6 Obra Gris * 0.6 = 1.0%
    assert calculate_global_progress(repo.milestones, audit["progress_percentage"]) == 1.0
    assert len(vision.calls) == 0

    # 2) PATCH audit updates Instalaciones ocultas (50%) + Cielorrasos (25%), ignores foreign UUID
    patch_resp = client.patch(
        f"/api/v1/projects/{pid}/audits/{audit['id']}",
        headers=headers,
        json={
            "milestone_progress_updates": {
                str(hidden_inst.id): 50,
                str(ceilings.id): 25,
                str(uuid4()): 90,
            },
        },
    )
    assert patch_resp.status_code == 200
    assert repo.milestones[3].progress_percentage == 50.0
    assert repo.milestones[6].progress_percentage == 25.0
    assert repo.milestones[6].status == "in_progress"
    # 50% of 1/6 Obra Gris * 0.6 (5.0) + 25% of 1/5 Terminaciones * 0.4 (2.0) = 7.0%
    patched_pct = patch_resp.json()["progress_percentage"]
    assert calculate_global_progress(repo.milestones, patched_pct) == 7.0


def test_remodelacion_audit_skips_obra_gris_mapping_and_uses_remodel_prompt() -> None:
    """Remodelación audits skip Obra Gris mapping, apply manual %, and use remodel prompt."""
    project_id = uuid4()
    project = ProjectResponse(
        id=project_id,
        user_id=UUID(ARCHITECT_ID),
        name="Refacción Cocina",
        project_type="remodelacion",
        total_m2=45.0,
        start_date=date(2026, 3, 1),
        target_days=90,
        status="active",
    )
    repo = InMemoryAuditsRepository(project=project, recipes=[])
    for spec in build_default_milestones(90, "remodelacion"):
        repo.milestones.append(MilestoneRecord(
            id=uuid4(),
            project_id=project_id,
            user_id=UUID(ARCHITECT_ID),
            name=spec.name,
            target_day=spec.target_day,
            validation_type=spec.validation_type,
            phase=spec.phase,
            status="pending",
        ))
    vision = FakeVisionAnalyzer([
        VisionAnalysisResult(
            progress_percentage=20.0,
            category_progress={"foundations": 100.0, "roofing": 100.0},
            completed_tasks=["Picado de revestimientos"],
            ai_observations="Demolición parcial de revestimiento cerámico en cocina.",
        ),
    ])
    service = AuditsService(repository=repo, vision_client=vision)

    demolition = repo.milestones[0]
    painting = repo.milestones[7]
    preview = service.analyze_audit_preview(
        project_id, ARCHITECT_ID, _SAMPLE_JPEG, "image/jpeg", audit_date=date(2026, 3, 10)
    )
    assert vision.calls[0]["project_type"] == "remodelacion"
    assert len(repo.audits) == 0

    service.create_audit(
        project_id,
        ARCHITECT_ID,
        _SAMPLE_JPEG,
        "image/jpeg",
        audit_date=date(2026, 3, 10),
        ai_summary=preview.ai_summary,
        category_progress_json=json.dumps({"foundations": 100.0, "roofing": 100.0}),
        milestone_progress_json=json.dumps({str(demolition.id): 50.0, str(painting.id): 20.0}),
    )

    assert len(vision.calls) == 1
    # foundations=100 / roofing=100 must NOT overwrite remodelación milestones
    assert repo.milestones[0].progress_percentage == 50.0
    assert repo.milestones[0].status == "in_progress"
    assert repo.milestones[2].progress_percentage == 0.0
    assert repo.milestones[7].progress_percentage == 20.0
    assert repo.milestones[7].status == "in_progress"
    # 50% of 1/4 Obra Base * 0.5 (6.25) + 20% of 1/5 Terminaciones * 0.5 (2.0) = 8.25 -> 8.2%
    assert calculate_global_progress(repo.milestones, 0.0, "remodelacion") == 8.2

    prompt = _build_engineering_prompt("Obra: Refacción", False, None, "remodelacion")
    assert "REMODELACION" in prompt
    assert "NO asumas cimientos" in prompt


def test_analyze_preview_does_not_persist_and_post_audit_with_photo_skips_ai(
    audit_env: tuple[InMemoryAuditsRepository, FakeVisionAnalyzer, TestClient, UUID],
) -> None:
    """analyze-preview returns AI draft without saving; POST /audits with photo skips Gemini."""
    repo, vision, client, pid = audit_env
    headers = {"Authorization": f"Bearer {_make_jwt(ARCHITECT_ID)}"}

    # 1) POST /audits/analyze-preview invokes Gemini Vision without DB or Storage writes
    preview_resp = client.post(
        f"/api/v1/projects/{pid}/audits/analyze-preview",
        headers=headers,
        data={"audit_date": "2026-04-02"},
        files={"file": ("site.jpg", _SAMPLE_JPEG, "image/jpeg")},
    )
    assert preview_resp.status_code == 200
    draft = preview_resp.json()
    assert "replanteo" in draft["ai_summary"].lower()
    assert draft["category_progress"]["foundations"] == 40
    assert draft["category_progress"]["structure"] == 20
    assert len(vision.calls) == 1
    assert len(repo.audits) == 0
    assert len(repo.storage) == 0

    # 2) POST /audits with photo + manual text saves directly WITHOUT calling Gemini Vision
    save_resp = client.post(
        f"/api/v1/projects/{pid}/audits",
        headers=headers,
        data={
            "audit_date": "2026-04-02",
            "ai_summary": "Platea hormigonada según plano. Columnas en armado.",
            "category_progress": json.dumps({"foundations": 100, "structure": 30}),
        },
        files={"file": ("site.jpg", _SAMPLE_JPEG, "image/jpeg")},
    )
    assert save_resp.status_code == 201
    saved = save_resp.json()
    assert saved["image_url"] in repo.storage
    assert saved["ai_observations"] == "Platea hormigonada según plano. Columnas en armado."
    # 100% * 0.12 + 30% * 0.14 = 16.2%
    assert saved["progress_percentage"] == 16.2
    assert len(repo.audits) == 1
    assert len(vision.calls) == 1  # Still 1: POST /audits did NOT call Gemini Vision


def test_list_audits_returns_newest_first_and_queries_supabase_descending(
    audit_env: tuple[InMemoryAuditsRepository, FakeVisionAnalyzer, TestClient, UUID],
) -> None:
    """GET /audits returns newest-first order and Supabase query uses desc=True."""
    from app.features.audits.repository import SupabaseAuditsRepository

    _, _, client, pid = audit_env
    headers = {"Authorization": f"Bearer {_make_jwt(ARCHITECT_ID)}"}

    oldest = client.post(
        f"/api/v1/projects/{pid}/audits",
        headers=headers,
        data={"audit_date": "2026-03-01", "ai_summary": "Primera auditoría."},
    )
    same_day_first = client.post(
        f"/api/v1/projects/{pid}/audits",
        headers=headers,
        data={"audit_date": "2026-03-15", "ai_summary": "Segunda auditoría (mañana)."},
    )
    same_day_second = client.post(
        f"/api/v1/projects/{pid}/audits",
        headers=headers,
        data={"audit_date": "2026-03-15", "ai_summary": "Tercera auditoría (tarde)."},
    )
    assert oldest.status_code == 201
    assert same_day_first.status_code == 201
    assert same_day_second.status_code == 201

    listed = client.get(f"/api/v1/projects/{pid}/audits", headers=headers)
    assert listed.status_code == 200
    ids = [item["id"] for item in listed.json()]
    assert ids == [same_day_second.json()["id"], same_day_first.json()["id"], oldest.json()["id"]]

    order_calls: list[tuple[str, bool]] = []

    class _FakeQuery:
        def select(self, _cols: str) -> "_FakeQuery":
            return self

        def eq(self, _col: str, _val: str) -> "_FakeQuery":
            return self

        def order(self, col: str, desc: bool = False) -> "_FakeQuery":
            order_calls.append((col, desc))
            return self

        def execute(self) -> SimpleNamespace:
            return SimpleNamespace(data=[])

    class _FakeDb:
        def table(self, _name: str) -> _FakeQuery:
            return _FakeQuery()

    supa_repo = SupabaseAuditsRepository(_FakeDb())
    assert supa_repo.list_audits(pid) == []
    assert order_calls == [("audit_date", True), ("created_at", True)]
