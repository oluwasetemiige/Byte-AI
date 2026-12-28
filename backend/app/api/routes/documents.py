
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated
from uuid import uuid4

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
from app.services.ai_orchestrator import ai_engine
from app.services.document_processor import (
    DocumentProcessingError,
    process_document,
)

router = APIRouter(prefix="/documents", tags=["documents"])

logger = logging.getLogger(__name__)

BUCKET_NAME = "Documents"
MAX_FILE_SIZE = 25 * 1024 * 1024

ALLOWED_EXTENSIONS = {
    ".pdf",
    ".docx",
    ".txt",
    ".pptx",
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

        logger.info(
            "Document uploaded | Filename: %s | Size: %s bytes",
            original_filename,
            len(content),
        )

        return {
            "message": "Document uploaded successfully",
            "document": rows[0],
        }

    except Exception:
        logger.exception(
            "Failed to create document record | Filename: %s",
            original_filename,
        )
        raise


@router.post("/{document_id}/process")
async def process_uploaded_document(
    document_id: str,
    db: Annotated[UserSupabase, Depends(get_db)],
    user: Annotated[AuthenticatedUser, Depends(get_current_user)],
):
    # 1. Find the document belonging to this user.
    documents = await db.request(
        "GET",
        "documents",
        params={
            "select": "id,original_filename,storage_path,processing_status",
            "id": f"eq.{document_id}",
            "user_id": f"eq.{user.id}",
            "limit": "1",
        },
    )

    if not documents:
        raise HTTPException(
            status_code=404,
            detail="Document not found.",
        )

    document = documents[0]
    filename = document["original_filename"]

    logger.info(
        "Document processing started | Filename: %s",
        filename,
    )

    # 2. Create a processing job.
    job_id = str(uuid4())

    await db.request(
        "POST",
        "document_processing_jobs",
        json={
            "id": job_id,
            "user_id": user.id,
            "document_id": document_id,
            "job_type": "full_processing",
            "status": "processing",
            "progress": 10,
            "attempts": 1,
        },
    )

    try:
        # 3. Mark document as processing.
        await db.request(
            "PATCH",
            "documents",
            params={
                "id": f"eq.{document_id}",
                "user_id": f"eq.{user.id}",
            },
            json={"processing_status": "processing"},
        )

        # 4. Download the private document.
        file_content = await db.download_file(
            bucket=BUCKET_NAME,
            path=document["storage_path"],
        )

        # 5. Extract text and create chunks.
        chunks = process_document(
            filename=filename,
            file_content=file_content,
        )

        # LOG PROCESSING RESULTS IN BACKEND.
        logger.info(
            "Document processing completed | Filename: %s | Chunks created: %s",
            filename,
            len(chunks),
        )

        # 6. Remove previous chunks if this is a retry.
        await db.request(
            "DELETE",
            "document_chunks",
            params={
                "document_id": f"eq.{document_id}",
                "user_id": f"eq.{user.id}",
            },
        )

        # 7. Save the new chunks.
        chunk_records = [
            {
                "id": str(uuid4()),
                "document_id": document_id,
                "user_id": user.id,
                **chunk,
            }
            for chunk in chunks
        ]

        await db.request(
            "POST",
            "document_chunks",
            json=chunk_records,
        )

        # 8. Mark processing as completed.
        await db.request(
            "PATCH",
            "documents",
            params={
                "id": f"eq.{document_id}",
                "user_id": f"eq.{user.id}",
            },
            json={"processing_status": "completed"},
        )

        await db.request(
            "PATCH",
            "document_processing_jobs",
            params={
                "id": f"eq.{job_id}",
                "user_id": f"eq.{user.id}",
            },
            json={
                "status": "completed",
                "progress": 100,
                "completed_at": datetime.now(timezone.utc).isoformat(),
                "result_data": {
                    "chunks_created": len(chunks),
                },
            },
        )

        return {
            "message": "Document processed successfully.",
            "document_id": document_id,
            "chunks_created": len(chunks),
        }

    except Exception as error:
        logger.exception(
            "Document processing failed | Filename: %s",
            filename,
        )

        # Mark both records as failed.
        await db.request(
            "PATCH",
            "documents",
            params={
                "id": f"eq.{document_id}",
                "user_id": f"eq.{user.id}",
            },
            json={"processing_status": "failed"},
        )

        await db.request(
            "PATCH",
            "document_processing_jobs",
            params={
                "id": f"eq.{job_id}",
                "user_id": f"eq.{user.id}",
            },
            json={
                "status": "failed",
                "error_message": str(error)[:1000],
            },
        )

        if isinstance(error, DocumentProcessingError):
            raise HTTPException(
                status_code=422,
                detail=str(error),
            )

        raise


@router.post("/{document_id}/generate-notes")
async def generate_document_notes(
    document_id: str,
    db: Annotated[UserSupabase, Depends(get_db)],
    user: Annotated[AuthenticatedUser, Depends(get_current_user)],
):
    """Generate study notes from an uploaded document."""

    documents = await db.request(
        "GET",
        "documents",
        params={
            "select": "id,original_filename,storage_path",
            "id": f"eq.{document_id}",
            "user_id": f"eq.{user.id}",
            "limit": "1",
        },
    )

    if not documents:
        raise HTTPException(
            status_code=404,
            detail="Document not found.",
        )

    document = documents[0]

    try:
        file_content = await db.download_file(
            bucket=BUCKET_NAME,
            path=document["storage_path"],
        )

        chunks = process_document(
            filename=document["original_filename"],
            file_content=file_content,
        )

        source_text = "\n\n".join(
            chunk["content"] for chunk in chunks
        )[:24000]

        result = await ai_engine.generate(
            task="notes",
            prompt=f"""
Create detailed, well-organised study notes from this document:

{document["original_filename"]}

Include:
1. Title
2. Introduction
3. Main topics and subtopics
4. Definitions
5. Explanations
6. Examples where useful
7. Important formulas where relevant
8. Key takeaways
9. Revision summary

Use the document as your primary source.
Do not invent facts.

DOCUMENT CONTENT:

{source_text}
""",
            system_prompt=(
                "You are BYTE AI, an educational study assistant. "
                "Create accurate and understandable study notes."
            ),
            temperature=0.5,
            max_tokens=4096,
        )

        return {
            "text": result.text,
            "provider": result.provider,
            "model": result.model,
            "input_tokens": result.input_tokens,
            "output_tokens": result.output_tokens,
            "document_id": document_id,
        }

    except DocumentProcessingError as error:
        raise HTTPException(
            status_code=422,
            detail=str(error),
        ) from error

    except RuntimeError as error:
        raise HTTPException(
            status_code=503,
            detail=str(error),
        ) from error

    except HTTPException:
        raise

    except Exception as error:
        logger.exception("Document note generation failed")

        raise HTTPException(
            status_code=502,
            detail="BYTE could not generate notes from this document.",
        ) from error

