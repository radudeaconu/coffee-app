"""CustomerIntelligenceAgent — deterministic profiling + churn scoring + LLM offer generation.

Pipeline:
  1. compute_profile()  — SQL aggregations, 0 tokens, called after every completed order.
  2. score_churn()      — deterministic rule (1.5x normal frequency), 0 tokens.
  3. generate_offer()   — LLM gpt-4o-mini, ~580 tokens, called only for at-risk customers.
"""

import logging
import uuid
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

logger = logging.getLogger(__name__)

# Churn risk threshold: flag customer when gap > CHURN_MULTIPLIER * normal frequency
CHURN_MULTIPLIER = 1.5
# Minimum orders required to compute a meaningful profile
MIN_ORDERS_FOR_PROFILE = 1
# How long a featured-rewards selection is reused before being recomputed.
FEATURED_REWARDS_TTL_SECONDS = 6 * 60 * 60  # 6h
FEATURED_REWARDS_COUNT = 2

# In-memory cache keyed by user_id → (expires_at, list[FeaturedRewardEntry]).
# Survives the lifetime of the process; cleared by deploys. Keeps the LLM
# bill predictable when the rewards screen is opened repeatedly.
_featured_cache: dict[uuid.UUID, tuple[datetime, list]] = {}


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

def _hour_label(hour: Optional[int]) -> str:
    if hour is None:
        return "oricând"
    if hour <= 10:
        return "dimineți"
    if hour <= 14:
        return "la prânz"
    if hour <= 18:
        return "după-amiaza"
    return "seara"


def _days_label(days: Optional[list]) -> str:
    if not days:
        return "oricând"
    day_set = set(days)
    weekdays = {0, 1, 2, 3, 4}
    weekend = {5, 6}
    if weekdays.issubset(day_set):
        return "luni–vineri"
    if weekend.issubset(day_set):
        return "weekend"
    if len(day_set) <= 2:
        names = ["luni", "marți", "miercuri", "joi", "vineri", "sâmbătă", "duminică"]
        return ", ".join(names[d] for d in sorted(day_set))
    return "oricând"


def _compute_churn_score(
    last_order_date: Optional[datetime],
    visit_frequency_days: Optional[float],
) -> float:
    """Deterministic churn risk score in [0.0, 1.0]."""
    if last_order_date is None:
        return 0.0
    now = datetime.now(timezone.utc)
    if last_order_date.tzinfo is None:
        last_order_date = last_order_date.replace(tzinfo=timezone.utc)
    days_since = (now - last_order_date).total_seconds() / 86400.0
    if days_since < 7:
        return 0.0
    if not visit_frequency_days or visit_frequency_days <= 0:
        # No frequency baseline — use 30 days as default threshold
        threshold = 30.0
    else:
        threshold = CHURN_MULTIPLIER * visit_frequency_days
    if days_since <= threshold:
        return 0.0
    # Linearly scale from threshold to 2*threshold → 0.0 to 1.0
    score = (days_since - threshold) / max(threshold, 1.0)
    return round(min(score, 1.0), 4)


# ---------------------------------------------------------------------------
# Agent class
# ---------------------------------------------------------------------------

