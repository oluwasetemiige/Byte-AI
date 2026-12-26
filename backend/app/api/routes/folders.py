
from typing import Annotated

from fastapi import APIRouter, Depends, Response, status

from app.api.dependencies import get_db
from app.core.auth import AuthenticatedUser, get_current_user
from app.core.supabase import UserSupabase
from app.schemas.profile import FolderCreate

router = APIRouter(prefix="/folders", tags=["folders"])


@router.get("")
async def list_folders(
    db: Annotated[UserSupabase, Depends(get_db)],
    user: Annotated[AuthenticatedUser, Depends(get_current_user)],
):
    return await db.request(
        "GET",
        "folders",
        params={
            "select": "id,name,created_at,updated_at",
            "user_id": f"eq.{user.id}",
            "order": "created_at.desc",
        },
    ) or []


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_folder(
    payload: FolderCreate,
    db: Annotated[UserSupabase, Depends(get_db)],
    user: Annotated[AuthenticatedUser, Depends(get_current_user)],
):
    rows = await db.request(
        "POST",
        "folders",
        json={"user_id": user.id, "name": payload.name.strip()},
        prefer="return=representation",
    )
    return rows[0] if rows else {"message": "Folder created"}


@router.delete("/{folder_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_folder(
    folder_id: str,
    db: Annotated[UserSupabase, Depends(get_db)],
    user: Annotated[AuthenticatedUser, Depends(get_current_user)],
):
    await db.request(
        "DELETE",
        "folders",
        params={
            "id": f"eq.{folder_id}",
            "user_id": f"eq.{user.id}",
        },
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)
