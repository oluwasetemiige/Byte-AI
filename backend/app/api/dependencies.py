from typing import Annotated

import httpx
from fastapi import Depends

from app.core.auth import AuthenticatedUser, get_current_user
from app.core.supabase import UserSupabase


async def get_db(user: Annotated[AuthenticatedUser, Depends(get_current_user)]) -> UserSupabase:
    client = httpx.AsyncClient(timeout=httpx.Timeout(120.0, connect=30.0))
    # FastAPI dependency cleanup closes the client after the request.
    db = UserSupabase(user, client)
    try:
        yield db
    finally:
        await client.aclose()