class CustomerIntelligenceAgent:
    """Builds and updates customer profiles from order history (deterministic)."""

    async def compute_profile(self, db: AsyncSession, user_id: uuid.UUID) -> None:
        """Compute and upsert a CustomerProfile for the given user from their order history."""
        from app.models.order import Order, OrderItem, OrderStatus
        from app.models.product import Product
        from app.models.customer_profile import CustomerProfile

        # Fetch all non-cancelled orders with items + products
        result = await db.execute(
            select(Order)
            .where(Order.user_id == user_id)
            .where(Order.status != OrderStatus.CANCELLED)
            .options(selectinload(Order.items).selectinload(OrderItem.product))
            .order_by(Order.created_at.asc())
        )
        orders = list(result.scalars().all())

        if len(orders) < MIN_ORDERS_FOR_PROFILE:
            return

        # --- Aggregate in Python for SQLite compatibility ---
        total_orders = len(orders)
        total_spent = float(sum(o.total_amount for o in orders))
        avg_order_value = total_spent / total_orders

        last_order_date = orders[-1].created_at

        # Visit frequency: avg days between consecutive orders
        if total_orders >= 2:
            deltas = []
            for i in range(1, len(orders)):
                t1 = orders[i - 1].created_at
                t2 = orders[i].created_at
                if t1.tzinfo is None:
                    t1 = t1.replace(tzinfo=timezone.utc)
                if t2.tzinfo is None:
                    t2 = t2.replace(tzinfo=timezone.utc)
                delta_days = (t2 - t1).total_seconds() / 86400.0
                if delta_days > 0:
                    deltas.append(delta_days)
            visit_frequency_days = sum(deltas) / len(deltas) if deltas else None
        else:
            visit_frequency_days = None

        # Favorite products (by total quantity ordered)
        product_qty: Counter = Counter()
        category_qty: Counter = Counter()
        for order in orders:
            for item in order.items:
                product_qty[str(item.product_id)] += item.quantity
                if item.product and item.product.category:
                    category_qty[item.product.category] += item.quantity

        favorite_product_ids = [pid for pid, _ in product_qty.most_common(5)]
        favorite_category = category_qty.most_common(1)[0][0] if category_qty else None

        # Preferred hours (0–23)
        hour_counts: Counter = Counter()
        day_counts: Counter = Counter()
        for order in orders:
            ts = order.created_at
            if ts.tzinfo is None:
                ts = ts.replace(tzinfo=timezone.utc)
            hour_counts[ts.hour] += 1
            day_counts[ts.weekday()] += 1  # 0=Mon, 6=Sun

        if hour_counts:
            # Find the "center of mass" hour range (top-2 most common hours)
            top_hours = sorted(hour_counts.keys(), key=lambda h: -hour_counts[h])[:2]
            preferred_hour_start = min(top_hours)
            preferred_hour_end = max(top_hours)
        else:
            preferred_hour_start = preferred_hour_end = None

        if day_counts:
            # All days with at least 20% of max count
            max_count = max(day_counts.values())
            preferred_days = sorted(d for d, c in day_counts.items() if c >= 0.2 * max_count)
        else:
            preferred_days = None

        # Churn risk
        churn_risk_score = _compute_churn_score(last_order_date, visit_frequency_days)

        # Segment label
        top_product_name = None
        if favorite_product_ids:
            for order in reversed(orders):
                for item in order.items:
                    if str(item.product_id) == favorite_product_ids[0] and item.product:
                        top_product_name = item.product.name
                        break
                if top_product_name:
                    break
        segment_label = (
            f"{top_product_name or favorite_category or 'Client'} devotee, "
            f"{_hour_label(preferred_hour_start)}, "
            f"{_days_label(preferred_days)}"
        )

        # Upsert CustomerProfile
        existing = await db.execute(
            select(CustomerProfile).where(CustomerProfile.user_id == user_id)
        )
        profile = existing.scalar_one_or_none()

        if profile is None:
            profile = CustomerProfile(user_id=user_id)
            db.add(profile)

        profile.favorite_product_ids = favorite_product_ids
        profile.favorite_category = favorite_category
        profile.preferred_hour_start = preferred_hour_start
        profile.preferred_hour_end = preferred_hour_end
        profile.preferred_days = preferred_days
        profile.avg_order_value = round(avg_order_value, 2)
        profile.total_orders = total_orders
        profile.total_spent = round(total_spent, 2)
        profile.visit_frequency_days = round(visit_frequency_days, 2) if visit_frequency_days else None
        profile.last_order_date = last_order_date
        profile.churn_risk_score = churn_risk_score
        profile.segment_label = segment_label
        profile.updated_at = datetime.now(timezone.utc)

        await db.commit()
        logger.info(
            "CustomerIntelligenceAgent: updated profile for user %s (churn_risk=%.2f, segment=%s)",
            user_id,
            churn_risk_score,
            segment_label,
        )

    async def scan_churn_and_generate_offers(self, db: AsyncSession) -> int:
        """Daily cron: score all customers, generate LLM offers for at-risk ones.

        Returns number of offers sent.
        """
        from app.models.customer_profile import CustomerProfile
        from app.models.user import User, UserRole

        # Get all customer profiles with churn_risk > 0.3 and a push_token
        result = await db.execute(
            select(CustomerProfile, User)
            .join(User, User.id == CustomerProfile.user_id)
            .where(User.role == UserRole.CUSTOMER)
            .where(User.is_active == True)
            .where(CustomerProfile.churn_risk_score > 0.3)
        )
        rows = result.all()

        sent = 0
        for profile, user in rows:
            try:
                await self._send_churn_offer(db, profile, user)
                sent += 1
            except Exception:
                logger.exception("CustomerIntelligenceAgent: failed to generate offer for user %s", user.id)

        logger.info("CustomerIntelligenceAgent: sent %d churn offers", sent)
        return sent

    async def _send_churn_offer(self, db: AsyncSession, profile, user) -> None:
        """Generate a personalized LLM offer message and send push notification."""
        from datetime import timedelta

        from app.core.config import settings
        from app.models.customer_profile import OfferType
        from app.models.sent_offer import SentOffer
        from app.models.product import Product
        from app.services.notification_service import NotificationService

        # Check if we already sent an offer in the last 7 days
        from app.models.sent_offer import SentOffer as SO
        recent = await db.execute(
            select(SO)
            .where(SO.user_id == user.id)
            .where(SO.sent_at >= datetime.now(timezone.utc) - timedelta(days=7))
            .limit(1)
        )
        if recent.scalar_one_or_none():
            return  # Already sent offer this week

        # Resolve favorite product name
        favorite_product_name = None
        discount_percent = 20
        product_id = None
        if profile.favorite_product_ids:
            pid = uuid.UUID(profile.favorite_product_ids[0]) if isinstance(profile.favorite_product_ids[0], str) else profile.favorite_product_ids[0]
            prod_result = await db.execute(select(Product).where(Product.id == pid))
            product = prod_result.scalar_one_or_none()
            if product:
                favorite_product_name = product.name
                product_id = product.id

        # Generate message — LLM if configured, fallback if not
        message = await self._generate_offer_message(
            user_name=user.full_name,
            favorite_product=favorite_product_name,
            favorite_category=profile.favorite_category,
            discount_percent=discount_percent,
            settings=settings,
        )

        # Persist offer
        offer = SentOffer(
            user_id=user.id,
            offer_type=OfferType.WELCOME_BACK,
            message_text=message,
            discount_percent=discount_percent,
            product_id=product_id,
            expires_at=datetime.now(timezone.utc) + timedelta(days=3),
        )
        db.add(offer)
        await db.commit()

        # Send push notification if user has a token
        if user.push_token:
            await NotificationService.send_push(
                token=user.push_token,
                title="Ne-e dor de tine! ☕",
                body=message,
            )

    async def _generate_offer_message(
        self,
        user_name: str,
        favorite_product: Optional[str],
        favorite_category: Optional[str],
        discount_percent: int,
        settings,
    ) -> str:
        """Generate personalized offer message. Uses LLM if configured, else deterministic fallback."""
        if not settings.OPENAI_API_KEY:
            # Deterministic fallback
            product_ref = favorite_product or favorite_category or "o cafea"
            return (
                f"Ne-e dor de tine, {user_name.split()[0]}! "
                f"Revino și bucură-te de {discount_percent}% reducere la {product_ref} — ofertă valabilă 3 zile."
            )

        try:
            from langchain_openai import ChatOpenAI
            from langchain_core.messages import HumanMessage, SystemMessage

            llm = ChatOpenAI(model="gpt-4o-mini", temperature=0.7, api_key=settings.OPENAI_API_KEY)
            prompt = (
                f"Scrie un mesaj scurt de push notification (max 120 caractere) în română "
                f"pentru un client al unui lanț de cafenele care nu a mai comandat de câteva zile.\n"
                f"Client: {user_name.split()[0]}\n"
                f"Produsul preferat: {favorite_product or favorite_category or 'cafea'}\n"
                f"Reducere oferită: {discount_percent}%\n"
                f"Ton: prietenos, cald, fără emoji exagerate."
            )
            response = await llm.ainvoke([
                SystemMessage(content="Ești copywriter pentru un lanț de cafenele românesc."),
                HumanMessage(content=prompt),
            ])
            return response.content.strip()[:250]
        except Exception:
            logger.exception("CustomerIntelligenceAgent: LLM offer generation failed, using fallback")
            product_ref = favorite_product or favorite_category or "o cafea"
            return (
                f"Ne-e dor de tine, {user_name.split()[0]}! "
                f"Revino și bucură-te de {discount_percent}% reducere la {product_ref} — ofertă valabilă 3 zile."
            )

    async def generate_featured_rewards(
        self, db: AsyncSession, user_id: uuid.UUID
    ) -> list[dict]:
        """Return up to FEATURED_REWARDS_COUNT personalised rewards for a user.

        Each item is a dict: {reward, personalized_name, personalized_description}.
        Caller is responsible for wrapping into the API response shape.
        """
        from app.models.customer_profile import CustomerProfile
        from app.models.reward import Reward
        from app.models.user import User

        # Cache hit?
        cached = _featured_cache.get(user_id)
        now = datetime.now(timezone.utc)
        if cached and cached[0] > now:
            return cached[1]

        # Load active catalog
        result = await db.execute(select(Reward).where(Reward.is_active == True))  # noqa: E712
        rewards = list(result.scalars().all())
        if not rewards:
            return []

        # Load profile + user
        prof_result = await db.execute(
            select(CustomerProfile).where(CustomerProfile.user_id == user_id)
        )
        profile = prof_result.scalar_one_or_none()
        user_result = await db.execute(select(User).where(User.id == user_id))
        user = user_result.scalar_one_or_none()
        if not user:
            return []

        # Deterministic scoring: prefer rewards that include the user's favorite
        # product or category, prefer rewards that are reachable now, lightly
        # tie-break by cheaper-first so brand-new users see something attainable.
        favorite_pid_set: set[str] = set()
        if profile and profile.favorite_product_ids:
            favorite_pid_set = {str(p) for p in profile.favorite_product_ids}
        favorite_category = (profile.favorite_category if profile else None)
        avg_order_value = (profile.avg_order_value if profile else None) or 0.0

        # Pull product map once for category matching
        from app.models.product import Product

        all_product_ids: set[uuid.UUID] = set()
        for r in rewards:
            for pid in r.product_ids or []:
                try:
                    all_product_ids.add(uuid.UUID(pid) if isinstance(pid, str) else pid)
                except (ValueError, TypeError):
                    continue
        prod_result = await db.execute(select(Product).where(Product.id.in_(all_product_ids)))
        products_by_id: dict[uuid.UUID, Product] = {p.id: p for p in prod_result.scalars().all()}

        def score(reward: Reward) -> float:
            s = 0.0
            reward_pids = {str(pid) for pid in (reward.product_ids or [])}
            # Strong signal: catalog contains the user's favorite product
            if favorite_pid_set and reward_pids & favorite_pid_set:
                s += 5.0
            # Medium signal: category match
            if favorite_category:
                for pid in reward.product_ids or []:
                    try:
                        key = uuid.UUID(pid) if isinstance(pid, str) else pid
                    except (ValueError, TypeError):
                        continue
                    p = products_by_id.get(key)
                    if p and p.category == favorite_category:
                        s += 2.0
                        break
            # Reachability boost: reward is affordable right now
            if user.loyalty_points >= reward.points_cost:
                s += 1.5
            # Avg-order-value alignment: bundle rewards for users who spend more
            if avg_order_value >= 10 and reward.kind.value == "bundle":
                s += 0.5
            # Tie-break: cheaper rewards score slightly higher so new users see
            # something reachable instead of always the most expensive bundle.
            s += max(0.0, 1.0 - reward.points_cost / 1000.0)
            return s

        ranked = sorted(rewards, key=score, reverse=True)[:FEATURED_REWARDS_COUNT]

        # Optionally rewrite the copy with the LLM. Falls back to catalog copy.
        from app.core.config import settings

        entries: list[dict] = []
        for r in ranked:
            personalized_name = r.name
            personalized_description = r.description
            reason = self._featured_reason(r, profile, products_by_id)
            if settings.OPENAI_API_KEY:
                try:
                    personalized_name, personalized_description = await self._rewrite_reward_copy(
                        user_name=user.full_name,
                        profile=profile,
                        reward=r,
                        settings=settings,
                    )
                except Exception:
                    logger.exception(
                        "generate_featured_rewards: LLM rewrite failed for reward %s", r.id
                    )
            entries.append(
                {
                    "reward": r,
                    "personalized_name": personalized_name,
                    "personalized_description": personalized_description,
                    "reason": reason,
                }
            )

        _featured_cache[user_id] = (
            now + timedelta(seconds=FEATURED_REWARDS_TTL_SECONDS),
            entries,
        )
        return entries

    @staticmethod
    def _featured_reason(reward, profile, products_by_id) -> str:
        if not profile:
            return "Recomandare pentru tine"
        reward_pids = {str(pid) for pid in (reward.product_ids or [])}
        if profile.favorite_product_ids:
            favorites = {str(p) for p in profile.favorite_product_ids}
            overlap = reward_pids & favorites
            if overlap:
                # Resolve a product name for nicer copy.
                for pid in overlap:
                    try:
                        key = uuid.UUID(pid)
                    except (ValueError, TypeError):
                        continue
                    p = products_by_id.get(key)
                    if p:
                        return f"Pentru ca iti place {p.name}"
                return "Bazat pe comenzile tale"
        if profile.favorite_category:
            return f"Bazat pe preferinta ta pentru {profile.favorite_category}"
        return "Recomandare pentru tine"

    async def _rewrite_reward_copy(
        self, user_name: str, profile, reward, settings
    ) -> tuple[str, str | None]:
        """Return (name, description) personalized via LLM. Caller handles errors."""
        from langchain_openai import ChatOpenAI
        from langchain_core.messages import HumanMessage, SystemMessage

        llm = ChatOpenAI(model="gpt-4o-mini", temperature=0.7, api_key=settings.OPENAI_API_KEY)
        first_name = user_name.split()[0] if user_name else "client"
        segment = profile.segment_label if profile else "client nou"
        prompt = (
            "Personalizeaza copy-ul pentru o oferta de fidelizare a unui lant de cafenele.\n"
            f"Client: {first_name} ({segment})\n"
            f"Recompensa: {reward.name} - {reward.description or ''}\n"
            f"Cost: {reward.points_cost} puncte\n\n"
            "Returneaza pe doua linii: prima linie un titlu scurt (max 40 caractere) "
            "in romana, a doua linie un subtitlu (max 90 caractere) care explica de ce "
            "se potriveste cu acest client. Fara emoji."
        )
        response = await llm.ainvoke([
            SystemMessage(content="Esti copywriter pentru un lant de cafenele romanesc."),
            HumanMessage(content=prompt),
        ])
        text = (response.content or "").strip()
        lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
        if not lines:
            return reward.name, reward.description
        title = lines[0][:80]
        subtitle = lines[1][:200] if len(lines) > 1 else reward.description
        return title, subtitle

    async def get_profile_summary(self, db: AsyncSession, user_id: uuid.UUID) -> Optional[str]:
        """Return a human-readable profile summary for the chatbot tool."""
        from app.models.customer_profile import CustomerProfile
        from app.models.product import Product

        result = await db.execute(
            select(CustomerProfile).where(CustomerProfile.user_id == user_id)
        )
        profile = result.scalar_one_or_none()
        if not profile:
            return None

        lines = [f"Segment: {profile.segment_label}"]
        if profile.favorite_product_ids:
            lines.append(f"Comenzi totale: {profile.total_orders}")
        if profile.avg_order_value:
            lines.append(f"Valoare medie comandă: {profile.avg_order_value:.2f} lei")
        if profile.visit_frequency_days:
            lines.append(f"Frecvență vizite: la ~{profile.visit_frequency_days:.0f} zile")
        return "\n".join(lines)
