from __future__ import annotations

import pymupdf as fitz
from fastapi.testclient import TestClient
import pytest

from app.core.exceptions import AIServiceError
from app.core.config import Settings
from app.main import _check_production_safety
from app.main import app
from app.schemas.chat_schema import AnswerStatus, ChatResponse, ResponseMetadata
from app.services.media_analysis_service import (
    _extract_pdf_text,
    analyze_farm_image,
)

client = TestClient(app)


def _response(request_id: str, service: str) -> ChatResponse:
    return ChatResponse(
        requestId=request_id,
        answer="Analysis result",
        language="en",
        answerStatus=AnswerStatus.supported,
        disclaimer="For information only; consult a qualified advocate.",
        metadata=ResponseMetadata(service=service),
    )


def _pdf_bytes(text: str = "Notice date: 1 January 2026.") -> bytes:
    document = fitz.open()
    page = document.new_page()
    page.insert_text((72, 72), text)
    content = document.tobytes()
    document.close()
    return content


def test_farmsathi_diagnose_accepts_supported_image_and_returns_chat_response(monkeypatch):
    seen = {}

    def fake_analyze(*args):
        seen["args"] = args
        return _response(args[0], "farmsathi")

    monkeypatch.setattr("app.api.routes.farmsathi.analyze_farm_image", fake_analyze)
    response = client.post(
        "/api/v1/farmsathi/diagnose",
        data={
            "requestId": "req-image-test",
            "conversationId": "conversation-test",
            "message": "What is wrong with the crop?",
            "language": "en",
            "crop": "Wheat",
        },
        files={"file": ("leaf.png", b"\x89PNG\r\n\x1a\nimage", "image/png")},
    )

    assert response.status_code == 200
    assert response.json()["metadata"]["service"] == "farmsathi"
    assert seen["args"][4] == b"\x89PNG\r\n\x1a\nimage"
    assert seen["args"][5] == "image/png"


def test_farmsathi_diagnose_rejects_mismatched_content():
    response = client.post(
        "/api/v1/farmsathi/diagnose",
        data={"requestId": "req-invalid-image", "conversationId": "conversation-test"},
        files={"file": ("leaf.png", b"%PDF-1.7", "image/png")},
    )

    assert response.status_code == 415
    assert response.json()["error"]["code"] == "INVALID_MEDIA"


def test_farmsathi_diagnose_enforces_image_upload_size(monkeypatch):
    monkeypatch.setattr("app.api.routes.farmsathi.MAX_IMAGE_BYTES", 4)
    response = client.post(
        "/api/v1/farmsathi/diagnose",
        data={"requestId": "req-large-image", "conversationId": "conversation-test"},
        files={"file": ("leaf.png", b"\x89PNG\r\n\x1a\n", "image/png")},
    )

    assert response.status_code == 413
    assert response.json()["error"]["code"] == "MEDIA_TOO_LARGE"


def test_readiness_waits_until_knowledge_bases_are_loaded():
    app.state.knowledge_base_ready = False
    response = client.get("/ready")

    assert response.status_code == 503
    assert response.json()["checks"]["knowledgeBase"] == "unavailable"


def test_production_configuration_rejects_mock_llm():
    settings = Settings(
        env="production",
        ai_service_api_key="a" * 32,
        llm_provider="mock",
        llm_api_key="configured",
        llm_model="pinned-model",
    )

    with pytest.raises(RuntimeError, match="LLM_PROVIDER=gemini"):
        _check_production_safety(settings)


def test_pdf_extraction_rejects_scanned_document_without_silently_truncating():
    with fitz.open() as document:
        document.new_page()
        scanned_pdf = document.tobytes()

    with pytest.raises(AIServiceError) as error:
        _extract_pdf_text(scanned_pdf, "req-scanned-pdf")

    assert error.value.code == "PDF_TEXT_UNAVAILABLE"
    assert error.value.http_status == 422


def test_nyayasathi_document_endpoint_accepts_pdf_and_preserves_disclaimer(monkeypatch):
    monkeypatch.setattr(
        "app.api.routes.nyayasathi.explain_legal_document",
        lambda request_id, message, language, context, content: _response(
            request_id, "nyayasathi"
        ),
    )
    response = client.post(
        "/api/v1/nyayasathi/explain-document",
        data={
            "requestId": "req-document-test",
            "conversationId": "conversation-test",
            "language": "en",
        },
        files={"file": ("notice.pdf", _pdf_bytes(), "application/pdf")},
    )

    assert response.status_code == 200
    assert response.json()["metadata"]["service"] == "nyayasathi"
    assert response.json()["disclaimer"]


def test_image_analyzer_sends_image_to_the_selected_llm(monkeypatch):
    calls = {}

    class FakeLLM:
        def generate_with_image(self, system_prompt, user_message, image, mime_type, *, language):
            calls["image"] = image
            calls["mime_type"] = mime_type
            calls["language"] = language
            return "Visible leaf damage."

    monkeypatch.setattr("app.services.media_analysis_service.get_llm_service", lambda: FakeLLM())
    response = analyze_farm_image(
        "req-analyzer-test",
        "Describe the crop issue",
        "hi",
        {"crop": "Wheat"},
        b"\xff\xd8\xffdata",
        "image/jpeg",
    )

    assert calls == {
        "image": b"\xff\xd8\xffdata",
        "mime_type": "image/jpeg",
        "language": "hi",
    }
    assert response.answer == "Visible leaf damage."
