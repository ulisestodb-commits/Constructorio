"""Unit and API tests for projects, scaled milestones, cascade delays, cycles, and auth."""

from collections.abc import Generator
from datetime import UTC, date, datetime, timedelta
from types import SimpleNamespace
from uuid import UUID, uuid4

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient

from app.core.rate_limit import limiter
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
        self.latest_audit_progress_by_project: dict[UUID, float] = {}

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
            project_type=payload.project_type,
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

    def update_project(
        self, project_id: UUID, user_id: str, payload: ProjectUpdateRequest
    ) -> ProjectResponse | None:
        existing = self.projects.get(project_id)
        if existing is None or str(existing.user_id) != user_id:
            return None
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
        project_id: UUID,
        milestone_id: UUID,
        payload: MilestoneUpdateRequest,
        completed_at: datetime | None,
        update_completed_at: bool,
    ) -> MilestoneRecord:
        existing = self.milestones[milestone_id]
        assert existing.project_id == project_id
        updates = payload.model_dump(exclude_unset=True)
        if update_completed_at:
            updates["completed_at"] = completed_at
        else:
            updates.pop("completed_at", None)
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
        return self.latest_audit_progress_by_project.get(project_id)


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
    limiter.reset()
    app.dependency_overrides[get_jwk_client] = lambda: fake_jwks
    app.dependency_overrides[get_projects_service] = lambda: ProjectsService(repository=repo)
    with TestClient(app) as client:
        yield repo, client
    app.dependency_overrides.clear()
    limiter.reset()


def test_create_project_populates_scaled_default_milestones(
    repo_and_client: tuple[InMemoryProjectsRepository, TestClient],
) -> None:
    """Creating a project scales the 11 clean milestones without parentheses to target_days."""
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
    assert len(milestones_180) == 11
    assert [m["target_day"] for m in milestones_180] == [
        22, 58, 76, 86, 97, 108, 122, 137, 151, 166, 180,
    ]
    assert [m["name"] for m in milestones_180] == [
        "Replanteo y fundaciones",
        "Estructura y mampostería portante",
        "Cubierta y techos",
        "Instalaciones ocultas",
        "Contrapisos y carpetas",
        "Revoques",
        "Cielorrasos",
        "Aberturas",
        "Pisos y revestimientos cerámicos",
        "Pintura interior y revestimiento exterior",
        "Artefactos, griferías y electricidad final",
    ]
    assert all("(" not in m["name"] and ")" not in m["name"] for m in milestones_180)
    assert milestones_180[0]["depends_on_milestone_id"] is None
    assert [m["phase"] for m in milestones_180[:6]] == ["obra_gris"] * 6
    assert [m["phase"] for m in milestones_180[6:]] == ["terminaciones"] * 5
    for idx in range(1, 11):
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
        12, 32, 42, 48, 54, 60, 68, 76, 84, 92, 100,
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

    assert by_name["Replanteo y fundaciones"]["delay_days"] == 10
    assert by_name["Replanteo y fundaciones"]["projected_date"] == "2026-01-23"
    assert by_name["Estructura y mampostería portante"]["inherited_delay_days"] == 10
    assert by_name["Estructura y mampostería portante"]["projected_date"] == "2026-02-12"
    assert by_name["Cubierta y techos"]["projected_date"] == "2026-02-22"
    assert by_name["Revoques"]["projected_date"] == "2026-03-12"
    assert by_name["Artefactos, griferías y electricidad final"]["projected_date"] == "2026-04-21"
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
    # 1 of 6 Obra Gris milestones = 16.667% * 0.6 = 10.0%
    assert detail_after_done["global_progress_percentage"] == 10.0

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


