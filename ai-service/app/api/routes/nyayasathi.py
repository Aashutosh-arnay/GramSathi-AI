"""POST /api/v1/nyayasathi/chat – NyayaSathi AI legal information endpoint."""
from __future__ import annotations

import logging
import time

from fastapi import APIRouter, Depends, File, Form, UploadFile
from starlette.concurrency import run_in_threadpool

from app.core.exceptions import AIServiceError
from app.core.security import require_api_key
from app.nyayasathi.service import process_nyayasathi_chat
from app.schemas.chat_schema import ChatResponse, NyayaSathiChatRequest
from app.services.media_analysis_service import (
    MAX_PDF_BYTES,
    explain_legal_document,
    read_upload_limited,
)

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/v1/nyayasathi",
    tags=["NyayaSathi AI"],
    dependencies=[Depends(require_api_key)],
)


@router.post(
    "/chat",
    response_model=ChatResponse,
    summary="NyayaSathi legal information question answering",
    description=(
        "Send a legal question in Hindi or English. "
        "Returns general legal information with verified source citations and "
        "a mandatory legal disclaimer."
    ),
)
async def nyayasathi_chat(request: NyayaSathiChatRequest) -> ChatResponse:
    """Full legal RAG pipeline: classify → jurisdiction-filter → retrieve → generate."""
    t0 = time.perf_counter()
    try:
        resp = await run_in_threadpool(process_nyayasathi_chat, request)
    except AIServiceError as exc:
        latency_ms = int((time.perf_counter() - t0) * 1000)
        logger.warning(
            "requestId=%s endpoint=/api/v1/nyayasathi/chat errorCode=%s latency_ms=%d",
            request.requestId,
            exc.code,
            latency_ms,
        )
        raise

    latency_ms = int((time.perf_counter() - t0) * 1000)
    logger.info(
        "requestId=%s endpoint=/api/v1/nyayasathi/chat answerStatus=%s latency_ms=%d",
        request.requestId,
        resp.answerStatus.value,
        latency_ms,
    )
    return resp


@router.post(
    "/explain-document",
    response_model=ChatResponse,
    summary="Explain a legal PDF",
    description="Extract selectable text from a bounded PDF and explain it with a legal disclaimer.",
)
async def nyayasathi_explain_document(
    requestId: str = Form(..., min_length=1, max_length=128),
    conversationId: str = Form(..., min_length=1, max_length=128),
    message: str = Form(
        "Please explain this document in plain language and identify important dates, obligations, and actions.",
        max_length=2000,
    ),
    language: str = Form("en"),
    country: str | None = Form("India", max_length=120),
    state: str | None = Form(None, max_length=120),
    category: str | None = Form(None, max_length=120),
    file: UploadFile = File(...),
) -> ChatResponse:
    t0 = time.perf_counter()
    try:
        if language not in {"hi", "en"}:
            raise AIServiceError(
                "VALIDATION_ERROR",
                "language must be either hi or en",
                http_status=422,
                request_id=requestId,
            )
        if not message.strip():
            raise AIServiceError(
                "VALIDATION_ERROR",
                "message must not be empty",
                http_status=422,
                request_id=requestId,
            )
        content = await read_upload_limited(
            file,
            requestId,
            mime_type="application/pdf",
            maximum=MAX_PDF_BYTES,
        )
        response = await run_in_threadpool(
            explain_legal_document,
            requestId,
            message,
            language,
            {"country": country, "state": state, "category": category},
            content,
        )
        logger.info(
            "requestId=%s endpoint=/api/v1/nyayasathi/explain-document latency_ms=%d",
            requestId,
            int((time.perf_counter() - t0) * 1000),
        )
        return response
    except AIServiceError as exc:
        logger.warning(
            "requestId=%s endpoint=/api/v1/nyayasathi/explain-document errorCode=%s latency_ms=%d",
            requestId,
            exc.code,
            int((time.perf_counter() - t0) * 1000),
        )
        raise
    finally:
        await file.close()
