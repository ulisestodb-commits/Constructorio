"""Unit tests for presets CRUD, ownership isolation, JWT auth, and steel calculations."""

from collections.abc import Generator, Sequence
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from uuid import UUID, uuid4

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.rate_limit import limiter
from app.core.security import AuthenticatedUser, get_current_user, get_jwk_client
from app.features.presets.router import get_presets_service
from app.features.presets.schemas import (
    PresetBase,
    PresetCategory,
    PresetCreateRequest,
    PresetResponse,
    PresetUpdateRequest,
)
from app.features.presets.service import PresetsService, calculate_material_consumption
from app.main import app

_TEST_PRIVATE_KEY = ec.generate_private_key(ec.SECP256R1())
_TEST_PUBLIC_KEY = _TEST_PRIVATE_KEY.public_key()
_WRONG_PRIVATE_KEY = ec.generate_private_key(ec.SECP256R1())
USER_A_ID = str(uuid4())
USER_B_ID = str(uuid4())


class FakeJWKClient:
    """Offline PyJWKClient stand-in returning the test P-256 public key."""

    def get_signing_key_from_jwt(self, token: str) -> SimpleNamespace:
        jwt.get_unverified_header(token)
        return SimpleNamespace(key=_TEST_PUBLIC_KEY)


class InMemoryPresetsRepository:
    """In-memory mock repository for testing PresetsService without Supabase."""

    def __init__(self, initial: list[PresetResponse] | None = None) -> None:
        self._items: dict[UUID, PresetResponse] = {
            item.id: item for item in (initial or [])
        }

    def count_by_user(self, user_id: str) -> int:
        return sum(1 for item in self._items.values() if str(item.user_id) == user_id)

    def list_by_user(
        self, user_id: str, category: PresetCategory | None = None
    ) -> list[PresetResponse]:
        results = [
            item
            for item in self._items.values()
            if str(item.user_id) == user_id
            and (category is None or item.category == category)
        ]
        return sorted(results, key=lambda item: (item.category, item.name))

    def get_by_id(self, preset_id: UUID) -> PresetResponse | None:
        return self._items.get(preset_id)

    def create(self, user_id: str, payload: PresetCreateRequest) -> PresetResponse:
        now = datetime.now(tz=UTC)
        created = PresetResponse(
            id=uuid4(),
            user_id=UUID(user_id),
            is_default=False,
            created_at=now,
            updated_at=now,
            **payload.model_dump(),
        )
        self._items[created.id] = created
        return created

    def bulk_create(
        self, user_id: str, payloads: Sequence[PresetCreateRequest]
    ) -> list[PresetResponse]:
        return [self.create(user_id=user_id, payload=p) for p in payloads]

    def update(
        self, user_id: str, preset_id: UUID, payload: PresetUpdateRequest
    ) -> PresetResponse:
        existing = self._items[preset_id]
        assert str(existing.user_id) == user_id
        updated = existing.model_copy(
            update={**payload.model_dump(exclude_unset=True), "updated_at": datetime.now(tz=UTC)}
        )
        self._items[preset_id] = updated
        return updated

    def delete(self, user_id: str, preset_id: UUID) -> None:
        existing = self._items.get(preset_id)
        if existing is not None:
            assert str(existing.user_id) == user_id
        self._items.pop(preset_id, None)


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
def seed_data() -> tuple[PresetResponse, PresetResponse, PresetResponse]:
    """Create sample global, user A, and user B presets."""
    global_preset = PresetResponse(
        id=uuid4(),
        user_id=None,
        name="Columna H°A° 20x20 1 planta",
        category="structure",
        unit="ml",
        base_consumption_json={
            "cemento_bolsas_50kg": 0.28,
            "arena_m3": 0.028,
            "piedra_partida_m3": 0.028,
            "acero_10mm_ml": 4.4,
            "acero_6mm_ml": 4.8,
            "alambre_negro_kg": 0.12,
        },
        waste_percentage=5.0,
        is_default=True,
    )
    user_a_preset = PresetResponse(
        id=uuid4(),
        user_id=UUID(USER_A_ID),
        name="Tabique personalizado 12",
        category="masonry",
        unit="m2",
        base_consumption_json={"ladrillo_hueco_12_u": 15.0, "arena_m3": 0.018},
        waste_percentage=8.0,
        is_default=False,
    )
    user_b_preset = PresetResponse(
        id=uuid4(),
        user_id=UUID(USER_B_ID),
        name="Muro privado usuario B",
        category="masonry",
        unit="m2",
        base_consumption_json={"ladrillo_comun_u": 60.0},
        waste_percentage=10.0,
        is_default=False,
    )
    return global_preset, user_a_preset, user_b_preset


