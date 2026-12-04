"""Unit and API tests for projects, scaled milestones, cascade delays, cycles, and auth."""

from collections.abc import Generator
from datetime import UTC, date, datetime, timedelta
from types import SimpleNamespace
from uuid import UUID, uuid4

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient

from app.core.security import get_jwk_client
from app.features.presets.schemas import PresetResponse
from app.features.projects.materials_projection import build_preset_calculation
from app.features.projects.repository import DuplicateProjectPresetError
from app.features.projects.router import get_projects_service
from app.features.projects.schedule_calculator import (
    calculate_project_schedule,
    validate_no_dependency_cycle,
)
from app.features.projects.schemas import (
    MilestoneCreateRequest,
    MilestoneRecord,
    MilestoneUpdateRequest,
    ProjectCreateRequest,
    ProjectPresetCreateRequest,
    ProjectPresetResponse,
    ProjectPresetUpdateRequest,
    ProjectResponse,
    ProjectRole,
    ProjectUpdateRequest,
)
from app.features.projects.service import ProjectsService
from app.main import app

_TEST_PRIVATE_KEY = ec.generate_private_key(ec.SECP256R1())
_TEST_PUBLIC_KEY = _TEST_PRIVATE_KEY.public_key()
_WRONG_PRIVATE_KEY = ec.generate_private_key(ec.SECP256R1())
ARCHITECT_ID = str(uuid4())
BUILDER_ID = str(uuid4())
OUTSIDER_ID = str(uuid4())


class FakeJWKClient:
    """Offline PyJWKClient stand-in returning the test P-256 public key."""

    def get_signing_key_from_jwt(self, token: str) -> SimpleNamespace:
        jwt.get_unverified_header(token)
        return SimpleNamespace(key=_TEST_PUBLIC_KEY)


