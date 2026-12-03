"""FastAPI application entry point for the GramSathi AI service."""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.api.routes import farmsathi, health, meta, nyayasathi
from app.core.config import get_settings
from app.core.exceptions import register_exception_handlers

logger = logging.getLogger(__name__)


def _ingest_knowledge_bases(app: FastAPI) -> None:
    """Load both retrieval collections before marking the service ready."""
    app.state.knowledge_base_ready = False
    try:
        from app.farmsathi.knowledge_base import ingest_farmsathi_data
        from app.nyayasathi.knowledge_base import ingest_nyayasathi_data
        from app.services.embedding_service import get_embedding_service

        embedding_svc = get_embedding_service()
        n_farm = ingest_farmsathi_data(
            data_path=settings.farmsathi_data_path,
            persist_dir=settings.chroma_persist_dir,
            embedding_service=embedding_svc,
            force_reingest=False,
        )
        logger.info("FarmSathi knowledge base ready (%d chunks).", n_farm)
        n_nyaya = ingest_nyayasathi_data(
            data_path=settings.nyayasathi_data_path,
            persist_dir=settings.chroma_persist_dir,
            embedding_service=embedding_svc,
            force_reingest=False,
        )
        logger.info("NyayaSathi knowledge base ready (%d chunks).", n_nyaya)
        app.state.knowledge_base_ready = n_farm > 0 and n_nyaya > 0
    except Exception as exc:
        logger.warning("Startup ingestion skipped: %s", exc)


@asynccontextmanager
async def lifespan(app: FastAPI):
    _ingest_knowledge_bases(app)
    yield


def _check_production_safety(settings) -> None:
    """Refuse to start in production when critical settings are missing."""
    if settings.env.lower() == "production":
        if len(settings.ai_service_api_key) < 32:
            raise RuntimeError("Production requires AI_SERVICE_API_KEY with at least 32 characters.")
        if settings.llm_provider.lower() != "gemini":
            raise RuntimeError("Production requires LLM_PROVIDER=gemini.")
        if not settings.llm_api_key or not settings.llm_model:
            raise RuntimeError("Production requires LLM_API_KEY and a pinned LLM_MODEL.")
        if settings.embedding_provider.lower() != "local":
            raise RuntimeError("Production currently supports EMBEDDING_PROVIDER=local only.")


settings = get_settings()
_check_production_safety(settings)
is_production = settings.env.lower() == "production"

app = FastAPI(
    title="GramSathi AI Service",
    description=(
        "Internal AI service powering FarmSathi (agricultural assistant) and "
        "NyayaSathi (legal information assistant) for the GramSathi AI platform."
    ),
    version="1.0.0",
    docs_url=None if is_production else "/docs",
    redoc_url=None if is_production else "/redoc",
    openapi_url=None if is_production else "/openapi.json",
    lifespan=lifespan,
)
app.state.knowledge_base_ready = False


@app.get("/")
async def root():
    return {
        "message": "Welcome to GramSathi AI Services",
        "status": "running",
        "version": "1.0.0",
        "modules": ["FarmSathi", "NyayaSathi"]
    }
# ---------------------------------------------------------------------------
# Exception handlers
# ---------------------------------------------------------------------------
register_exception_handlers(app)

# ---------------------------------------------------------------------------
# Routers
# ---------------------------------------------------------------------------
app.include_router(health.router)
app.include_router(meta.router)
app.include_router(farmsathi.router)
app.include_router(nyayasathi.router)
