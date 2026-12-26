
import logging
import httpx
from fastapi import HTTPException

from app.config import get_settings
from app.core.auth import AuthenticatedUser

logger = logging.getLogger(__name__)


class UserSupabase:
    """Small user-scoped PostgREST client."""

    def __init__(self, user: AuthenticatedUser, client: httpx.AsyncClient):
        settings = get_settings()
        self.base_url = settings.supabase_url.rstrip("/")
        self.headers = {
            "apikey": settings.supabase_anon_key,
            "Authorization": f"Bearer {self._token_from_user(user)}",
            "Content-Type": "application/json",
        }
        self.client = client
        self.user = user

    @staticmethod
    def _token_from_user(user: AuthenticatedUser) -> str:
        token = getattr(user, "access_token", None)
        if not token:
            raise RuntimeError(
                "Verified access token was not attached to the user context"
            )
        return token

    async def request(self, method: str, table: str, *, params=None, json=None, prefer=None):
        headers = dict(self.headers)
        if prefer:
            headers["Prefer"] = prefer

        response = await self.client.request(
            method,
            f"{self.base_url}/rest/v1/{table}",
            headers=headers,
            params=params,
            json=json,
        )

        if response.status_code >= 400:
            logger.error(
                "Supabase error | Status: %s | Table: %s | Response: %s",
                response.status_code,
                table,
                response.text[:1000],
            )
            raise HTTPException(
                status_code=400,
                detail="The requested data operation could not be completed",
            )

        if not response.content:
            return None

        return response.json()