@pytest.fixture
def api_client(
    seed_data: tuple[PresetResponse, PresetResponse, PresetResponse],
) -> Generator[TestClient, None, None]:
    """Configure TestClient with mocked repository and offline ES256 JWKS client."""
    repo = InMemoryPresetsRepository(list(seed_data))
    fake_jwks = FakeJWKClient()

    limiter.reset()
    app.dependency_overrides[get_jwk_client] = lambda: fake_jwks
    app.dependency_overrides[get_presets_service] = lambda: PresetsService(repository=repo)

    with TestClient(app) as client:
        yield client

    app.dependency_overrides.clear()
    limiter.reset()


def test_calculate_material_consumption_without_waste() -> None:
    """Calculate exact net and gross quantities when waste_percentage is 0."""
    preset = PresetBase(
        name="Ladrillo hueco 18",
        category="masonry",
        unit="m2",
        base_consumption_json={"ladrillo_hueco_18_u": 15.0, "cemento_bolsas_50kg": 0.11},
        waste_percentage=0.0,
    )

    result = calculate_material_consumption(preset=preset, quantity=10.0)

    assert result.materials["ladrillo_hueco_18_u"].net_quantity == 150.0
    assert result.materials["ladrillo_hueco_18_u"].gross_quantity == 150.0
    assert result.materials["cemento_bolsas_50kg"].net_quantity == 1.1
    assert result.materials["cemento_bolsas_50kg"].gross_quantity == 1.1
    assert result.steel_bars_12m == {}


def test_calculate_material_consumption_with_waste_and_12m_steel_bars() -> None:
    """Convert longitudinal and stirrup linear meters with waste into 12m commercial bars."""
    preset = PresetBase(
        name="Columna H°A° 20x20 1 planta",
        category="structure",
        unit="ml",
        base_consumption_json={
            "cemento_bolsas_50kg": 0.28,
            "acero_10mm_ml": 4.4,
            "acero_6mm_ml": 4.8,
            "acero_16mm_ml": 2.4,
            "alambre_negro_kg": 0.12,
        },
        waste_percentage=5.0,
    )

    result = calculate_material_consumption(preset=preset, quantity=10.0)

    # acero_10mm_ml: 4.4 * 10 = 44.0 net -> 46.2 gross -> ceil(46.2 / 12) = 4 bars
    assert result.materials["acero_10mm_ml"].net_quantity == 44.0
    assert result.materials["acero_10mm_ml"].gross_quantity == 46.2
    assert result.steel_bars_12m["acero_10mm_ml"].total_ml == 46.2
    assert result.steel_bars_12m["acero_10mm_ml"].commercial_bars_12m == 4

    # acero_6mm_ml: 4.8 * 10 = 48.0 net -> 50.4 gross -> ceil(50.4 / 12) = 5 bars
    assert result.steel_bars_12m["acero_6mm_ml"].total_ml == 50.4
    assert result.steel_bars_12m["acero_6mm_ml"].commercial_bars_12m == 5

    # acero_16mm_ml: 2.4 * 10 = 24.0 net -> 25.2 gross -> ceil(25.2 / 12) = 3 bars
    assert result.steel_bars_12m["acero_16mm_ml"].commercial_bars_12m == 3

    # Non-steel item applies waste without bar conversion
    assert result.materials["alambre_negro_kg"].net_quantity == 1.2
    assert result.materials["alambre_negro_kg"].gross_quantity == 1.26


def test_calculate_steel_exact_multiple_of_12_meters() -> None:
    """Ensure exact 12m multiples do not round up unnecessarily."""
    preset = PresetBase(
        name="Exact bar test",
        category="structure",
        unit="ml",
        base_consumption_json={"acero_8mm_ml": 1.2},
        waste_percentage=0.0,
    )

    exact = calculate_material_consumption(preset=preset, quantity=10.0)
    overflow = calculate_material_consumption(preset=preset, quantity=10.1)

    assert exact.steel_bars_12m["acero_8mm_ml"].commercial_bars_12m == 1
    assert overflow.steel_bars_12m["acero_8mm_ml"].commercial_bars_12m == 2


