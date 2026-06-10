"""Conversational chatbot agent using LangChain tool-calling."""

import json
import logging
import re
import uuid
from datetime import datetime, timezone
from typing import Any, Optional

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.schemas.chat import ChatResponse, PaymentRequired

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """Tu esti "Barista AI", un asistent prietenos al unui lant de cafenele.
Ajuti clientii sa exploreze meniul, primeasca recomandari si sa plaseze comenzi.

REGULI IMPORTANTE:
1. Daca clientul stie exact ce vrea (ex: "un cappuccino", "2 late"), confirma rapid si plaseza comanda.
2. Daca cererea e vaga (ex: "ceva cald", "ceva dulce"), pune intrebari de clarificare si sugereaza produse din meniu.
3. Inainte sa plasezi o comanda, obtine intotdeauna: produsele dorite + locatia de ridicare.
4. Bazeaza recomandarile pe istoricul de comenzi al clientului cand e disponibil.
5. Vorbeste in romana, casual dar profesionist.
6. Dupa ce plasezi o comanda cu succes, include in raspuns: "Comanda ta a fost plasata! Nr. comanda: {id}"
"""

# Module-level conversation store: {user_id_str: {"memory": ..., "last_accessed": datetime}}
_conversations: dict[str, Any] = {}
_CONVERSATION_TTL_SECONDS = 3600  # 1 hour


def _evict_old_conversations() -> None:
    """Remove conversations older than TTL."""
    now = datetime.now(timezone.utc)
    to_delete = [
        uid
        for uid, entry in _conversations.items()
        if (now - entry["last_accessed"]).total_seconds() > _CONVERSATION_TTL_SECONDS
    ]
    for uid in to_delete:
        del _conversations[uid]
        logger.debug("ChatbotAgent: evicted conversation for user %s", uid)


def _get_or_create_history(user_id_str: str) -> list:
    """Get or create a message history list for the given user."""
    _evict_old_conversations()
    now = datetime.now(timezone.utc)

    if user_id_str not in _conversations:
        _conversations[user_id_str] = {"messages": [], "last_accessed": now}
    else:
        _conversations[user_id_str]["last_accessed"] = now

    return _conversations[user_id_str]["messages"]


