"""GET /health – AI service liveness probe."""
from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Request
from pydantic import BaseModel
from fastapi.responses import JSONResponse

router = APIRouter(tags=["Health"])


class HealthResponse(BaseModel):
    status: str
    service: str
    timestamp: str
    version: str


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="AI service health check",
    description="Returns 200 OK when the AI service is running.",
)
async def health_check() -> HealthResponse:
    return HealthResponse(
        status="ok",
        service="gramsathi-ai-service",
        timestamp=datetime.now(tz=timezone.utc).isoformat(),
        version="1.0.0",
    )


@router.get(
    "/ready",
    summary="AI service readiness check",
    description="Returns 503 until both knowledge bases finish loading.",
)
async def readiness_check(request: Request):
    ready = bool(getattr(request.app.state, "knowledge_base_ready", False))
    response = {
        "status": "ready",
        "checks": {"knowledgeBase": "ready"},
    }
    if ready:
        return response
    return JSONResponse(
        status_code=503,
        content={
            "status": "not_ready",
            "checks": {"knowledgeBase": "unavailable"},
        },
    )
