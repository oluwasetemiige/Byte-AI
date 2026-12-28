
import logging
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.core.auth import AuthenticatedUser, get_current_user
from app.services.ai_orchestrator import ai_engine


router = APIRouter(prefix="/ai", tags=["AI"])

logger = logging.getLogger(__name__)


class AIRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=30000)

    task: str = Field(default="general", max_length=50)

    system_prompt: str | None = Field(
        default=None,
        max_length=10000,
    )

    temperature: float = Field(
        default=0.7,
        ge=0,
        le=2,
    )

    max_tokens: int = Field(
        default=2048,
        ge=1,
        le=8192,
    )

    provider: str | None = Field(
        default=None,
        pattern="^(gemini|openai|groq)$",
    )


class AIResponseModel(BaseModel):
    text: str
    provider: str
    model: str
    input_tokens: int | None = None
    output_tokens: int | None = None


@router.get("/providers")
async def list_ai_providers(
    user: Annotated[
        AuthenticatedUser,
        Depends(get_current_user),
    ],
):
    return {
        "available_providers": ai_engine.get_available_providers(),
    }


@router.post(
    "/generate",
    response_model=AIResponseModel,
)
async def generate_ai_response(
    request: AIRequest,
    user: Annotated[
        AuthenticatedUser,
        Depends(get_current_user),
    ],
):
    if not request.prompt.strip():
        raise HTTPException(
            status_code=400,
            detail="Please provide a valid prompt.",
        )

    try:
        result = await ai_engine.generate(
            prompt=request.prompt,
            task=request.task,
            system_prompt=request.system_prompt,
            temperature=request.temperature,
            max_tokens=request.max_tokens,
            provider_override=request.provider,
        )

        return AIResponseModel(
            text=result.text,
            provider=result.provider,
            model=result.model,
            input_tokens=result.input_tokens,
            output_tokens=result.output_tokens,
        )

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        ) from error

    except RuntimeError as error:
        logger.warning(
            "BYTE AI generation unavailable | User: %s | Reason: %s",
            user.id,
            str(error),
        )

        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(error),
        ) from error

    except Exception as error:
        logger.exception(
            "Unexpected BYTE AI error | User: %s",
            user.id,
        )

        raise HTTPException(
            status_code=502,
            detail="BYTE AI encountered an unexpected error.",
        ) from error