def test_edit_milestone_completed_at_cascades_delay_and_computes_terminaciones_progress(
    repo_and_client: tuple[InMemoryProjectsRepository, TestClient],
) -> None:
    """Editing completed_at recalculates cascaded delays; 5 terminaciones weigh 8% each."""
    _, client = repo_and_client
    headers = {"Authorization": f"Bearer {_make_jwt(ARCHITECT_ID)}"}
    created = client.post(
        "/api/v1/projects",
        headers=headers,
        json={
            "name": "Casa Fechas Reales",
            "total_m2": 100.0,
            "start_date": "2026-01-01",
            "target_days": 100,
        },
    ).json()
    pid = created["id"]
    m1 = created["milestones"][0]
    m7 = created["milestones"][6]
    m8 = created["milestones"][7]

    # Complete milestone 1 on time (planned_date 2026-01-13)
    done_resp = client.patch(
        f"/api/v1/projects/{pid}/milestones/{m1['id']}",
        headers=headers,
        json={"status": "completed", "completed_at": "2026-01-13"},
    )
    assert done_resp.status_code == 200
    assert done_resp.json()["completed_at"].startswith("2026-01-13")

    # Edit completed_at to 10 days late (2026-01-23) -> cascades +10 days to dependents
    late_resp = client.patch(
        f"/api/v1/projects/{pid}/milestones/{m1['id']}",
        headers=headers,
        json={"completed_at": "2026-01-23"},
    )
    assert late_resp.status_code == 200
    assert late_resp.json()["completed_at"].startswith("2026-01-23")
    detail_late = client.get(
        f"/api/v1/projects/{pid}?reference_date=2026-01-15", headers=headers
    ).json()
    assert detail_late["milestones"][0]["delay_days"] == 10
    assert detail_late["milestones"][1]["inherited_delay_days"] == 10
    assert detail_late["schedule_summary"]["overall_delay_days"] == 10
    assert detail_late["schedule_summary"]["schedule_status"] == "delayed"

    # Edit completed_at to early completion (2026-01-11) -> 0 delay
    early_resp = client.patch(
        f"/api/v1/projects/{pid}/milestones/{m1['id']}",
        headers=headers,
        json={"completed_at": "2026-01-11"},
    )
    assert early_resp.status_code == 200
    detail_early = client.get(
        f"/api/v1/projects/{pid}?reference_date=2026-01-15", headers=headers
    ).json()
    assert detail_early["schedule_summary"]["overall_delay_days"] == 0
    assert detail_early["schedule_summary"]["schedule_status"] == "on_track"

    # Complete 2 of 5 terminaciones (40% * 0.4 = 16%) + 1 of 6 Obra Gris (10%) = 26.0%
    assert client.patch(
        f"/api/v1/projects/{pid}/milestones/{m7['id']}",
        headers=headers,
        json={"status": "completed"},
    ).status_code == 200
    assert client.patch(
        f"/api/v1/projects/{pid}/milestones/{m8['id']}",
        headers=headers,
        json={"status": "completed"},
    ).status_code == 200
    detail_progress = client.get(
        f"/api/v1/projects/{pid}?reference_date=2026-01-15", headers=headers
    ).json()
    assert detail_progress["global_progress_percentage"] == 26.0