def test_endpoints_reject_missing_invalid_and_expired_jwt(
    api_client: TestClient,
    seed_data: tuple[PresetResponse, PresetResponse, PresetResponse],
) -> None:
    """All preset endpoints must return HTTP 401 when JWT is absent, invalid, or expired."""
    _, user_a_preset, _ = seed_data
    invalid_token = _make_jwt(USER_A_ID, private_key=_WRONG_PRIVATE_KEY)
    expired_token = _make_jwt(USER_A_ID, expires_delta=timedelta(minutes=-5))
    hs256_token = jwt.encode(
        {"sub": USER_A_ID, "aud": "authenticated"},
        "legacy-hs256-secret-that-must-fail-32b",
        algorithm="HS256",
    )

    assert api_client.get("/api/v1/presets").status_code == 401
    assert (
        api_client.get(
            "/api/v1/presets", headers={"Authorization": f"Bearer {invalid_token}"}
        ).status_code
        == 401
    )
    assert (
        api_client.get(
            "/api/v1/presets", headers={"Authorization": f"Bearer {expired_token}"}
        ).status_code
        == 401
    )
    assert (
        api_client.get(
            "/api/v1/presets", headers={"Authorization": f"Bearer {hs256_token}"}
        ).status_code
        == 401
    )
    assert (
        api_client.patch(
            f"/api/v1/presets/{user_a_preset.id}",
            json={"name": "Sin auth"},
        ).status_code
        == 401
    )
    assert api_client.delete(f"/api/v1/presets/{user_a_preset.id}").status_code == 401


def test_list_create_update_delete_own_preset(
    api_client: TestClient,
    seed_data: tuple[PresetResponse, PresetResponse, PresetResponse],
) -> None:
    """Authenticated user sees only own presets and can CRUD only own presets."""
    token_a = _make_jwt(USER_A_ID)
    headers = {"Authorization": f"Bearer {token_a}"}

    list_resp = api_client.get("/api/v1/presets", headers=headers)
    assert list_resp.status_code == 200
    names = {item["name"] for item in list_resp.json()}
    assert "Tabique personalizado 12" in names
    assert "Columna H°A° 20x20 1 planta" not in names
    assert "Muro privado usuario B" not in names

    filtered_resp = api_client.get("/api/v1/presets?category=masonry", headers=headers)
    assert filtered_resp.status_code == 200
    assert len(filtered_resp.json()) == 1

    create_resp = api_client.post(
        "/api/v1/presets",
        headers=headers,
        json={
            "name": "Viga encadenado custom",
            "category": "structure",
            "unit": "ml",
            "base_consumption_json": {"acero_10mm_ml": 4.4, "acero_6mm_ml": 4.8},
            "waste_percentage": 6.0,
        },
    )
    assert create_resp.status_code == 201
    created_id = create_resp.json()["id"]
    assert create_resp.json()["is_default"] is False
    assert create_resp.json()["user_id"] == USER_A_ID

    patch_resp = api_client.patch(
        f"/api/v1/presets/{created_id}",
        headers=headers,
        json={"waste_percentage": 7.5},
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["waste_percentage"] == 7.5

    delete_resp = api_client.delete(f"/api/v1/presets/{created_id}", headers=headers)
    assert delete_resp.status_code == 204


def test_cannot_modify_or_delete_global_or_foreign_preset(
    api_client: TestClient,
    seed_data: tuple[PresetResponse, PresetResponse, PresetResponse],
) -> None:
    """PATCH and DELETE on global or another user's preset must return HTTP 403."""
    global_preset, _, user_b_preset = seed_data
    token_a = _make_jwt(USER_A_ID)
    headers = {"Authorization": f"Bearer {token_a}"}

    for target_id in (global_preset.id, user_b_preset.id):
        patch_resp = api_client.patch(
            f"/api/v1/presets/{target_id}",
            headers=headers,
            json={"name": "Intento no autorizado"},
        )
        assert patch_resp.status_code == 403

        delete_resp = api_client.delete(f"/api/v1/presets/{target_id}", headers=headers)
        assert delete_resp.status_code == 403


def test_get_current_user_accepts_valid_jwt_directly() -> None:
    """Verify get_current_user decodes valid ES256 JWT payload into AuthenticatedUser."""
    import asyncio

    from fastapi.security import HTTPAuthorizationCredentials

    token = _make_jwt(USER_A_ID)
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)
    user: AuthenticatedUser = asyncio.run(get_current_user(credentials, FakeJWKClient()))  # type: ignore[arg-type]
    assert user.user_id == USER_A_ID
    assert user.email == "architect@example.com"


