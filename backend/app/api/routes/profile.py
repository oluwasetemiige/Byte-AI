
from typing import Annotated

from fastapi import APIRouter, Depends

from app.api.dependencies import get_db
from app.core.auth import AuthenticatedUser, get_current_user
from app.core.supabase import UserSupabase
from app.schemas.profile import ProfileUpdate

router = APIRouter(prefix="/profile", tags=["profile"])


@router.get("")
async def read_profile(
    db: Annotated[UserSupabase, Depends(get_db)],
    user: Annotated[AuthenticatedUser, Depends(get_current_user)],
):
    rows = await db.request(
        "GET",
        "profiles",
        params={
            "select": "id,full_name,created_at,updated_at",
            "id": f"eq.{user.id}",
            "limit": "1",
        },
    )

    preferences = await db.request(
        "GET",
        "user_preferences",
        params={
            "select": "learning_interests,preferred_learning_style",
            "user_id": f"eq.{user.id}",
            "limit": "1",
        },
    )

    return {
        "profile": rows[0] if rows else None,
        "preferences": preferences[0] if preferences else None,
    }


@router.patch("")
async def update_profile(
    payload: ProfileUpdate,
    db: Annotated[UserSupabase, Depends(get_db)],
    user: Annotated[AuthenticatedUser, Depends(get_current_user)],
):
    if payload.full_name is not None:
        await db.request(
            "PATCH",
            "profiles",
            params={"id": f"eq.{user.id}"},
            json={"full_name": payload.full_name},
            prefer="return=representation",
        )

    await db.request(
        "POST",
        "user_preferences",
        params={"on_conflict": "user_id"},
        json={
            "user_id": user.id,
            "learning_interests": payload.learning_interests,
            "preferred_learning_style": payload.preferred_learning_style,
        },
        prefer="resolution=merge-duplicates,return=representation",
    )

    return {"message": "Profile updated"}
