"""Database client factory and error types for Supabase."""

import httpx
from postgrest.exceptions import APIError as PostgrestAPIError
from storage3.utils import StorageException
from supabase import Client, create_client
from supabase.lib.client_options import SyncClientOptions

from app.core.config import Settings, get_settings

SUPABASE_ERRORS: tuple[type[Exception], ...] = (
    PostgrestAPIError,
    StorageException,
    httpx.HTTPError,
    OSError,
    RuntimeError,
    ValueError,
)


def get_supabase_client(
    settings: Settings | None = None,
    access_token: str | None = None,
) -> Client:
    """Create a Supabase client, optionally scoped to an authenticated user JWT."""
    resolved = settings or get_settings()
    if not resolved.supabase_url or not resolved.supabase_anon_key:
        raise ValueError("Supabase URL and anon key must be configured.")

    headers = {"Authorization": f"Bearer {access_token}"} if access_token else {}
    options = SyncClientOptions(
        auto_refresh_token=False,
        persist_session=False,
        headers=headers,
    )
    client = create_client(resolved.supabase_url, resolved.supabase_anon_key, options=options)
    if access_token:
        client.postgrest.auth(access_token)
    return client
