"""Database client factory for Supabase."""

from supabase import Client, create_client

from app.core.config import Settings, get_settings


def get_supabase_client(
    settings: Settings | None = None,
    access_token: str | None = None,
) -> Client:
    """Create a Supabase client, optionally scoped to an authenticated user JWT."""
    resolved = settings or get_settings()
    if not resolved.supabase_url or not resolved.supabase_anon_key:
        raise ValueError("Supabase URL and anon key must be configured.")

    client = create_client(resolved.supabase_url, resolved.supabase_anon_key)
    if access_token:
        client.postgrest.auth(access_token)
    return client
