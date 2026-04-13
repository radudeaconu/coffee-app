"""Tests for POST /api/v1/chat/ endpoint."""
from unittest.mock import AsyncMock

import pytest


# ---------------------------------------------------------------------------
# Helper: build a minimal ChatResponse-like dict for use in mocks before the
# real schema module exists.  Once app.schemas.chat is available the mock
# still works because monkeypatch replaces ChatbotAgent.chat at the method
# level and the route serialises the return value.
# ---------------------------------------------------------------------------

def _make_chat_response(**kwargs):
    """Return a ChatResponse object (or dict fallback) with sensible defaults."""
    defaults = {
        "conversation_id": "test-conversation-id",
        "message": "Bună ziua! Cu ce te pot ajuta?",
        "suggested_replies": ["Arată meniul", "Recomandă-mi ceva"],
        "products": None,
        "order_created": None,
    }
    defaults.update(kwargs)

    # Try to use the real Pydantic schema if it exists already
    try:
        from app.schemas.chat import ChatResponse  # noqa: PLC0415
        return ChatResponse(**defaults)
    except Exception:
        # Fall back to a plain dict — the mock just returns it as-is
        return defaults


# ---------------------------------------------------------------------------
# 1. Basic message — happy path
# ---------------------------------------------------------------------------

async def test_chat_basic_message(customer_client, monkeypatch):
    """POST with a valid message returns 200 and a well-formed response."""
    mock_chat = AsyncMock(return_value=_make_chat_response())
    monkeypatch.setattr("app.api.v1.chat.ChatbotAgent.chat", mock_chat)

    resp = await customer_client.post("/api/v1/chat/", json={"message": "Bună ziua!"})

    assert resp.status_code == 200
    data = resp.json()
    assert "conversation_id" in data
    assert isinstance(data["message"], str) and len(data["message"]) > 0
    # suggested_replies is either a list or null
    assert data["suggested_replies"] is None or isinstance(data["suggested_replies"], list)


# ---------------------------------------------------------------------------
# 2. Unauthenticated request must be rejected
# ---------------------------------------------------------------------------

async def test_chat_unauthenticated(client, monkeypatch):
    """Requests without an Authorization header must be rejected (401/403)."""
    mock_chat = AsyncMock(return_value=_make_chat_response())
    monkeypatch.setattr("app.api.v1.chat.ChatbotAgent.chat", mock_chat)

    resp = await client.post("/api/v1/chat/", json={"message": "Hello"})

    assert resp.status_code in (401, 403)


# ---------------------------------------------------------------------------
# 3. Empty message must fail Pydantic validation (422)
# ---------------------------------------------------------------------------

async def test_chat_empty_message_validation(customer_client, monkeypatch):
    """An empty string message must be rejected with 422 (min_length=1)."""
    mock_chat = AsyncMock(return_value=_make_chat_response())
    monkeypatch.setattr("app.api.v1.chat.ChatbotAgent.chat", mock_chat)

    resp = await customer_client.post("/api/v1/chat/", json={"message": ""})

    assert resp.status_code == 422


# ---------------------------------------------------------------------------
# 4. Agent returns products list
# ---------------------------------------------------------------------------

async def test_chat_returns_products(customer_client, sample_product, monkeypatch):
    """When the agent includes products, the response must contain them."""
    products_payload = [
        {
            "id": str(sample_product.id),
            "name": sample_product.name,
            "price": float(sample_product.price),
            "category": sample_product.category,
        }
    ]
    # Add a second dummy product to satisfy the "2 items" requirement
    products_payload.append({
        "id": "00000000-0000-0000-0000-000000000001",
        "name": "Espresso",
        "price": 3.00,
        "category": "coffee",
    })

    mock_chat = AsyncMock(return_value=_make_chat_response(
        message="Iată câteva produse recomandate:",
        products=products_payload,
        suggested_replies=None,
    ))
    monkeypatch.setattr("app.api.v1.chat.ChatbotAgent.chat", mock_chat)

    resp = await customer_client.post("/api/v1/chat/", json={"message": "Ce cafele aveți?"})

    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data.get("products"), list)
    assert len(data["products"]) == 2
    first = data["products"][0]
    assert "id" in first
    assert "name" in first
    assert "price" in first
    assert "category" in first