class InMemoryProjectsRepository:
    """In-memory mock repository for testing ProjectsService without Supabase."""

    def __init__(self, presets: list[PresetResponse] | None = None) -> None:
        self.projects: dict[UUID, ProjectResponse] = {}
        self.members: dict[tuple[UUID, str], ProjectRole] = {}
        self.milestones: dict[UUID, MilestoneRecord] = {}
        self.presets: dict[UUID, PresetResponse] = {p.id: p for p in (presets or [])}
        self.project_presets: dict[UUID, ProjectPresetResponse] = {}

    def list_projects_for_user(self, user_id: str) -> list[ProjectResponse]:
        member_project_ids = {pid for (pid, uid) in self.members if uid == user_id}
        return [p for pid, p in self.projects.items() if pid in member_project_ids]

    def get_project_with_role(
        self, project_id: UUID, user_id: str
    ) -> tuple[ProjectResponse, ProjectRole | None] | None:
        project = self.projects.get(project_id)
        if project is None:
            return None
        return project, self.members.get((project_id, user_id))

    def create_project(self, user_id: str, payload: ProjectCreateRequest) -> ProjectResponse:
        now = datetime.now(tz=UTC)
        created = ProjectResponse(
            id=uuid4(),
            user_id=UUID(user_id),
            name=payload.name,
            total_m2=payload.total_m2,
            start_date=payload.start_date,
            target_days=payload.target_days,
            status="active",
            created_at=now,
            updated_at=now,
        )
        self.projects[created.id] = created
        self.members[(created.id, user_id)] = "architect"
        return created

    def update_project(self, project_id: UUID, payload: ProjectUpdateRequest) -> ProjectResponse:
        existing = self.projects[project_id]
        updated = existing.model_copy(update=payload.model_dump(exclude_unset=True))
        self.projects[project_id] = updated
        return updated

    def list_milestones(self, project_id: UUID) -> list[MilestoneRecord]:
        items = [m for m in self.milestones.values() if m.project_id == project_id]
        return sorted(items, key=lambda item: item.target_day)

    def create_milestone(
        self, project_id: UUID, user_id: str, payload: MilestoneCreateRequest
    ) -> MilestoneRecord:
        now = datetime.now(tz=UTC)
        created = MilestoneRecord(
            id=uuid4(),
            project_id=project_id,
            user_id=UUID(user_id),
            name=payload.name,
            target_day=payload.target_day,
            depends_on_milestone_id=payload.depends_on_milestone_id,
            validation_type=payload.validation_type,
            phase=payload.phase,
            status="pending",
            created_at=now,
            updated_at=now,
        )
        self.milestones[created.id] = created
        return created

    def update_milestone(
        self,
        milestone_id: UUID,
        payload: MilestoneUpdateRequest,
        completed_at: datetime | None,
        update_completed_at: bool,
    ) -> MilestoneRecord:
        existing = self.milestones[milestone_id]
        updates = payload.model_dump(exclude_unset=True)
        if update_completed_at:
            updates["completed_at"] = completed_at
        updated = existing.model_copy(update=updates)
        self.milestones[milestone_id] = updated
        return updated

    def delete_milestone(self, project_id: UUID, milestone_id: UUID) -> bool:
        target = self.milestones.get(milestone_id)
        if target is None or target.project_id != project_id:
            return False
        self.milestones.pop(milestone_id, None)
        return True

    def get_preset(self, preset_id: UUID) -> PresetResponse | None:
        return self.presets.get(preset_id)

    def list_project_presets(self, project_id: UUID) -> list[ProjectPresetResponse]:
        return [pp for pp in self.project_presets.values() if pp.project_id == project_id]

    def create_project_preset(
        self, project_id: UUID, payload: ProjectPresetCreateRequest, preset: PresetResponse
    ) -> ProjectPresetResponse:
        if any(
            pp.project_id == project_id and pp.preset_id == payload.preset_id
            for pp in self.project_presets.values()
        ):
            raise DuplicateProjectPresetError("Preset already assigned to this project.")
        effective = (
            payload.custom_waste_percentage
            if payload.custom_waste_percentage is not None
            else preset.waste_percentage
        )
        created = ProjectPresetResponse(
            id=uuid4(),
            project_id=project_id,
            preset_id=payload.preset_id,
            estimated_quantity=payload.estimated_quantity,
            custom_waste_percentage=payload.custom_waste_percentage,
            effective_waste_percentage=effective,
            preset_name=preset.name,
            preset_category=preset.category,
            preset_unit=preset.unit,
            calculated_materials=build_preset_calculation(
                preset, payload.estimated_quantity, payload.custom_waste_percentage
            ),
            created_at=datetime.now(tz=UTC),
        )
        self.project_presets[created.id] = created
        return created

    def update_project_preset(
        self, project_id: UUID, item_id: UUID, payload: ProjectPresetUpdateRequest
    ) -> ProjectPresetResponse | None:
        existing = self.project_presets.get(item_id)
        if existing is None or existing.project_id != project_id:
            return None
        updates = payload.model_dump(exclude_unset=True)
        updated = existing.model_copy(update=updates)
        preset = self.presets[updated.preset_id]
        effective = (
            updated.custom_waste_percentage
            if updated.custom_waste_percentage is not None
            else preset.waste_percentage
        )
        calc = build_preset_calculation(
            preset, updated.estimated_quantity, updated.custom_waste_percentage
        )
        updated = updated.model_copy(
            update={"effective_waste_percentage": effective, "calculated_materials": calc}
        )
        self.project_presets[item_id] = updated
        return updated

    def delete_project_preset(self, project_id: UUID, item_id: UUID) -> bool:
        existing = self.project_presets.get(item_id)
        if existing is None or existing.project_id != project_id:
            return False
        self.project_presets.pop(item_id, None)
        return True

    def get_latest_audit_progress(self, project_id: UUID) -> float | None:
        return None


def _make_jwt(
    user_id: str,
    private_key: ec.EllipticCurvePrivateKey = _TEST_PRIVATE_KEY,
    expires_delta: timedelta = timedelta(hours=1),
) -> str:
    now = datetime.now(tz=UTC)
    payload = {
        "sub": user_id,
        "aud": "authenticated",
        "email": "architect@example.com",
        "iat": int(now.timestamp()),
        "exp": int((now + expires_delta).timestamp()),
    }
    return jwt.encode(payload, private_key, algorithm="ES256", headers={"kid": "test-es256-kid"})