def test_get_jwk_client_builds_supabase_jwks_url() -> None:
    """Verify get_jwk_client points to Supabase's public ES256 JWKS endpoint."""
    assert get_jwk_client(Settings(supabase_url="")) is None

    client = get_jwk_client(Settings(supabase_url="https://demo.supabase.co/"))
    assert client is not None
    assert client.uri == "https://demo.supabase.co/auth/v1/.well-known/jwks.json"


def test_auto_clones_realistic_defaults_and_restores_without_breaking_ids(
    api_client: TestClient,
) -> None:
    """First GET clones atomic 1-story defaults and restore preserves IDs."""
    fresh_user_id = str(uuid4())
    headers = {"Authorization": f"Bearer {_make_jwt(fresh_user_id)}"}

    cloned_resp = api_client.get("/api/v1/presets", headers=headers)
    assert cloned_resp.status_code == 200
    cloned = cloned_resp.json()
    by_name = {item["name"]: item for item in cloned}

    expected_names = {
        "Bases aisladas", "Zapata corrida", "Platea de fundación 15 cm",
        "Viga encadenado 15x20", "Viga encadenado 20x20", "Columna 20x20",
        "Muro de ladrillo común 15 cm", "Muro de ladrillo hueco 12 cm",
        "Muro de ladrillo hueco 18 cm", "Techo de chapa con aislante",
        "Contrapiso 12 cm", "Carpeta niveladora 3 cm", "Revoque grueso 2 cm", "Revoque fino",
    }
    assert set(by_name.keys()) == expected_names
    assert "Bases aisladas + encadenado" not in by_name
    assert (
        "malla_electrosoldada_6mm_m2"
        in by_name["Platea de fundación 15 cm"]["base_consumption_json"]
    )
    for item in cloned:
        assert "(" not in item["name"]
        assert item["user_id"] == fresh_user_id
        assert item["is_default"] is False
        assert "acero_12mm_ml" not in item["base_consumption_json"]
        assert "arena_m2" not in item["base_consumption_json"]
        assert "piedra_partida_m2" not in item["base_consumption_json"]

    # Second GET must not duplicate cloned presets
    assert len(api_client.get("/api/v1/presets", headers=headers).json()) == len(cloned)

    # Edit one cloned preset and delete another, then restore defaults
    platea = by_name["Platea de fundación 15 cm"]
    zapata = by_name["Zapata corrida"]
    assert (
        api_client.patch(
            f"/api/v1/presets/{platea['id']}", headers=headers, json={"waste_percentage": 19.0}
        ).status_code
        == 200
    )
    assert api_client.delete(f"/api/v1/presets/{zapata['id']}", headers=headers).status_code == 204

    restored_resp = api_client.post("/api/v1/presets/restore-defaults", headers=headers)
    assert restored_resp.status_code == 200
    restored = restored_resp.json()
    restored_by_name = {item["name"]: item for item in restored}
    assert len(restored) == len(cloned)
    assert restored_by_name["Platea de fundación 15 cm"]["id"] == platea["id"]
    assert restored_by_name["Platea de fundación 15 cm"]["waste_percentage"] == 5.0
    assert "Zapata corrida" in restored_by_name


def test_calculate_welded_mesh_commercial_panels_14_4_m2() -> None:
    """Welded mesh recipes calculate commercial 2.40 x 6 m (14.4 m2) panels."""
    preset = PresetBase(
        name="Platea de fundación 15 cm",
        category="foundations",
        unit="m2",
        base_consumption_json={"malla_electrosoldada_6mm_m2": 1.05},
        waste_percentage=5.0,
    )
    res = calculate_material_consumption(preset=preset, quantity=20.0)
    # 20 * 1.05 = 21.0 net -> 21.0 * 1.05 = 22.05 m2 gross -> ceil(22.05 / 14.4) = 2 panels
    assert res.materials["malla_electrosoldada_6mm_m2"].gross_quantity == 22.05
    assert res.mesh_panels["malla_electrosoldada_6mm_m2"].commercial_panels == 2
