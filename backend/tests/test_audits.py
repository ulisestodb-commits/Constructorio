"""Unit and API tests for site audits, image validation, quotas, materials, and PDFs."""

from collections.abc import Generator
from datetime import UTC, date, datetime, timedelta
from types import SimpleNamespace
from uuid import UUID, uuid4

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient

from app.core.security import get_jwk_client
from app.features.audits.router import get_audits_service
from app.features.audits.schemas import (
    AuditCreateRecord,
    AuditResponse,
    ProjectPresetRecipe,
)
from app.features.audits.service import AuditsService
from app.features.presets.schemas import PresetBase
from app.features.projects.schemas import MilestoneRecord, ProjectResponse, ProjectRole
from app.integrations.gemini_vision import (
    GeminiVisionClient,
    VisionAnalysisError,
    VisionAnalysisResult,
)
from app.main import app

_TEST_PRIVATE_KEY = ec.generate_private_key(ec.SECP256R1())
_TEST_PUBLIC_KEY = _TEST_PRIVATE_KEY.public_key()
ARCHITECT_ID = str(uuid4())
BUILDER_ID = str(uuid4())
OUTSIDER_ID = str(uuid4())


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
    ) -> VisionAnalysisResult:
        self.calls.append({
            "current": current_image_bytes,
            "mime_type": mime_type,
            "previous": previous_image_bytes,
            "previous_mime": previous_mime_type,
            "context": project_context,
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

    def get_project(self, project_id: UUID) -> ProjectResponse | None:
        return self.projects.get(project_id)

    def get_member_role(self, project_id: UUID, user_id: str) -> ProjectRole | None:
        return self.members.get((project_id, user_id))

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
        return sorted(items, key=lambda item: item.created_at)

    def get_latest_completed_audit(self, project_id: UUID) -> AuditResponse | None:
        completed = [
            a
            for a in self.list_audits(project_id)
            if a.status == "completed"
        ]
        return completed[-1] if completed else None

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
            completed_tasks=["Replanteo ejecutado", "Excavacion de zapatas"],
            ai_observations="Dia 0 con replanteo y excavacion inicial verificada.",
        ),
        VisionAnalysisResult(
            progress_percentage=45.0,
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
    app.dependency_overrides[get_jwk_client] = lambda: FakeJWKClient()
    app.dependency_overrides[get_audits_service] = lambda: service
    with TestClient(app) as client:
        yield repo, vision, client, project_id
    app.dependency_overrides.clear()


def test_day0_and_sequential_audits_calculate_delta_materials_and_steel_bars(
    audit_env: tuple[InMemoryAuditsRepository, FakeVisionAnalyzer, TestClient, UUID],
) -> None:
    """Day 0 and sequential audits compute progress_delta materials and 12m steel bars."""
    repo, vision, client, pid = audit_env
    headers = {"Authorization": f"Bearer {_make_jwt(ARCHITECT_ID)}"}

    day0_resp = client.post(
        f"/api/v1/projects/{pid}/audits",
        headers=headers,
        files={"file": ("day0.jpg", b"jpeg-day0-bytes", "image/jpeg")},
    )
    assert day0_resp.status_code == 201
    day0 = day0_resp.json()
    assert day0["previous_audit_id"] is None
    assert day0["progress_percentage"] == 20.0
    assert vision.calls[0]["previous"] is None
    assert day0["image_url"] in repo.storage
    # 50 ml * 20% = 10 ml -> 4.4 * 10 = 44.0 net -> 46.2 gross -> ceil(46.2/12) = 4 bars
    mat_d0 = day0["calculated_materials_json"]
    assert mat_d0["progress_delta_percentage"] == 20.0
    assert mat_d0["totals"]["acero_10mm_ml"]["gross_quantity"] == 46.2
    assert mat_d0["steel_bars_12m"]["acero_10mm_ml"]["commercial_bars_12m"] == 4

    seq_resp = client.post(
        f"/api/v1/projects/{pid}/audits",
        headers=headers,
        files={"file": ("day15.png", b"png-day15-bytes", "image/png")},
    )
    assert seq_resp.status_code == 201
    seq = seq_resp.json()
    assert seq["previous_audit_id"] == day0["id"]
    assert seq["progress_percentage"] == 45.0
    assert vision.calls[1]["previous"] == b"jpeg-day0-bytes"
    # Delta = 25% -> 50 ml * 0.25 = 12.5 ml -> 4.4 * 12.5 = 55.0 net -> 57.75 gross -> 5 bars
    mat_seq = seq["calculated_materials_json"]
    assert mat_seq["progress_delta_percentage"] == 25.0
    assert mat_seq["totals"]["acero_10mm_ml"]["net_quantity"] == 55.0
    assert mat_seq["totals"]["acero_10mm_ml"]["gross_quantity"] == 57.75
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
            files={"file": ("1.jpg", b"img1", "image/jpeg")},
        ).status_code
        == 201
    )
    assert (
        client.post(
            f"/api/v1/projects/{pid}/audits",
            headers=headers,
            files={"file": ("2.jpg", b"img2", "image/jpeg")},
        ).status_code
        == 201
    )
    third = client.post(
        f"/api/v1/projects/{pid}/audits",
        headers=headers,
        files={"file": ("3.jpg", b"img3", "image/jpeg")},
    )
    assert third.status_code == 429
    assert len(vision.calls) == 2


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
        files={"file": ("site.webp", b"webp-bytes", "image/webp")},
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
        f"/api/v1/projects/{pid}/audits",
        headers=arch_headers,
        files={"file": ("a.jpg", b"bytes", "image/jpeg")},
    )
    assert failed.status_code == 502
    assert len(repo.storage) == 0


def test_gemini_vision_client_validates_missing_api_key() -> None:
    """GeminiVisionClient fails cleanly with VisionAnalysisError when key is missing."""
    client = GeminiVisionClient(api_key="")
    with pytest.raises(VisionAnalysisError):
        client.analyze_construction_progress(b"bytes", "image/jpeg", None, "Obra test")