def test_milestone_progress_percentage_syncs_status_and_partial_global_progress(
    repo_and_client: tuple[InMemoryProjectsRepository, TestClient],
) -> None:
    """Editing milestone progress_percentage syncs status/completed_at and partial global %."""
    _, client = repo_and_client
    headers = {"Authorization": f"Bearer {_make_jwt(ARCHITECT_ID)}"}
    created = client.post(
        "/api/v1/projects",
        headers=headers,
        json={
            "name": "Casa Avance Parcial",
            "total_m2": 100.0,
            "start_date": "2026-01-01",
            "target_days": 100,
        },
    ).json()
    pid = created["id"]
    hidden_inst = created["milestones"][3]  # Instalaciones ocultas (Obra Gris weight 6%)
    ceilings = created["milestones"][6]     # Cielorrasos (Terminaciones weight 8%)
    painting = created["milestones"][9]     # Pintura (Terminaciones weight 8%)

    # 1) Partial Obra Gris milestone (50% of 1/6 = 8.333% * 0.6 = 5.0%) -> status in_progress
    r1 = client.patch(
        f"/api/v1/projects/{pid}/milestones/{hidden_inst['id']}",
        headers=headers,
        json={"progress_percentage": 50},
    )
    assert r1.status_code == 200
    assert r1.json()["progress_percentage"] == 50.0
    assert r1.json()["status"] == "in_progress"
    assert r1.json()["completed_at"] is None
    d1 = client.get(f"/api/v1/projects/{pid}?reference_date=2026-01-10", headers=headers).json()
    assert d1["global_progress_percentage"] == 5.0

    # 2) Partial Terminaciones milestone (40% of 1/5 = 8% * 0.4 = 3.2%) -> global = 5.0 + 3.2 = 8.2%
    r2 = client.patch(
        f"/api/v1/projects/{pid}/milestones/{painting['id']}",
        headers=headers,
        json={"progress_percentage": 40},
    )
    assert r2.status_code == 200
    assert r2.json()["status"] == "in_progress"
    d2 = client.get(f"/api/v1/projects/{pid}?reference_date=2026-01-10", headers=headers).json()
    assert d2["global_progress_percentage"] == 8.2

    # 3) Setting progress_percentage = 100 -> auto-sets status='completed' and completed_at
    r3 = client.patch(
        f"/api/v1/projects/{pid}/milestones/{painting['id']}",
        headers=headers,
        json={"progress_percentage": 100},
    )
    assert r3.status_code == 200
    assert r3.json()["status"] == "completed"
    assert r3.json()["completed_at"] is not None
    d3 = client.get(f"/api/v1/projects/{pid}?reference_date=2026-01-10", headers=headers).json()
    assert d3["global_progress_percentage"] == 13.0

    # 4) Setting progress_percentage = 0 -> auto-sets status='pending' and clears completed_at
    r4 = client.patch(
        f"/api/v1/projects/{pid}/milestones/{painting['id']}",
        headers=headers,
        json={"progress_percentage": 0},
    )
    assert r4.status_code == 200
    assert r4.json()["status"] == "pending"
    assert r4.json()["completed_at"] is None

    # 5) Reverse sync: status='completed' sets progress=100; status='pending' sets progress=0
    r5 = client.patch(
        f"/api/v1/projects/{pid}/milestones/{ceilings['id']}",
        headers=headers,
        json={"status": "completed"},
    )
    assert r5.status_code == 200
    assert r5.json()["progress_percentage"] == 100.0
    r6 = client.patch(
        f"/api/v1/projects/{pid}/milestones/{ceilings['id']}",
        headers=headers,
        json={"status": "pending"},
    )
    assert r6.status_code == 200
    assert r6.json()["progress_percentage"] == 0.0


