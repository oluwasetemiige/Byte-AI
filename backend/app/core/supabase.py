
import logging
from urllib.parse import quote

import httpx
from fastapi import HTTPException

from app.config import get_settings
from app.core.auth import AuthenticatedUser

logger = logging.getLogger(__name__)


class UserSupabase:
    """User-scoped Supabase REST and Storage client."""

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

    async def request(
        self,
        method: str,
        table: str,
        *,
        params=None,
        json=None,
        prefer=None,
    ):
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
                 status_code=response.status_code,
    detail={
        "message": "Supabase data operation failed",
        "supabase_error": response.text[:1000],
        "table": table,
    },
            )

        if not response.content:
            return None

        return response.json()

    async def upload_file(
        self,
        bucket: str,
        path: str,
        content: bytes,
        content_type: str,
    ):
        encoded_path = quote(path, safe="/")

        headers = {
            "apikey": self.headers["apikey"],
            "Authorization": self.headers["Authorization"],
            "Content-Type": content_type,
            "x-upsert": "false",
        }
        logger.info(
    "Starting Storage upload | Bucket: %s | Path: %s | Size: %s bytes | Content-Type: %s",
    bucket,
    path,
    len(content),
    content_type,
)

        response = await self.client.post(
            f"{self.base_url}/storage/v1/object/{bucket}/{encoded_path}",
            headers=headers,
            content=content,
        )
        logger.info(
    "Storage upload response | Status: %s",
    response.status_code,
)

        if response.status_code >= 400:
            logger.error(
                "Storage upload failed | Status: %s | Response: %s",
                response.status_code,
                response.text[:1000],
            )

            raise HTTPException(
                status_code=400,
                detail="Document upload could not be completed",
            )


        return response.json()

    async def download_file(
        self,
        bucket: str,
        path: str,
    ) -> bytes:
        encoded_path = quote(path, safe="/")

        headers = {
            "apikey": self.headers["apikey"],
            "Authorization": self.headers["Authorization"],
        }

        response = await self.client.get(
            f"{self.base_url}/storage/v1/object/{bucket}/{encoded_path}",
            headers=headers,
        )

        if response.status_code >= 400:
            logger.error(
                "Storage download failed | Status: %s | Response: %s",
                response.status_code,
                response.text[:1000],
            )

            raise HTTPException(
                status_code=400,
                detail="Document could not be retrieved from storage",
            )

        return response.content