@pytest.fixture
def sample_presets() -> tuple[PresetResponse, PresetResponse]:
    """Build global default and outsider private presets."""
    global_preset = PresetResponse(
        id=uuid4(),
        user_id=None,
        name="Muro ladrillo hueco 18",
        category="masonry",
        unit="m2",
        base_consumption_json={"ladrillo_hueco_18_u": 15.0},
        waste_percentage=5.0,
        is_default=True,
    )
    outsider_preset = PresetResponse(
        id=uuid4(),
        user_id=UUID(OUTSIDER_ID),
        name="Receta privada ajena",
        category="masonry",
        unit="m2",
        base_consumption_json={"cemento_bolsas_50kg": 0.2},
        waste_percentage=7.0,
        is_default=False,
    )
    return global_preset, outsider_preset


@pytest.fixture
def repo_and_client(
    sample_presets: tuple[PresetResponse, PresetResponse],
) -> Generator[tuple[InMemoryProjectsRepository, TestClient], None, None]:
    """Provide TestClient wired with offline ES256 JWKS and in-memory repo."""
    repo = InMemoryProjectsRepository(list(sample_presets))
    fake_jwks = FakeJWKClient()
    app.dependency_overrides[get_jwk_client] = lambda: fake_jwks
    app.dependency_overrides[get_projects_service] = lambda: ProjectsService(repository=repo)
    with TestClient(app) as client:
        yield repo, client
    app.dependency_overrides.clear()


def test_create_project_populates_scaled_default_milestones(
    repo_and_client: tuple[InMemoryProjectsRepository, TestClient],
) -> None:
    """Creating a project scales the 10 turnkey milestones to target_days (180 & 100)."""
    _, client = repo_and_client
    headers = {"Authorization": f"Bearer {_make_jwt(ARCHITECT_ID)}"}

    resp_180 = client.post(
        "/api/v1/projects",
        headers=headers,
        json={
            "name": "Casa Tigre",
            "total_m2": 185.5,
            "start_date": "2026-03-01",
            "target_days": 180,
        },
    )
    assert resp_180.status_code == 201
    milestones_180 = resp_180.json()["milestones"]
    assert len(milestones_180) == 10
    assert [m["target_day"] for m in milestones_180] == [
        22, 47, 68, 86, 97, 108, 126, 148, 166, 180,
    ]
    assert [m["name"] for m in milestones_180] == [
        "Replanteo y cimientos",
        "Estructura",
        "Mampostería",
        "Cubierta y techos",
        "Instalaciones y contrapisos",
        "Revoques y carpetas",
        "Aberturas y carpintería",
        "Pisos y revestimientos",
        "Terminación de instalaciones",
        "Pintura y entrega final",
    ]
    assert milestones_180[0]["depends_on_milestone_id"] is None
    assert [m["phase"] for m in milestones_180[:6]] == ["obra_gris"] * 6
    assert [m["phase"] for m in milestones_180[6:]] == ["terminaciones"] * 4
    for idx in range(1, 10):
        assert milestones_180[idx]["depends_on_milestone_id"] == milestones_180[idx - 1]["id"]

    resp_100 = client.post(
        "/api/v1/projects",
        headers=headers,
        json={
            "name": "Quincho Pilar",
            "total_m2": 60.0,
            "start_date": "2026-04-01",
            "target_days": 100,
        },
    )
    assert resp_100.status_code == 201
    assert [m["target_day"] for m in resp_100.json()["milestones"]] == [
        12, 26, 38, 48, 54, 60, 70, 82, 92, 100,
    ]

    resp_empty = client.post(
        "/api/v1/projects",
        headers=headers,
        json={
            "name": "Obra sin hitos",
            "total_m2": 50.0,
            "start_date": "2026-04-01",
            "target_days": 90,
            "auto_populate_milestones": False,
        },
    )
    assert resp_empty.status_code == 201
    assert resp_empty.json()["milestones"] == []