# ---------------------------------------------------------------------------
# 5. Agent creates an order
# ---------------------------------------------------------------------------

async def test_chat_order_created(customer_client, sample_location, monkeypatch):
    """When the agent creates an order, order_created must be present in response."""
    order_info = {
        "order_id": "some-uuid-1234",
        "total": "4.50",
        "location": sample_location.name,
    }
    mock_chat = AsyncMock(return_value=_make_chat_response(
        message="Comanda ta a fost plasată!",
        order_created=order_info,
        suggested_replies=None,
    ))
    monkeypatch.setattr("app.api.v1.chat.ChatbotAgent.chat", mock_chat)

    resp = await customer_client.post("/api/v1/chat/", json={"message": "Vreau un Latte la Main Street"})

    assert resp.status_code == 200
    data = resp.json()
    assert data.get("order_created") is not None
    assert data["order_created"]["order_id"] == "some-uuid-1234"
    assert data["order_created"]["total"] == "4.50"
    assert data["order_created"]["location"] == sample_location.name


# ---------------------------------------------------------------------------
# 6. No API key → fallback response (real code path, no mock of .chat)
# ---------------------------------------------------------------------------

async def test_chat_no_api_key(customer_client, monkeypatch):
    """When OPENAI_API_KEY is empty the endpoint must return a Romanian fallback message."""
    # Patch the settings object that the chatbot_agent module imports.
    # monkeypatch.setattr requires "module.attribute" — we patch the settings
    # object inside the chatbot_agent module, then override the attribute on it.
    import app.agents.chatbot_agent as chatbot_module  # noqa: PLC0415
    try:
        settings_obj = chatbot_module.settings
        monkeypatch.setattr(settings_obj, "OPENAI_API_KEY", "", raising=False)
    except AttributeError:
        # settings not imported in that module yet — patch via app.core.config
        from app.core.config import settings as core_settings  # noqa: PLC0415
        monkeypatch.setattr(core_settings, "OPENAI_API_KEY", "", raising=False)

    resp = await customer_client.post("/api/v1/chat/", json={"message": "Salut!"})

    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data.get("message"), str) and len(data["message"]) > 0
    # The fallback should contain at least some Romanian text
    message_lower = data["message"].lower()
    assert any(word in message_lower for word in [
        "bună", "buna", "ajuta", "ajut", "salut", "meniu", "comandă", "comanda",
        "disponibil", "moment", "scuze",
    ]), f"Expected Romanian fallback text, got: {data['message']!r}"


# ---------------------------------------------------------------------------
# 7. Multiple sequential messages — conversation state stays stable
# ---------------------------------------------------------------------------

async def test_chat_multiple_messages(customer_client, monkeypatch):
    """Two consecutive messages must both return valid 200 responses."""
    call_count = 0

    async def _mock_chat(self, user_id, message, user_latitude=None, user_longitude=None):  # noqa: ANN001
        nonlocal call_count
        call_count += 1
        return _make_chat_response(
            conversation_id=user_id,
            message=f"Răspuns {call_count}: am primit '{message}'",
            suggested_replies=["Altceva?"],
        )

    monkeypatch.setattr("app.api.v1.chat.ChatbotAgent.chat", _mock_chat)

    for i, msg in enumerate(["Prima întrebare", "A doua întrebare"], start=1):
        resp = await customer_client.post("/api/v1/chat/", json={"message": msg})
        assert resp.status_code == 200, f"Message {i} failed with {resp.status_code}: {resp.text}"
        data = resp.json()
        assert isinstance(data.get("message"), str) and len(data["message"]) > 0
        assert "conversation_id" in data

    assert call_count == 2