def test_delay_absorption_resets_inherited_delay_and_restores_on_track(
    repo_and_client: tuple[InMemoryProjectsRepository, TestClient],
) -> None:
    """When milestone 2 closes on time after a +2d delay in milestone 1, schedule is on_track."""
    _, client = repo_and_client
    headers = {"Authorization": f"Bearer {_make_jwt(ARCHITECT_ID)}"}
    created = client.post(
        "/api/v1/projects",
        headers=headers,
        json={
            "name": "Casa Absorción",
            "total_m2": 110.0,
            "start_date": "2026-01-01",
            "target_days": 100,
        },
    ).json()
    pid = created["id"]
    m1 = created["milestones"][0]  # target_day=12 -> planned 2026-01-13
    m2 = created["milestones"][1]  # target_day=32 -> planned 2026-02-02

    # 1) Milestone 1 finishes +2 days late (2026-01-15) -> active frontier is at_risk (+2d)
    assert client.patch(
        f"/api/v1/projects/{pid}/milestones/{m1['id']}",
        headers=headers,
        json={"status": "completed", "completed_at": "2026-01-15"},
    ).status_code == 200
    at_risk = client.get(
        f"/api/v1/projects/{pid}?reference_date=2026-01-20", headers=headers
    ).json()
    assert at_risk["milestones"][0]["delay_days"] == 2
    assert at_risk["milestones"][1]["inherited_delay_days"] == 2
    assert at_risk["schedule_summary"]["overall_delay_days"] == 2
    assert at_risk["schedule_summary"]["schedule_status"] == "at_risk"

    # 2) Milestone 2 recovers time and closes on its original planned date (2026-02-02)
    assert client.patch(
        f"/api/v1/projects/{pid}/milestones/{m2['id']}",
        headers=headers,
        json={"status": "completed", "completed_at": "2026-02-02"},
    ).status_code == 200
    absorbed = client.get(
        f"/api/v1/projects/{pid}?reference_date=2026-02-05", headers=headers
    ).json()
    # Historical delay remains visible on Milestone 1
    assert absorbed["milestones"][0]["delay_days"] == 2
    # Inherited delay is absorbed on Milestone 2 and subsequent Milestone 3
    assert absorbed["milestones"][1]["delay_days"] == 0
    assert absorbed["milestones"][1]["inherited_delay_days"] == 0
    assert absorbed["milestones"][2]["inherited_delay_days"] == 0
    assert absorbed["milestones"][2]["projected_date"] == "2026-02-12"
    # Global schedule returns automatically to on_track with 0 accumulated delay
    assert absorbed["schedule_summary"]["overall_delay_days"] == 0
    assert absorbed["schedule_summary"]["schedule_status"] == "on_track"
    assert (
        absorbed["schedule_summary"]["projected_end_date"]
        == absorbed["schedule_summary"]["planned_end_date"]
    )

    # 3) If active Milestone 3 becomes overdue (2026-02-15 = +3d), global status turns at_risk
    overdue = client.get(
        f"/api/v1/projects/{pid}?reference_date=2026-02-15", headers=headers
    ).json()
    assert overdue["schedule_summary"]["overall_delay_days"] == 3
    assert overdue["schedule_summary"]["schedule_status"] == "at_risk"


def test_lowering_obra_gris_reduces_global_progress_and_projects_consumed_commercial_units(
    repo_and_client: tuple[InMemoryProjectsRepository, TestClient],
) -> None:
    """Manual Obra Gris reductions drop global % (60/40) and project consumed + commercial packs."""
    repo, client = repo_and_client
    headers = {"Authorization": f"Bearer {_make_jwt(ARCHITECT_ID)}"}
    foundation_preset = PresetResponse(
        id=uuid4(),
        user_id=None,
        name="Platea test",
        category="foundations",
        unit="m2",
        base_consumption_json={
            "arena_m3": 0.1,
            "cemento_bolsas_25kg": 2.0,
            "alambre_negro_kg": 0.2,
            "acero_10mm_ml": 1.0,
        },
        waste_percentage=5.0,
        is_default=True,
    )
    repo.presets[foundation_preset.id] = foundation_preset

    created = client.post(
        "/api/v1/projects",
        headers=headers,
        json={
            "name": "Casa 60/40",
            "total_m2": 100.0,
            "start_date": "2026-01-01",
            "target_days": 100,
        },
    ).json()
    pid = created["id"]
    milestones = created["milestones"]

    # Simulate stale historical audit at 60% while only 2 of 6 Obra Gris milestones are at 100%
    repo.latest_audit_progress_by_project[UUID(pid)] = 60.0
    for idx in range(6):
        assert client.patch(
            f"/api/v1/projects/{pid}/milestones/{milestones[idx]['id']}",
            headers=headers,
            json={"progress_percentage": 100},
        ).status_code == 200
    full_grey = client.get(
        f"/api/v1/projects/{pid}?reference_date=2026-01-05", headers=headers
    ).json()
    assert full_grey["global_progress_percentage"] == 60.0

    # Architect manually lowers 4 of 6 Obra Gris milestones to 0% -> Obra Gris avg = 33.33% -> 20.0%
    for idx in range(2, 6):
        assert client.patch(
            f"/api/v1/projects/{pid}/milestones/{milestones[idx]['id']}",
            headers=headers,
            json={"progress_percentage": 0},
        ).status_code == 200
    # And lowers Milestone 1 (foundations) to 50% -> Obra Gris avg = 150/6 = 25.0% -> 15.0%
    assert client.patch(
        f"/api/v1/projects/{pid}/milestones/{milestones[0]['id']}",
        headers=headers,
        json={"progress_percentage": 50},
    ).status_code == 200

    assert client.post(
        f"/api/v1/projects/{pid}/presets",
        headers=headers,
        json={"preset_id": str(foundation_preset.id), "estimated_quantity": 100.0},
    ).status_code == 201

    detail = client.get(
        f"/api/v1/projects/{pid}?reference_date=2026-01-05", headers=headers
    ).json()
    assert detail["global_progress_percentage"] == 15.0

    totals = detail["projected_materials"]["totals"]
    # Arena: 100 * 0.1 * 1.05 = 10.5 m3 -> ceil(10.5) = 11 bolsones; consumed at 50% = 5.25 m3
    assert totals["arena_m3"]["gross_quantity"] == 10.5
    assert totals["arena_m3"]["consumed_quantity"] == 5.25
    assert totals["arena_m3"]["consumed_percentage"] == 50.0
    assert totals["arena_m3"]["commercial_presentation"] == "11 bolsones (1 m³)"
    # Cemento: 100 * 2.0 * 1.05 = 210 bags -> ceil(210 / 56) = 4 pallets; consumed at 50% = 105
    assert totals["cemento_bolsas_25kg"]["consumed_quantity"] == 105.0
    assert totals["cemento_bolsas_25kg"]["commercial_presentation"] == "4 pallets (56 bolsas)"
    # Acero: 100 * 1.0 * 1.05 = 105 ml -> ceil(105 / 12) = 9 barras (12 m)
    assert totals["acero_10mm_ml"]["commercial_presentation"] == "9 barras (12 m)"
    # Alambre: 100 * 0.2 * 1.05 = 21 kg (< 25 kg rollo) -> "21 kg (< 1 rollo)"
    assert totals["alambre_negro_kg"]["commercial_presentation"] == "21 kg (< 1 rollo)"