def test_cascading_delay_propagates_to_dependents_and_end_date(
    repo_and_client: tuple[InMemoryProjectsRepository, TestClient],
) -> None:
    """A 10-day delay on Milestone 1 shifts dependent milestones and projected_end_date by 10d."""
    _, client = repo_and_client
    headers = {"Authorization": f"Bearer {_make_jwt(ARCHITECT_ID)}"}
    created = client.post(
        "/api/v1/projects",
        headers=headers,
        json={
            "name": "Obra Cascada",
            "total_m2": 120.0,
            "start_date": "2026-01-01",
            "target_days": 100,
        },
    ).json()
    project_id = created["id"]
    # Reference date = 2026-01-23: Milestone 1 planned_date is 2026-01-13 -> 10 days overdue
    detail_resp = client.get(
        f"/api/v1/projects/{project_id}?reference_date=2026-01-23",
        headers=headers,
    )
    assert detail_resp.status_code == 200
    detail = detail_resp.json()
    by_name = {m["name"]: m for m in detail["milestones"]}

    assert by_name["Replanteo y cimientos"]["delay_days"] == 10
    assert by_name["Replanteo y cimientos"]["projected_date"] == "2026-01-23"
    assert by_name["Estructura"]["inherited_delay_days"] == 10
    assert by_name["Estructura"]["projected_date"] == "2026-02-06"
    assert by_name["Cubierta y techos"]["projected_date"] == "2026-02-28"
    assert by_name["Revoques y carpetas"]["projected_date"] == "2026-03-12"
    assert by_name["Pintura y entrega final"]["projected_date"] == "2026-04-21"
    assert detail["schedule_summary"]["overall_delay_days"] == 10
    assert detail["schedule_summary"]["projected_end_date"] == "2026-04-21"
    assert detail["schedule_summary"]["schedule_status"] == "delayed"


def test_schedule_calculator_at_risk_and_completed_status() -> None:
    """Verify at_risk threshold and completed_at delay calculation in pure calculator."""
    start = date(2026, 1, 1)
    m1_id, m2_id = uuid4(), uuid4()
    milestones = [
        MilestoneRecord(
            id=m1_id,
            project_id=uuid4(),
            user_id=uuid4(),
            name="Fundaciones",
            target_day=10,
            validation_type="ai_visual",
            status="completed",
            completed_at=datetime(2026, 1, 14, 12, 0, tzinfo=UTC),
        ),
        MilestoneRecord(
            id=m2_id,
            project_id=uuid4(),
            user_id=uuid4(),
            name="Estructura",
            target_day=30,
            depends_on_milestone_id=m1_id,
            validation_type="ai_visual",
            status="pending",
        ),
    ]
    summary = calculate_project_schedule(start, 60, milestones, reference_date=date(2026, 1, 15))
    assert summary.overall_delay_days == 3
    assert summary.schedule_status == "at_risk"
    assert summary.projected_end_date == date(2026, 3, 5)


def test_circular_dependency_rejected_with_http_400(
    repo_and_client: tuple[InMemoryProjectsRepository, TestClient],
) -> None:
    """Attempting to create A -> B -> A or A -> A must return HTTP 400."""
    _, client = repo_and_client
    headers = {"Authorization": f"Bearer {_make_jwt(ARCHITECT_ID)}"}
    project = client.post(
        "/api/v1/projects",
        headers=headers,
        json={
            "name": "Obra Ciclos",
            "total_m2": 100.0,
            "start_date": "2026-01-01",
            "target_days": 100,
            "auto_populate_milestones": False,
        },
    ).json()
    pid = project["id"]
    m_a = client.post(
        f"/api/v1/projects/{pid}/milestones",
        headers=headers,
        json={"name": "Hito A", "target_day": 10},
    ).json()
    m_b = client.post(
        f"/api/v1/projects/{pid}/milestones",
        headers=headers,
        json={"name": "Hito B", "target_day": 20, "depends_on_milestone_id": m_a["id"]},
    ).json()

    cycle_resp = client.patch(
        f"/api/v1/projects/{pid}/milestones/{m_a['id']}",
        headers=headers,
        json={"depends_on_milestone_id": m_b["id"]},
    )
    assert cycle_resp.status_code == 400

    self_cycle_resp = client.patch(
        f"/api/v1/projects/{pid}/milestones/{m_b['id']}",
        headers=headers,
        json={"depends_on_milestone_id": m_b["id"]},
    )
    assert self_cycle_resp.status_code == 400


