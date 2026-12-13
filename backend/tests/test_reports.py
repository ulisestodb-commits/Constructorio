"""Tests for consolidated project report-data endpoint and WebP-to-JPEG transcoding."""

import base64
import io
from collections.abc import Generator
from datetime import UTC, date, datetime, timedelta
from types import SimpleNamespace
from uuid import UUID, uuid4

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient
from PIL import Image

from app.core.rate_limit import limiter
from app.core.security import get_jwk_client
from app.features.audits.schemas import AuditMaterialsSummary, AuditResponse
from app.features.presets.schemas import PresetResponse
from app.features.projects.default_milestones import build_default_milestones
from app.features.projects.schemas import (
    MilestoneRecord,
    ProjectPresetResponse,
    ProjectResponse,
)
from app.features.reports.router import get_reports_service
from app.features.reports.service import ReportsService
from app.integrations.image_encoder import encode_image_bytes_to_jpeg_data_url
from app.main import app
from tests.test_audits import InMemoryAuditsRepository
from tests.test_projects import InMemoryProjectsRepository

_TEST_PRIVATE_KEY = ec.generate_private_key(ec.SECP256R1())
_TEST_PUBLIC_KEY = _TEST_PRIVATE_KEY.public_key()
ARCHITECT_ID = str(uuid4())
OUTSIDER_ID = str(uuid4())


class _FakeJWKClient:
    def get_signing_key_from_jwt(self, token: str) -> SimpleNamespace:
        jwt.get_unverified_header(token)
        return SimpleNamespace(key=_TEST_PUBLIC_KEY)


def _make_jwt(user_id: str) -> str:
    now = datetime.now(tz=UTC)
    payload = {
        "sub": user_id,
        "aud": "authenticated",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=1)).timestamp()),
    }
    return jwt.encode(payload, _TEST_PRIVATE_KEY, algorithm="ES256", headers={"kid": "test-kid"})


def _make_webp_bytes() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (64, 48), color=(194, 65, 12)).save(buf, format="WEBP")
    return buf.getvalue()


@pytest.fixture
def report_client() -> Generator[
    tuple[InMemoryProjectsRepository, InMemoryAuditsRepository, TestClient, UUID], None, None
]:
    project_id = uuid4()
    project = ProjectResponse(
        id=project_id,
        user_id=UUID(ARCHITECT_ID),
        name="Casa Terracota",
        project_type="obra_nueva",
        total_m2=120.0,
        start_date=date(2026, 1, 1),
        target_days=100,
        status="active",
    )
    preset = PresetResponse(
        id=uuid4(),
        user_id=None,
        name="Platea",
        category="foundations",
        unit="m2",
        base_consumption_json={"arena_m3": 0.1, "cemento_bolsas_25kg": 2.0},
        waste_percentage=5.0,
        is_default=True,
    )
    proj_repo = InMemoryProjectsRepository(presets=[preset])
    proj_repo.projects[project_id] = project
    proj_repo.members[(project_id, ARCHITECT_ID)] = "architect"
    for spec in build_default_milestones(100, "obra_nueva"):
        is_grey = spec.phase == "obra_gris"
        m = MilestoneRecord(
            id=uuid4(),
            project_id=project_id,
            user_id=UUID(ARCHITECT_ID),
            name=spec.name,
            target_day=spec.target_day,
            validation_type=spec.validation_type,
            phase=spec.phase,
            status="completed" if is_grey else "in_progress",
            progress_percentage=100.0 if is_grey else 50.0,
            completed_at=datetime(2026, 2, 10, 12, 0, tzinfo=UTC) if is_grey else None,
        )
        proj_repo.milestones[m.id] = m
    pp = ProjectPresetResponse(
        id=uuid4(),
        project_id=project_id,
        preset_id=preset.id,
        estimated_quantity=100.0,
        custom_waste_percentage=None,
        preset_name=preset.name,
        preset_category=preset.category,
        preset_unit=preset.unit,
        effective_waste_percentage=5.0,
        calculated_materials=None,
    )
    proj_repo.project_presets[pp.id] = pp
    # Attach computed materials via existing helper
    from app.features.projects.materials_projection import build_preset_calculation
    proj_repo.project_presets[pp.id] = pp.model_copy(
        update={"calculated_materials": build_preset_calculation(preset, 100.0, None)}
    )

    audits_repo = InMemoryAuditsRepository(project=project, recipes=[])
    audits_repo.members[(project_id, ARCHITECT_ID)] = "architect"
    older = AuditResponse(
        id=uuid4(),
        project_id=project_id,
        user_id=UUID(ARCHITECT_ID),
        image_url=None,
        progress_percentage=12.0,
        ai_observations="Replanteo y excavación inicial.",
        calculated_materials_json=AuditMaterialsSummary(),
        audit_date=date(2026, 1, 15),
        status="completed",
        created_at=datetime(2026, 1, 15, 10, 0, tzinfo=UTC),
    )
    photo_path = f"{project_id}/latest.webp"
    audits_repo.storage[photo_path] = _make_webp_bytes()
    newer = AuditResponse(
        id=uuid4(),
        project_id=project_id,
        user_id=UUID(ARCHITECT_ID),
        image_url=photo_path,
        progress_percentage=60.0,
        ai_observations="Obra gris completa. Terminaciones al 50%.",
        calculated_materials_json=AuditMaterialsSummary(),
        audit_date=date(2026, 3, 1),
        status="completed",
        created_at=datetime(2026, 3, 1, 15, 0, tzinfo=UTC),
    )
    audits_repo.audits[older.id] = older
    audits_repo.audits[newer.id] = newer

    service = ReportsService(projects_repository=proj_repo, audits_repository=audits_repo)
    limiter.reset()
    app.dependency_overrides[get_jwk_client] = lambda: _FakeJWKClient()
    app.dependency_overrides[get_reports_service] = lambda: service
    with TestClient(app) as client:
        yield proj_repo, audits_repo, client, project_id
    app.dependency_overrides.clear()
    limiter.reset()