def test_create_remodelacion_project_populates_9_clean_milestones_and_50_50_progress(
    repo_and_client: tuple[InMemoryProjectsRepository, TestClient],
) -> None:
    """Remodelación creates 9 exact milestones without parentheses and uses 50/50 progress."""
    _, client = repo_and_client
    headers = {"Authorization": f"Bearer {_make_jwt(ARCHITECT_ID)}"}

    resp = client.post(
        "/api/v1/projects",
        headers=headers,
        json={
            "name": "Depto Palermo",
            "project_type": "remodelacion",
            "total_m2": 75.0,
            "start_date": "2026-03-01",
            "target_days": 100,
        },
    )
    assert resp.status_code == 201
    created = resp.json()
    assert created["project_type"] == "remodelacion"
    milestones = created["milestones"]
    assert len(milestones) == 9
    expected_names = [
        "Demolición y retiro de escombros",
        "Albañilería y tabiquería",
        "Instalaciones y servicios",
        "Revoques y carpetas",
        "Cielorrasos y enlucidos",
        "Pisos y revestimientos",
        "Aberturas",
        "Pintura",
        "Artefactos, griferías y electricidad final",
    ]
    assert [m["name"] for m in milestones] == expected_names
    assert all("(" not in m["name"] and ")" not in m["name"] for m in milestones)
    assert [m["phase"] for m in milestones[:4]] == ["obra_gris"] * 4
    assert [m["phase"] for m in milestones[4:]] == ["terminaciones"] * 5
    assert milestones[0]["depends_on_milestone_id"] is None
    for idx in range(1, 9):
        assert milestones[idx]["depends_on_milestone_id"] == milestones[idx - 1]["id"]

    pid = created["id"]
    # 2 of 4 Obra Base at 100% -> base_pct = 50% (* 0.5 = 25.0%)
    # 1 of 5 Terminaciones at 50% -> fin_pct = 10% (* 0.5 = 5.0%) -> global = 30.0%
    for idx in (0, 1):
        assert client.patch(
            f"/api/v1/projects/{pid}/milestones/{milestones[idx]['id']}",
            headers=headers,
            json={"progress_percentage": 100},
        ).status_code == 200
    assert client.patch(
        f"/api/v1/projects/{pid}/milestones/{milestones[4]['id']}",
        headers=headers,
        json={"progress_percentage": 50},
    ).status_code == 200

    detail_mid = client.get(
        f"/api/v1/projects/{pid}?reference_date=2026-03-10", headers=headers
    ).json()
    assert detail_mid["global_progress_percentage"] == 30.0

    # Complete all 4 Obra Base milestones -> 100% * 0.5 (50.0%) + 10% * 0.5 (5.0%) = 55.0%
    for idx in (2, 3):
        assert client.patch(
            f"/api/v1/projects/{pid}/milestones/{milestones[idx]['id']}",
            headers=headers,
            json={"progress_percentage": 100},
        ).status_code == 200
    detail_base_done = client.get(
        f"/api/v1/projects/{pid}?reference_date=2026-03-10", headers=headers
    ).json()
    assert detail_base_done["global_progress_percentage"] == 55.0