def test_validate_no_dependency_cycle_three_node_chain() -> None:
    """Pure cycle detector rejects 3-node indirect cycles."""
    a_id, b_id, c_id, pid, uid = uuid4(), uuid4(), uuid4(), uuid4(), uuid4()
    milestones = [
        MilestoneRecord(
            id=a_id, project_id=pid, user_id=uid, name="A", target_day=10,
            depends_on_milestone_id=None, validation_type="ai_visual", status="pending",
        ),
        MilestoneRecord(
            id=b_id, project_id=pid, user_id=uid, name="B", target_day=20,
            depends_on_milestone_id=a_id, validation_type="ai_visual", status="pending",
        ),
        MilestoneRecord(
            id=c_id, project_id=pid, user_id=uid, name="C", target_day=30,
            depends_on_milestone_id=b_id, validation_type="ai_visual", status="pending",
        ),
    ]
    from fastapi import HTTPException

    with pytest.raises(HTTPException) as exc_info:
        validate_no_dependency_cycle(milestones, a_id, c_id)
    assert exc_info.value.status_code == 400


def test_project_endpoints_reject_missing_invalid_and_expired_jwt(
    repo_and_client: tuple[InMemoryProjectsRepository, TestClient],
) -> None:
    """All project endpoints must reject missing, invalid, or expired JWTs with HTTP 401."""
    _, client = repo_and_client
    pid = uuid4()
    invalid_token = _make_jwt(ARCHITECT_ID, private_key=_WRONG_PRIVATE_KEY)
    expired_token = _make_jwt(ARCHITECT_ID, expires_delta=timedelta(minutes=-5))

    assert client.get("/api/v1/projects").status_code == 401
    assert client.post("/api/v1/projects", json={}).status_code == 401
    assert (
        client.get(
            f"/api/v1/projects/{pid}",
            headers={"Authorization": f"Bearer {invalid_token}"},
        ).status_code
        == 401
    )
    assert (
        client.patch(
            f"/api/v1/projects/{pid}",
            headers={"Authorization": f"Bearer {expired_token}"},
            json={"name": "Sin auth"},
        ).status_code
        == 401
    )
    assert client.post(f"/api/v1/projects/{pid}/milestones", json={}).status_code == 401
    assert client.post(f"/api/v1/projects/{pid}/presets", json={}).status_code == 401


