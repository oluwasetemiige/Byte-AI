
from io import BytesIO
from pathlib import Path

from docx import Document
from pptx import Presentation
from pypdf import PdfReader


class DocumentProcessingError(Exception):
    """Raised when a document cannot be processed."""


def extract_text(filename: str, file_content: bytes) -> list[dict]:
    """
    Extract text from supported documents.

    Returns:
        A list of sections containing page_number and content.
    """
    extension = Path(filename).suffix.lower()

    if not file_content:
        raise DocumentProcessingError("The document is empty.")

    if extension == ".pdf":
        return _extract_pdf(file_content)

    if extension == ".docx":
        return _extract_docx(file_content)

    if extension == ".pptx":
        return _extract_pptx(file_content)

    if extension == ".txt":
        return _extract_txt(file_content)

    raise DocumentProcessingError(
        f"Unsupported document format: {extension}"
    )


def _extract_pdf(content: bytes) -> list[dict]:
    reader = PdfReader(BytesIO(content))
    sections = []

    for page_number, page in enumerate(reader.pages, start=1):
        text = (page.extract_text() or "").strip()

        if text:
            sections.append({
                "page_number": page_number,
                "content": text,
            })

    if not sections:
        raise DocumentProcessingError(
            "No readable text found. This PDF may contain scanned pages. OCR support is coming later."
        )

    return sections


def _extract_docx(content: bytes) -> list[dict]:
    document = Document(BytesIO(content))

    paragraphs = [
        paragraph.text.strip()
        for paragraph in document.paragraphs
        if paragraph.text.strip()
    ]

    text = "\n".join(paragraphs)

    if not text:
        raise DocumentProcessingError(
            "No readable text found in this Word document."
        )

    return [{"page_number": None, "content": text}]


def _extract_pptx(content: bytes) -> list[dict]:
    presentation = Presentation(BytesIO(content))
    sections = []

    for slide_number, slide in enumerate(
        presentation.slides, start=1
    ):
        slide_text = []

        for shape in slide.shapes:
            if shape.has_text_frame:
                text = shape.text.strip()

                if text:
                    slide_text.append(text)

        if slide_text:
            sections.append({
                "page_number": slide_number,
                "content": "\n".join(slide_text),
            })

    if not sections:
        raise DocumentProcessingError(
            "No readable text found in this presentation."
        )

    return sections


def _extract_txt(content: bytes) -> list[dict]:
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = content.decode("cp1252")

    text = text.strip()

    if not text:
        raise DocumentProcessingError(
            "The text file contains no readable text."
        )

    return [{"page_number": None, "content": text}]


def create_chunks(
    sections: list[dict],
    max_words: int = 500,
    overlap: int = 50,
) -> list[dict]:
    """
    Split extracted text into overlapping chunks.

    Each chunk retains its original page or slide number.
    Token count is an approximate word count for now.
    """
    if max_words <= 0 or overlap < 0 or overlap >= max_words:
        raise ValueError("Invalid chunk size or overlap.")

    chunks = []
    chunk_index = 0

    for section in sections:
        words = section["content"].split()
        page_number = section.get("page_number")

        start = 0

        while start < len(words):
            end = min(start + max_words, len(words))
            chunk_words = words[start:end]

            if chunk_words:
                chunks.append({
                    "chunk_index": chunk_index,
                    "page_number": page_number,
                    "content": " ".join(chunk_words),
                    "token_count": len(chunk_words),
                })
                chunk_index += 1

            if end == len(words):
                break

            start = end - overlap

    return chunks

def process_document(
    filename: str,
    file_content: bytes,
) -> list[dict]:
    """Extract and chunk a document."""

    sections = extract_text(filename, file_content)

    chunks = create_chunks(
        sections,
        max_words=500,
        overlap=50,
    )

    if not chunks:
        raise DocumentProcessingError(
            "No usable text chunks were generated."
        )

    return chunks
