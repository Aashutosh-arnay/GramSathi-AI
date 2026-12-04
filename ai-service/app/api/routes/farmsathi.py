"""POST /api/v1/farmsathi/chat – FarmSathi AI agricultural chat endpoint."""
from __future__ import annotations

import logging
import time

from fastapi import APIRouter, Depends, File, Form, UploadFile
from starlette.concurrency import run_in_threadpool

from app.core.exceptions import AIServiceError
from app.core.security import require_api_key
from app.farmsathi.service import process_farmsathi_chat
from app.schemas.chat_schema import ChatResponse, FarmSathiChatRequest
from app.services.media_analysis_service import (
    MAX_IMAGE_BYTES,
    analyze_farm_image,
    read_upload_limited,
)

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/v1/farmsathi",
    tags=["FarmSathi AI"],
    dependencies=[Depends(require_api_key)],
)


@router.post(
    "/chat",
    response_model=ChatResponse,
    summary="FarmSathi agricultural question answering",
    description=(
        "Send an agricultural question in Hindi or English. "
        "Returns an AI-generated answer grounded in the FarmSathi knowledge base, "
        "with source citations from verified agricultural documents."
    ),
)
async def farmsathi_chat(request: FarmSathiChatRequest) -> ChatResponse:
    """Full RAG pipeline: embed → retrieve → (optionally) generate → respond."""
    t0 = time.perf_counter()
    try:
        resp = await run_in_threadpool(process_farmsathi_chat, request)
    except AIServiceError as exc:
        latency_ms = int((time.perf_counter() - t0) * 1000)
        logger.warning(
            "requestId=%s endpoint=/api/v1/farmsathi/chat errorCode=%s latency_ms=%d",
            request.requestId,
            exc.code,
            latency_ms,
        )
        raise

    latency_ms = int((time.perf_counter() - t0) * 1000)
    logger.info(
        "requestId=%s endpoint=/api/v1/farmsathi/chat answerStatus=%s latency_ms=%d",
        request.requestId,
        resp.answerStatus.value,
        latency_ms,
    )
    return resp


@router.post(
    "/diagnose",
    response_model=ChatResponse,
    summary="Analyze a crop image",
    description="Analyze an authenticated backend-provided crop image with Gemini vision.",
)
async def farmsathi_diagnose(
    requestId: str = Form(..., min_length=1, max_length=128),
    conversationId: str = Form(..., min_length=1, max_length=128),
    message: str = Form(
        "Please describe the visible crop issue and suggest safe next steps.",
        max_length=2000,
    ),
    language: str = Form("en"),
    state: str | None = Form(None, max_length=120),
    district: str | None = Form(None, max_length=120),
    crop: str | None = Form(None, max_length=120),
    cropStage: str | None = Form(None, max_length=120),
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
            mime_type="image/*",
            maximum=MAX_IMAGE_BYTES,
        )
        response = await run_in_threadpool(
            analyze_farm_image,
            requestId,
            message,
            language,
            {
                "state": state,
                "district": district,
                "crop": crop,
                "cropStage": cropStage,
            },
            content,
            file.content_type,
        )
        logger.info(
            "requestId=%s endpoint=/api/v1/farmsathi/diagnose latency_ms=%d",
            requestId,
            int((time.perf_counter() - t0) * 1000),
        )
        return response
    except AIServiceError as exc:
        logger.warning(
            "requestId=%s endpoint=/api/v1/farmsathi/diagnose errorCode=%s latency_ms=%d",
            requestId,
            exc.code,
            int((time.perf_counter() - t0) * 1000),
        )
        raise
    finally:
        await file.close()
