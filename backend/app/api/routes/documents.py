
from typing import Annotated
from pathlib import Path
from uuid import uuid4
from urllib.parse import quote

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    UploadFile,
    status,
)

from app.api.dependencies import get_db
from app.core.auth import AuthenticatedUser, get_current_user
from app.core.supabase import UserSupabase

router = APIRouter(prefix="/documents", tags=["documents"])

BUCKET_NAME = "Documents"
MAX_FILE_SIZE = 25 * 1024 * 1024

ALLOWED_EXTENSIONS = {
    ".pdf",
    ".docx",
    ".txt",
    ".pptx",
    ".ppt",
}

CONTENT_TYPES = {
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".txt": "text/plain",
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ".ppt": "application/vnd.ms-powerpoint",
}


@router.get("")
async def list_documents(
    db: Annotated[UserSupabase, Depends(get_db)],
    user: Annotated[AuthenticatedUser, Depends(get_current_user)],
):
    return await db.request(
        "GET",
        "documents",
        params={
            "select": (
                "id,folder_id,title,original_filename,file_type,"
                "file_size,processing_status,created_at,updated_at"
            ),
            "user_id": f"eq.{user.id}",
            "order": "created_at.desc",
            "limit": "100",
        },
    ) or []


@router.get("/{document_id}")
async def get_document(
    document_id: str,
    db: Annotated[UserSupabase, Depends(get_db)],
    user: Annotated[AuthenticatedUser, Depends(get_current_user)],
):
    rows = await db.request(
        "GET",
        "documents",
        params={
            "select": (
                "id,folder_id,title,original_filename,file_type,"
                "file_size,processing_status,created_at,updated_at"
            ),
            "id": f"eq.{document_id}",
            "user_id": f"eq.{user.id}",
            "limit": "1",
        },
    )

    if not rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found",
        )

    return rows[0]


@router.post("/upload", status_code=status.HTTP_201_CREATED)
async def upload_document(
    file: Annotated[UploadFile, File(...)],
    db: Annotated[UserSupabase, Depends(get_db)],
    user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    title: Annotated[str | None, Form()] = None,
    folder_id: Annotated[str | None, Form()] = None,
):
    original_filename = Path(file.filename or "").name

    if not original_filename:
        raise HTTPException(
            status_code=400,
            detail="A filename is required",
        )

    extension = Path(original_filename).suffix.lower()

    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=415,
            detail="Unsupported file type",
        )

    content = await file.read(MAX_FILE_SIZE + 1)

    if not content:
        raise HTTPException(
            status_code=400,
            detail="The uploaded file is empty",
        )

    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="File exceeds the 25 MB upload limit",
        )

    document_id = str(uuid4())
    safe_filename = f"{document_id}{extension}"

    storage_path = (
        f"{user.id}/{document_id}/{safe_filename}"
    )

    selected_title = (
        title.strip()
        if title and title.strip()
        else Path(original_filename).stem
    )

    if folder_id:
        folders = await db.request(
            "GET",
            "folders",
            params={
                "select": "id",
                "id": f"eq.{folder_id}",
                "user_id": f"eq.{user.id}",
                "limit": "1",
            },
        )

        if not folders:
            raise HTTPException(
                status_code=404,
                detail="Folder not found",
            )

    content_type = CONTENT_TYPES[extension]

    await db.upload_file(
        bucket=BUCKET_NAME,
        path=storage_path,
        content=content,
        content_type=content_type,
    )

    document_data = {
        "id": document_id,
        "user_id": user.id,
        "folder_id": folder_id,
        "title": selected_title,
        "original_filename": original_filename,
        "file_type": extension.lstrip("."),
        "storage_path": storage_path,
        "file_size": len(content),
        "processing_status": "pending",
    }

    try:
        rows = await db.request(
            "POST",
            "documents",
            json=document_data,
            prefer="return=representation",
        )

        if not rows:
            raise HTTPException(
                status_code=500,
                detail="Document record was not created",
            )

        return {
            "message": "Document uploaded successfully",
            "document": rows[0],
        }

    except Exception:
        # Avoid leaving an untracked file in private storage.
        # Cleanup is handled in the next storage-management stage.
        raise