def test_report_data_returns_real_progress_above_60_newest_first_audits_and_jpeg_data_url(
    report_client: tuple[
        InMemoryProjectsRepository, InMemoryAuditsRepository, TestClient, UUID
    ],
) -> None:
    """GET /report-data returns real Obra Gris + Terminaciones %, materials, and JPEG photos."""
    _, _, client, pid = report_client
    arch_headers = {"Authorization": f"Bearer {_make_jwt(ARCHITECT_ID)}"}
    outsider_headers = {"Authorization": f"Bearer {_make_jwt(OUTSIDER_ID)}"}

    assert client.get(f"/api/v1/projects/{pid}/report-data").status_code == 401
    assert (
        client.get(f"/api/v1/projects/{pid}/report-data", headers=outsider_headers).status_code
        == 403
    )

    resp = client.get(
        f"/api/v1/projects/{pid}/report-data?reference_date=2026-03-02", headers=arch_headers
    )
    assert resp.status_code == 200
    body = resp.json()
    # 100% Obra Gris * 0.6 + 50% Terminaciones * 0.4 = 80.0% (NOT stuck at 60%!)
    assert body["global_progress_percentage"] == 80.0
    assert body["obra_gris_pct"] == 100.0
    assert body["terminaciones_pct"] == 50.0
    assert len(body["milestones"]) == 11
    assert body["projected_materials"]["totals"]["arena_m3"]["consumed_quantity"] == 10.5
    assert body["projected_materials"]["totals"]["arena_m3"]["commercial_presentation"] == (
        "11 bolsones (1 m³)"
    )

    # Audits ordered newest first (Historia Clínica)
    audits = body["audits"]
    assert len(audits) == 2
    assert audits[0]["audit_date"] == "2026-03-01"
    assert audits[0]["has_photo"] is True
    assert audits[0]["image_data_url"].startswith("data:image/jpeg;base64,")
    decoded = base64.b64decode(audits[0]["image_data_url"].split(",", 1)[1])
    with Image.open(io.BytesIO(decoded)) as img:
        assert img.format == "JPEG"

    assert audits[1]["audit_date"] == "2026-01-15"
    assert audits[1]["has_photo"] is False
    assert audits[1]["image_data_url"] is None


def test_encode_image_bytes_to_jpeg_data_url_handles_invalid_bytes_safely() -> None:
    """Invalid image bytes return None without raising."""
    assert encode_image_bytes_to_jpeg_data_url(None) is None
    assert encode_image_bytes_to_jpeg_data_url(b"not-an-image") is None
