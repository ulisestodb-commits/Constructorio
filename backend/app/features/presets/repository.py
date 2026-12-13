"""Persistence protocol and Supabase repository for user-owned construction presets."""

from collections.abc import Sequence
from typing import Protocol
from uuid import UUID

from app.features.presets.schemas import (
    PresetCategory,
    PresetCreateRequest,
    PresetResponse,
    PresetUpdateRequest,
)


class PresetsRepository(Protocol):
    """Persistence contract for reading and mutating construction presets."""

    def count_by_user(self, user_id: str) -> int: ...

    def list_by_user(
        self, user_id: str, category: PresetCategory | None = None
    ) -> list[PresetResponse]: ...

    def get_by_id(self, preset_id: UUID) -> PresetResponse | None: ...

    def create(self, user_id: str, payload: PresetCreateRequest) -> PresetResponse: ...

    def bulk_create(
        self, user_id: str, payloads: Sequence[PresetCreateRequest]
    ) -> list[PresetResponse]: ...

    def update(
        self, user_id: str, preset_id: UUID, payload: PresetUpdateRequest
    ) -> PresetResponse: ...

    def delete(self, user_id: str, preset_id: UUID) -> None: ...


class SupabasePresetsRepository:
    """Supabase PostgREST implementation of PresetsRepository."""

    def __init__(self, db_client: object) -> None:
        self._db = db_client

    def count_by_user(self, user_id: str) -> int:
        res = (
            self._db.table("presets")  # type: ignore[attr-defined]
            .select("id", count="exact")
            .eq("user_id", user_id)
            .execute()
        )
        return int(res.count) if res.count is not None else len(res.data)

    def list_by_user(
        self, user_id: str, category: PresetCategory | None = None
    ) -> list[PresetResponse]:
        query = self._db.table("presets").select("*").eq("user_id", user_id)  # type: ignore[attr-defined]
        if category is not None:
            query = query.eq("category", category)
        response = query.order("category").order("name").execute()
        return [PresetResponse.model_validate(row) for row in response.data]

    def get_by_id(self, preset_id: UUID) -> PresetResponse | None:
        response = (
            self._db.table("presets")  # type: ignore[attr-defined]
            .select("*")
            .eq("id", str(preset_id))
            .limit(1)
            .execute()
        )
        if not response.data:
            return None
        return PresetResponse.model_validate(response.data[0])

    def create(self, user_id: str, payload: PresetCreateRequest) -> PresetResponse:
        record = {
            **payload.model_dump(mode="json"),
            "user_id": user_id,
            "is_default": False,
        }
        response = self._db.table("presets").insert(record).execute()  # type: ignore[attr-defined]
        return PresetResponse.model_validate(response.data[0])

    def bulk_create(
        self, user_id: str, payloads: Sequence[PresetCreateRequest]
    ) -> list[PresetResponse]:
        if not payloads:
            return []
        records = [
            {**payload.model_dump(mode="json"), "user_id": user_id, "is_default": False}
            for payload in payloads
        ]
        response = self._db.table("presets").insert(records).execute()  # type: ignore[attr-defined]
        return [PresetResponse.model_validate(row) for row in response.data]

    def update(
        self, user_id: str, preset_id: UUID, payload: PresetUpdateRequest
    ) -> PresetResponse:
        updates = payload.model_dump(exclude_unset=True, mode="json")
        response = (
            self._db.table("presets")  # type: ignore[attr-defined]
            .update(updates)
            .eq("id", str(preset_id))
            .eq("user_id", user_id)
            .execute()
        )
        return PresetResponse.model_validate(response.data[0])

    def delete(self, user_id: str, preset_id: UUID) -> None:
        (
            self._db.table("presets")  # type: ignore[attr-defined]
            .delete()
            .eq("id", str(preset_id))
            .eq("user_id", user_id)
            .execute()
        )