def test_patch_project_metadata_preserves_milestones_recalculates_end_date_and_enforces_404(
    repo_and_client: tuple[InMemoryProjectsRepository, TestClient],
    sample_presets: tuple[PresetResponse, PresetResponse],
) -> None:
    """PATCH /projects/{id} validates fields, preserves progress/presets, and rejects outsiders."""
    _, client = repo_and_client
    global_preset, _ = sample_presets
    owner_headers = {"Authorization": f"Bearer {_make_jwt(ARCHITECT_ID)}"}
    outsider_headers = {"Authorization": f"Bearer {_make_jwt(OUTSIDER_ID)}"}

    created = client.post(
        "/api/v1/projects",
        headers=owner_headers,
        json={
            "name": "Demo constructorio",
            "total_m2": 60.0,
            "start_date": "2026-01-01",
            "target_days": 100,
        },
    ).json()
    pid = created["id"]
    first_milestone_id = created["milestones"][0]["id"]

    assert client.patch(
        f"/api/v1/projects/{pid}/milestones/{first_milestone_id}",
        headers=owner_headers,
        json={"progress_percentage": 50},
    ).status_code == 200
    assert client.post(
        f"/api/v1/projects/{pid}/presets",
        headers=owner_headers,
        json={"preset_id": str(global_preset.id), "estimated_quantity": 40.0},
    ).status_code == 201

    # Invalid inputs rejected with HTTP 422
    assert client.patch(
        f"/api/v1/projects/{pid}", headers=owner_headers, json={"name": "   "}
    ).status_code == 422
    assert client.patch(
        f"/api/v1/projects/{pid}", headers=owner_headers, json={"total_m2": 0}
    ).status_code == 422
    assert client.patch(
        f"/api/v1/projects/{pid}", headers=owner_headers, json={"target_days": -10}
    ).status_code == 422

    # Foreign user gets HTTP 404 (strict ownership isolation)
    assert client.patch(
        f"/api/v1/projects/{pid}", headers=outsider_headers, json={"name": "Ajeno"}
    ).status_code == 404

    # Valid partial update updates metadata & end date while preserving milestones/presets
    patched = client.patch(
        f"/api/v1/projects/{pid}",
        headers=owner_headers,
        json={
            "name": "  Casa Nordelta Ampliada  ",
            "total_m2": 95.5,
            "target_days": 150,
            "start_date": "2026-02-01",
        },
    )
    assert patched.status_code == 200
    body = patched.json()
    assert body["name"] == "Casa Nordelta Ampliada"
    assert body["total_m2"] == 95.5
    assert body["target_days"] == 150
    assert body["start_date"] == "2026-02-01"

    detail = client.get(
        f"/api/v1/projects/{pid}?reference_date=2026-02-05", headers=owner_headers
    ).json()
    assert detail["name"] == "Casa Nordelta Ampliada"
    assert detail["total_m2"] == 95.5
    assert detail["target_days"] == 150
    assert detail["schedule_summary"]["planned_end_date"] == "2026-07-01"
    assert detail["schedule_summary"]["projected_end_date"] == "2026-07-01"
    assert detail["milestones"][0]["progress_percentage"] == 50.0
    assert len(detail["project_presets"]) == 1