def test_rbac_milestone_completion_and_project_presets_crud(
    repo_and_client: tuple[InMemoryProjectsRepository, TestClient],
    sample_presets: tuple[PresetResponse, PresetResponse],
) -> None:
    """Verify builder read-only RBAC, completed_at auto-set, and project_presets lifecycle."""
    repo, client = repo_and_client
    global_preset, outsider_preset = sample_presets
    arch_headers = {"Authorization": f"Bearer {_make_jwt(ARCHITECT_ID)}"}
    builder_headers = {"Authorization": f"Bearer {_make_jwt(BUILDER_ID)}"}
    outsider_headers = {"Authorization": f"Bearer {_make_jwt(OUTSIDER_ID)}"}

    created = client.post(
        "/api/v1/projects",
        headers=arch_headers,
        json={
            "name": "Edificio Norte",
            "total_m2": 320.0,
            "start_date": "2026-02-01",
            "target_days": 180,
        },
    ).json()
    pid = created["id"]
    first_milestone_id = created["milestones"][0]["id"]
    repo.members[(UUID(pid), BUILDER_ID)] = "builder"

    assert client.get(f"/api/v1/projects/{pid}", headers=outsider_headers).status_code == 403
    assert client.get(f"/api/v1/projects/{pid}", headers=builder_headers).status_code == 200
    assert (
        client.patch(
            f"/api/v1/projects/{pid}", headers=builder_headers, json={"name": "Nope"}
        ).status_code
        == 403
    )

    done_resp = client.patch(
        f"/api/v1/projects/{pid}/milestones/{first_milestone_id}",
        headers=arch_headers,
        json={"status": "completed"},
    )
    assert done_resp.status_code == 200
    assert done_resp.json()["completed_at"] is not None
    detail_after_done = client.get(f"/api/v1/projects/{pid}", headers=arch_headers).json()
    assert detail_after_done["global_progress_percentage"] == 12.0

    bad_preset = client.post(
        f"/api/v1/projects/{pid}/presets",
        headers=arch_headers,
        json={"preset_id": str(outsider_preset.id), "estimated_quantity": 25.0},
    )
    assert bad_preset.status_code == 403

    link_resp = client.post(
        f"/api/v1/projects/{pid}/presets",
        headers=arch_headers,
        json={"preset_id": str(global_preset.id), "estimated_quantity": 80.0},
    )
    assert link_resp.status_code == 201
    link_id = link_resp.json()["id"]
    assert link_resp.json()["effective_waste_percentage"] == 5.0
    assert link_resp.json()["preset_category"] == "masonry"
    # 80 * 15 = 1200 -> * 1.05 = 1260 bricks
    assert (
        link_resp.json()["calculated_materials"]["materials"]["ladrillo_hueco_18_u"]["gross_quantity"]
        == 1260.0
    )

    detail_with_proj = client.get(f"/api/v1/projects/{pid}", headers=arch_headers).json()
    assert (
        detail_with_proj["projected_materials"]["totals"]["ladrillo_hueco_18_u"]["gross_quantity"]
        == 1260.0
    )

    dup_resp = client.post(
        f"/api/v1/projects/{pid}/presets",
        headers=arch_headers,
        json={"preset_id": str(global_preset.id), "estimated_quantity": 10.0},
    )
    assert dup_resp.status_code == 409

    patch_link = client.patch(
        f"/api/v1/projects/{pid}/presets/{link_id}",
        headers=arch_headers,
        json={"custom_waste_percentage": 8.5},
    )
    assert patch_link.status_code == 200
    assert patch_link.json()["effective_waste_percentage"] == 8.5

    del_link = client.delete(
        f"/api/v1/projects/{pid}/presets/{link_id}", headers=arch_headers
    )
    assert del_link.status_code == 204


def test_update_project_start_date_and_milestone_phase(
    repo_and_client: tuple[InMemoryProjectsRepository, TestClient],
) -> None:
    """Editing project start_date shifts milestone dates; custom milestones accept phase."""
    _, client = repo_and_client
    headers = {"Authorization": f"Bearer {_make_jwt(ARCHITECT_ID)}"}
    created = client.post(
        "/api/v1/projects",
        headers=headers,
        json={
            "name": "Casa 60m2",
            "total_m2": 60.0,
            "start_date": "2026-03-01",
            "target_days": 100,
        },
    ).json()
    pid = created["id"]
    assert created["milestones"][0]["planned_date"] == "2026-03-13"

    patch_resp = client.patch(
        f"/api/v1/projects/{pid}",
        headers=headers,
        json={"start_date": "2026-04-01"},
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["start_date"] == "2026-04-01"

    detail = client.get(
        f"/api/v1/projects/{pid}?reference_date=2026-04-01", headers=headers
    ).json()
    assert detail["milestones"][0]["planned_date"] == "2026-04-13"

    custom = client.post(
        f"/api/v1/projects/{pid}/milestones",
        headers=headers,
        json={"name": "Placares de melamina", "target_day": 88, "phase": "terminaciones"},
    )
    assert custom.status_code == 201
    assert custom.json()["phase"] == "terminaciones"