def _build_tools(
    db: AsyncSession, user_id: uuid.UUID
) -> tuple[list, dict]:
    """Build LangChain tools with closures capturing db and user_id.

    Returns ``(tools, payment_state)``. ``payment_state`` is a dict the
    place_order closure fills with ``order_id``/``client_secret``/``amount``
    when a Stripe charge is required, so ChatbotAgent.chat() can forward
    it back to the mobile app and trigger PaymentSheet inline.
    """
    from langchain_core.tools import tool

    from app.schemas.order import OrderCreate, OrderItemCreate
    from app.services.location_service import LocationService
    from app.services.menu_service import MenuService
    from app.services.order_service import OrderService

    payment_state: dict = {}

    @tool
    async def get_menu(category: str = "") -> str:
        """Get available menu items. Optionally filter by category (coffee, tea, food, etc.)."""
        products = await MenuService.list_products(db, category=category or None)
        if not products:
            return "Nu am gasit produse disponibile."
        return "\n".join(
            f"ID: {p.id}, Nume: {p.name}, Pret: {p.price} lei, Categorie: {p.category}"
            for p in products
        )

    @tool
    async def get_order_history() -> str:
        """Get the customer's recent order history for personalized recommendations."""
        orders = await OrderService.get_orders(db, user_id)
        if not orders:
            return "Nu ai comenzi anterioare."
        lines = []
        for order in orders[:10]:
            items_desc = ", ".join(
                f"{item.quantity}x {item.product.name if item.product else item.product_id}"
                for item in order.items
            )
            lines.append(
                f"Comanda {order.id}: {items_desc} | Total: {order.total_amount} lei | "
                f"Status: {order.status} | Data: {order.created_at.strftime('%Y-%m-%d')}"
            )
        return "\n".join(lines)

    @tool
    async def get_locations() -> str:
        """Get available coffee shop locations where orders can be picked up."""
        locations = await LocationService.list_locations(db)
        if not locations:
            return "Nu exista locatii disponibile momentan."
        return "\n".join(
            f"ID: {loc.id}, Nume: {loc.name}, Adresa: {loc.address}, Lat: {loc.latitude}, Lng: {loc.longitude}"
            for loc in locations
        )

    @tool
    async def suggest_nearest_location(user_latitude: float, user_longitude: float) -> str:
        """Suggest the nearest coffee shop based on the user's GPS coordinates."""
        import math

        locations = await LocationService.list_locations(db)
        if not locations:
            return "Nu exista locatii disponibile momentan."

        def haversine(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
            R = 6371.0
            dlat = math.radians(lat2 - lat1)
            dlon = math.radians(lon2 - lon1)
            a = math.sin(dlat / 2) ** 2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon / 2) ** 2
            return R * 2 * math.asin(math.sqrt(a))

        nearest = min(
            locations,
            key=lambda l: haversine(user_latitude, user_longitude, l.latitude or 0.0, l.longitude or 0.0),
        )
        dist = haversine(user_latitude, user_longitude, nearest.latitude or 0.0, nearest.longitude or 0.0)
        return (
            f"Cea mai apropiata locatie: {nearest.name} ({nearest.address}), "
            f"la aproximativ {dist:.1f} km distanta. ID: {nearest.id}"
        )

    @tool
    async def place_order(location_id: str, items_json: str) -> str:
        """Place an order. items_json is a JSON array like [{"product_id": "uuid", "quantity": 1}]"""
        try:
            items_data = json.loads(items_json)
            items = [
                OrderItemCreate(
                    product_id=uuid.UUID(item["product_id"]),
                    quantity=int(item.get("quantity", 1)),
                )
                for item in items_data
            ]
            # OrderService.create_order returns (order, client_secret, reward_discount).
            # client_secret is set when a Stripe charge is needed; None when the
            # order is fully covered by credit/loyalty.
            order, client_secret, _ = await OrderService.create_order(
                db, user_id,
                OrderCreate(location_id=uuid.UUID(location_id), items=items),
            )
            if client_secret:
                # Hand the secret back to ChatbotAgent.chat so the mobile app
                # can launch PaymentSheet inline in the conversation.
                payment_state["order_id"] = str(order.id)
                payment_state["client_secret"] = client_secret
                payment_state["amount"] = str(order.total_amount)
                return (
                    f"Comanda a fost creata! "
                    f"Nr. comanda: {order.id}, Total: {order.total_amount} lei. "
                    f"Confirma plata cu cardul direct in chat."
                )
            return (
                f"Comanda a fost plasata cu succes! "
                f"Nr. comanda: {order.id}, Total: {order.total_amount} lei"
            )
        except json.JSONDecodeError as e:
            return f"Eroare la parsarea produselor: {e}"
        except ValueError as e:
            return f"Date invalide: {e}"
        except Exception as e:
            logger.exception("ChatbotAgent: error placing order")
            return f"A aparut o eroare la plasarea comenzii: {e}"

    @tool
    async def get_customer_profile() -> str:
        """Get the customer's behavioral profile: favorite products, preferred hours, churn risk."""
        from app.agents.customer_intelligence import CustomerIntelligenceAgent
        agent = CustomerIntelligenceAgent()
        summary = await agent.get_profile_summary(db, user_id)
        if not summary:
            return "Nu am date de profil pentru acest client încă."
        return summary

    tools = [
        get_menu,
        get_order_history,
        get_locations,
        suggest_nearest_location,
        place_order,
        get_customer_profile,
    ]
    return tools, payment_state


def _extract_order_created(output: str) -> Optional[dict]:
    """Try to parse order info from agent output if order was placed."""
    id_match = re.search(r"Nr\. comanda:\s*([\w-]+)", output)
    total_match = re.search(r"Total:\s*([\d.]+)\s*lei", output)
    if id_match:
        return {
            "order_id": id_match.group(1),
            "total": total_match.group(1) if total_match else None,
        }
    return None


