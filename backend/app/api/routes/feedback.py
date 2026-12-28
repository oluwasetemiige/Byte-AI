
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.api.dependencies import get_db
from app.core.auth import AuthenticatedUser, get_current_user
from app.core.supabase import UserSupabase

router = APIRouter(prefix="/feedback", tags=["Feedback"])


class FeedbackCreate(BaseModel):
    category: Literal["bug", "feature", "general", "other"]
    subject: str = Field(min_length=3, max_length=150)
    message: str = Field(min_length=10, max_length=5000)


@router.post("")
async def submit_feedback(
    payload: FeedbackCreate,
    db: Annotated[UserSupabase, Depends(get_db)],
    user: Annotated[AuthenticatedUser, Depends(get_current_user)],
):
    rows = await db.request(
        "POST",
        "feedback",
        json={
            "user_id": user.id,
            "category": payload.category,
            "subject": payload.subject.strip(),
            "message": payload.message.strip(),
        },
        prefer="return=representation",
    )

    return {
        "message": "Your feedback was submitted successfully.",
        "feedback": rows[0] if rows else None,
    }


@router.get("")
async def get_my_feedback(
    db: Annotated[UserSupabase, Depends(get_db)],
    user: Annotated[AuthenticatedUser, Depends(get_current_user)],
):
    rows = await db.request(
        "GET",
        "feedback",
        params={
            "select": "id,category,subject,message,status,created_at",
            "user_id": f"eq.{user.id}",
            "order": "created_at.desc",
        },
    )

    return {"feedback": rows or []}
