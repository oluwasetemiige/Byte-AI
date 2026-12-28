
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.api.routes import documents, folders, profile, ai, feedback


settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    version="0.2.0",
    description="BYTE AI Intelligence Engine API",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "apikey"],
)

# Existing routes
app.include_router(profile.router, prefix=settings.api_v1_prefix)
app.include_router(folders.router, prefix=settings.api_v1_prefix)
app.include_router(documents.router, prefix=settings.api_v1_prefix)
app.include_router(feedback.router, prefix=settings.api_v1_prefix)

# BYTE AI Intelligence Engine
app.include_router(ai.router, prefix=settings.api_v1_prefix)


@app.get("/health", tags=["system"])
async def health():
    return {
        "status": "ok",
        "service": "byte-ai-api",
    }