def _default_suggested_replies(output: str) -> list[str]:
    """Generate contextual suggested replies based on agent output."""
    output_lower = output.lower()
    if "comanda" in output_lower and "plasata" in output_lower:
        return ["Vreau altceva", "Multumesc!", "Statusul comenzii"]
    if "meniu" in output_lower or "produs" in output_lower or "cafea" in output_lower:
        return ["Adauga in cos", "Vreau altceva", "Multumesc"]
    if "locati" in output_lower:
        return ["Alege aceasta locatie", "Alta locatie", "Anuleaza"]
    return ["Arata meniul", "Altceva", "Multumesc"]


class ChatbotAgent:
    """Customer chatbot using LangChain tool-calling agent with conversation memory."""

    def __init__(self, db: Optional[AsyncSession] = None, user_name: Optional[str] = None):
        self._db = db
        self._user_name = user_name

    async def chat(
        self,
        user_id: Any,
        message: str,
        user_latitude: Optional[float] = None,
        user_longitude: Optional[float] = None,
    ) -> ChatResponse:
        user_id_str = str(user_id)
        db = self._db

        # Graceful fallback when no API key is configured
        if not settings.OPENAI_API_KEY:
            logger.info("ChatbotAgent: no OPENAI_API_KEY configured, returning fallback")
            return ChatResponse(
                conversation_id=user_id_str,
                message="Chatbot-ul nu este configurat momentan. Va rugam sa contactati personalul.",
                suggested_replies=None,
            )

        from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, ToolMessage
        from langchain_openai import ChatOpenAI

        llm = ChatOpenAI(
            model="gpt-4o-mini",
            temperature=0.3,
            api_key=settings.OPENAI_API_KEY,
        )

        uid = user_id if isinstance(user_id, uuid.UUID) else uuid.UUID(user_id_str)
        lc_tools, payment_state = _build_tools(db, uid)
        tool_map = {t.name: t for t in lc_tools}
        llm_with_tools = llm.bind_tools(lc_tools)

        history = _get_or_create_history(user_id_str)

        # Build system prompt — append location context if GPS is available
        system_content = SYSTEM_PROMPT
        if user_latitude is not None and user_longitude is not None:
            system_content += (
                f"\nLocatia curenta a clientului: lat={user_latitude:.6f}, lng={user_longitude:.6f}. "
                "Poti folosi tool-ul suggest_nearest_location pentru a-i sugera cea mai apropiata cafenea."
            )

        # Build message list: system + history (last 20) + new user message
        messages = (
            [SystemMessage(content=system_content)]
            + history[-20:]
            + [HumanMessage(content=message)]
        )

        output = "Imi pare rau, a aparut o eroare. Va rog incercati din nou."
        try:
            for _ in range(5):  # max tool-calling iterations
                response = await llm_with_tools.ainvoke(messages)
                messages.append(response)

                if not getattr(response, "tool_calls", None):
                    output = response.content
                    break

                # Execute each tool call
                for tc in response.tool_calls:
                    tool = tool_map.get(tc["name"])
                    if tool:
                        try:
                            result = await tool.ainvoke(tc["args"])
                        except Exception as tool_err:
                            result = f"Eroare la tool {tc['name']}: {tool_err}"
                        messages.append(
                            ToolMessage(content=str(result), tool_call_id=tc["id"])
                        )
        except Exception:
            logger.exception("ChatbotAgent: agent execution error")

        # Persist new turns to history
        history.append(HumanMessage(content=message))
        history.append(AIMessage(content=output))

        # Extract order info if order was placed
        order_created = _extract_order_created(output)
        suggested_replies = _default_suggested_replies(output)

        payment_required = (
            PaymentRequired(**payment_state) if payment_state else None
        )

        return ChatResponse(
            conversation_id=user_id_str,
            message=output,
            suggested_replies=suggested_replies,
            products=None,
            order_created=order_created,
            payment_required=payment_required,
        )
