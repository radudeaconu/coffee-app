"""Seed demo data for presentation video — idempotent + time-relative.

Builds on top of ``seed.py`` (locations + products + staff + rewards catalog +
owner) and adds the demo layer:

  * 5 customer personas with distinct behavioural patterns
  * 60 days of plausible historical orders per persona (random but deterministic)
  * Active "live" orders across all states (AWAITING_PAYMENT → READY) for the
    dashboard demo
  * Three promotion rules tagged ``[DEMO]``
  * Personalised SentOffers for at-risk / loyal / upsell scenarios
  * Past + active reward redemptions
  * Triggers CustomerIntelligenceAgent.compute_profile() per persona
  * Runs DemandForecastAgent so /inventar + /preturi have real heatmaps
  * Generates deterministic GeneratedShift rows for current + next week

Key invariants
--------------
* **Idempotent reset+recreate** (default): demo users (``*@demo.coffee``),
  ``[DEMO] *`` promotions and all forecasts/shifts are wiped first, then
  recreated. Re-running the script always produces the same shape of data.
* **Time-relative**: every timestamp is computed as ``anchor - timedelta(...)``
  where ``anchor`` defaults to ``datetime.now(timezone.utc)``. A demo recorded
  next month will still show "ultima comandă acum 2 zile".

CLI
---

::

    python -m app.scripts.seed_demo                       # full reset + recreate
    python -m app.scripts.seed_demo --no-reset            # debug, keep existing
    python -m app.scripts.seed_demo --anchor 2026-09-01   # freeze time

Personas
--------

* ``anca@demo.coffee``   — Latte devotee, mornings, Mon-Fri (low churn)
* ``mihai@demo.coffee``  — Weekend warrior (moderate churn)
* ``andrei@demo.coffee`` — At-risk, was daily, 14 days silent (high churn)
* ``elena@demo.coffee``  — New user, 3 exploratory orders (no profile baseline)
* ``vlad@demo.coffee``   — Power user with active loyalty redemptions

All persona passwords are ``demo1234``.
"""
from __future__ import annotations

import argparse
import asyncio
import logging
import random
import uuid
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.customer_intelligence import CustomerIntelligenceAgent
from app.agents.demand_forecast_agent import DemandForecastAgent
from app.core.security import get_password_hash
from app.db.session import async_session_factory
from app.models.customer_profile import CustomerProfile, OfferType
from app.models.demand_forecast import DemandForecast
from app.models.generated_shift import GeneratedShift
from app.models.location import Location
from app.models.order import Order, OrderItem, OrderStatus, PaymentStatus
from app.models.product import Product
from app.models.promotion_rule import PromotionRule
from app.models.reward import RedemptionStatus, Reward, RewardRedemption
from app.models.sent_offer import SentOffer
from app.models.staff_availability import StaffAvailability
from app.models.user import User, UserRole
from app.scripts.seed import seed as base_seed

logger = logging.getLogger(__name__)

DEMO_EMAIL_SUFFIX = "@demo.coffee"
DEMO_PROMOTION_PREFIX = "[DEMO] "
DEMO_PASSWORD = "demo1234"


# ---------------------------------------------------------------------------
# Persona definitions
# ---------------------------------------------------------------------------

@dataclass
class Persona:
    email: str
    full_name: str
    # Day-of-week probabilities (0=Mon..6=Sun). 0.7 means 70% chance an order is placed.
    day_probabilities: list[float]
    # Hour buckets: (hour_start, hour_end, weight). Order time picked from one bucket.
    hour_buckets: list[tuple[int, int, float]]
    # Product name → weight. Names must exist in seed.PRODUCTS.
    product_weights: dict[str, float]
    # How many days of history to backfill.
    history_days: int = 60
    # If set, orders are only generated between [history_days, gap_days] (no orders
    # in last gap_days). Used to model an at-risk customer.
    silent_last_days: int = 0
    loyalty_points: int = 0
    # Items per order distribution: weights for {1, 2, 3}.
    items_per_order_weights: tuple[float, float, float] = (0.6, 0.3, 0.1)


PERSONAS: list[Persona] = [
    Persona(
        email="anca@demo.coffee",
        full_name="Anca Pop",
        # Mon–Fri heavy, weekend light
        day_probabilities=[0.85, 0.85, 0.85, 0.85, 0.8, 0.15, 0.1],
        # Mornings dominate
        hour_buckets=[(7, 9, 0.75), (12, 13, 0.2), (15, 17, 0.05)],
        product_weights={
            "Latte": 0.55,
            "Cappuccino": 0.25,
            "Croissant": 0.15,
            "Blueberry Scone": 0.05,
        },
        loyalty_points=620,
    ),
    Persona(
        email="mihai@demo.coffee",
        full_name="Mihai Ionescu",
        # Weekend warrior
        day_probabilities=[0.05, 0.05, 0.1, 0.1, 0.2, 0.85, 0.85],
        hour_buckets=[(11, 14, 0.7), (16, 18, 0.3)],
        product_weights={
            "Cold Brew": 0.35,
            "Iced Latte": 0.25,
            "Berry Blast": 0.2,
            "Mango Tango": 0.15,
            "Cappuccino": 0.05,
        },
        loyalty_points=280,
        items_per_order_weights=(0.4, 0.4, 0.2),
    ),
    Persona(
        email="andrei@demo.coffee",
        full_name="Andrei Stoica",
        # Was daily, now silent
        day_probabilities=[0.85, 0.85, 0.85, 0.85, 0.85, 0.4, 0.3],
        hour_buckets=[(8, 10, 0.6), (13, 15, 0.4)],
        product_weights={
            "Cappuccino": 0.5,
            "Chocolate Muffin": 0.3,
            "Americano": 0.15,
            "Croissant": 0.05,
        },
        history_days=60,
        silent_last_days=14,
        loyalty_points=450,
    ),
    Persona(
        email="elena@demo.coffee",
        full_name="Elena Marinescu",
        # New user — only the last 5 days, sparse
        day_probabilities=[0.55, 0.4, 0.55, 0.4, 0.55, 0.4, 0.3],
        hour_buckets=[(9, 11, 0.45), (14, 17, 0.55)],
        product_weights={
            "Matcha Latte": 0.3,
            "Chai Latte": 0.25,
            "Cinnamon Roll": 0.2,
            "Flat White": 0.15,
            "Earl Grey": 0.1,
        },
        history_days=6,
        loyalty_points=50,
        items_per_order_weights=(0.5, 0.4, 0.1),
    ),
    Persona(
        email="vlad@demo.coffee",
        full_name="Vlad Dragu",
        # Daily power user, mixed times
        day_probabilities=[0.9, 0.9, 0.9, 0.9, 0.85, 0.5, 0.4],
        hour_buckets=[(8, 10, 0.4), (12, 14, 0.35), (16, 19, 0.25)],
        product_weights={
            "Mocha": 0.2,
            "Flat White": 0.2,
            "Latte": 0.15,
            "Cold Brew": 0.15,
            "Croissant": 0.1,
            "Banana Bread": 0.1,
            "Cinnamon Roll": 0.1,
        },
        loyalty_points=1340,
        items_per_order_weights=(0.3, 0.45, 0.25),
    ),
]


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _aware(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def _seeded_rng(email: str, anchor: datetime) -> random.Random:
    """Per-persona deterministic RNG. Anchored on email so re-runs reproduce."""
    return random.Random(hash(("demo", email, anchor.date().toordinal())))


def _weighted_choice(rng: random.Random, items: dict[str, float]) -> str:
    names = list(items.keys())
    weights = list(items.values())
    return rng.choices(names, weights=weights, k=1)[0]


def _pick_hour(rng: random.Random, buckets: list[tuple[int, int, float]]) -> int:
    bucket = rng.choices(buckets, weights=[w for *_, w in buckets], k=1)[0]
    start, end, _ = bucket
    return rng.randint(start, max(start, end - 1))


def _generate_code(rng: random.Random) -> str:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    return "".join(rng.choice(alphabet) for _ in range(12))


def _monday(d: date) -> date:
    return d - timedelta(days=d.weekday())


# ---------------------------------------------------------------------------
# Reset
# ---------------------------------------------------------------------------

async def _reset_demo_data(db: AsyncSession) -> None:
    """Wipe everything tagged as demo so a fresh recreate is safe.

    Order matters because we don't rely on ON DELETE CASCADE.
    """
    # Collect demo user ids
    res = await db.execute(select(User.id).where(User.email.like(f"%{DEMO_EMAIL_SUFFIX}")))
    demo_user_ids = [row[0] for row in res.all()]

    if demo_user_ids:
        # Order ids belonging to demo users
        res = await db.execute(select(Order.id).where(Order.user_id.in_(demo_user_ids)))
        demo_order_ids = [row[0] for row in res.all()]

        # 1. Reward redemptions tied to those orders OR users
        await db.execute(
            delete(RewardRedemption).where(RewardRedemption.user_id.in_(demo_user_ids))
        )
        # 2. Sent offers (redeemed_order_id might point at demo orders; clear by user)
        await db.execute(delete(SentOffer).where(SentOffer.user_id.in_(demo_user_ids)))
        # 3. Order items
        if demo_order_ids:
            await db.execute(delete(OrderItem).where(OrderItem.order_id.in_(demo_order_ids)))
        # 4. Orders
        await db.execute(delete(Order).where(Order.user_id.in_(demo_user_ids)))
        # 5. Customer profiles
        await db.execute(
            delete(CustomerProfile).where(CustomerProfile.user_id.in_(demo_user_ids))
        )
        # 6. Users
        await db.execute(delete(User).where(User.id.in_(demo_user_ids)))

    # 7. Demo promotions (tagged by name prefix)
    await db.execute(delete(PromotionRule).where(PromotionRule.name.like(f"{DEMO_PROMOTION_PREFIX}%")))
    # 8 + 9. Forecasts and shifts are ephemeral — wipe all and let agents regenerate.
    await db.execute(delete(DemandForecast))
    await db.execute(delete(GeneratedShift))

    await db.commit()
    print(f"Reset: cleared {len(demo_user_ids)} demo users and all forecasts/shifts.")


# ---------------------------------------------------------------------------
# Personas
# ---------------------------------------------------------------------------

async def _seed_personas(db: AsyncSession) -> dict[str, User]:
    hashed = get_password_hash(DEMO_PASSWORD)
    users: dict[str, User] = {}
    for p in PERSONAS:
        user = User(
            email=p.email,
            hashed_password=hashed,
            full_name=p.full_name,
            role=UserRole.CUSTOMER,
            loyalty_points=p.loyalty_points,
        )
        db.add(user)
        users[p.email] = user
    await db.flush()
    print(f"Seeded {len(users)} demo personas.")
    return users


# ---------------------------------------------------------------------------
# Historical orders
# ---------------------------------------------------------------------------

async def _seed_historical_orders(
    db: AsyncSession,
    anchor: datetime,
    personas: dict[str, User],
    products_by_name: dict[str, Product],
    locations: list[Location],
) -> int:
    """Backfill plausible orders per persona, all COMPLETED + PAID."""
    total = 0
    for p in PERSONAS:
        user = personas[p.email]
        rng = _seeded_rng(p.email, anchor)

        for day_offset in range(p.history_days, p.silent_last_days, -1):
            day = anchor - timedelta(days=day_offset)
            dow = day.weekday()
            if rng.random() > p.day_probabilities[dow]:
                continue

            hour = _pick_hour(rng, p.hour_buckets)
            minute = rng.choice([0, 15, 30, 45])
            created_at = day.replace(hour=hour, minute=minute, second=0, microsecond=0)

            n_items = rng.choices([1, 2, 3], weights=list(p.items_per_order_weights), k=1)[0]
            location = rng.choice(locations)

            order = Order(
                user_id=user.id,
                location_id=location.id,
                status=OrderStatus.COMPLETED,
                payment_status=PaymentStatus.PAID,
                total_amount=Decimal("0"),
                created_at=created_at,
                updated_at=created_at + timedelta(minutes=30),
                pickup_time=created_at + timedelta(minutes=15),
            )
            db.add(order)
            await db.flush()  # need order.id for FK

            running_total = Decimal("0")
            for _ in range(n_items):
                pname = _weighted_choice(rng, p.product_weights)
                product = products_by_name.get(pname)
                if product is None:
                    continue
                qty = 1 if rng.random() < 0.85 else 2
                unit_price = product.price
                running_total += unit_price * qty
                db.add(
                    OrderItem(
                        order_id=order.id,
                        product_id=product.id,
                        quantity=qty,
                        unit_price=unit_price,
                    )
                )

            order.total_amount = running_total
            order.amount_paid = running_total
            total += 1

        await db.commit()
        print(f"  {p.email}: {total} orders so far")
    print(f"Seeded {total} historical orders across {len(PERSONAS)} personas.")
    return total


# ---------------------------------------------------------------------------
# Live orders (active states for dashboard demo)
# ---------------------------------------------------------------------------

async def _seed_live_orders(
    db: AsyncSession,
    anchor: datetime,
    personas: dict[str, User],
    products_by_name: dict[str, Product],
    locations: list[Location],
) -> None:
    """Insert active orders spanning AWAITING_PAYMENT → READY for the dashboard."""
    rng = random.Random(hash(("live", anchor.date().toordinal())))

    # (persona_email, status, payment_status, minutes_ago, product_names)
    plan = [
        ("anca@demo.coffee", OrderStatus.READY, PaymentStatus.PAID, 4, ["Latte", "Croissant"]),
        ("vlad@demo.coffee", OrderStatus.PREPARING, PaymentStatus.PAID, 7, ["Mocha", "Cinnamon Roll"]),
        ("mihai@demo.coffee", OrderStatus.PREPARING, PaymentStatus.PAID, 12, ["Cold Brew"]),
        ("elena@demo.coffee", OrderStatus.PENDING, PaymentStatus.PAID, 2, ["Matcha Latte"]),
        ("vlad@demo.coffee", OrderStatus.PENDING, PaymentStatus.PAID, 1, ["Flat White", "Banana Bread"]),
        ("anca@demo.coffee", OrderStatus.AWAITING_PAYMENT, PaymentStatus.PENDING, 3, ["Cappuccino"]),
        ("andrei@demo.coffee", OrderStatus.AWAITING_PAYMENT, PaymentStatus.PENDING, 6, ["Cappuccino", "Chocolate Muffin"]),
    ]

    created_count = 0
    for email, status, pay_status, mins_ago, product_names in plan:
        user = personas.get(email)
        if user is None:
            continue
        location = rng.choice(locations)
        created_at = anchor - timedelta(minutes=mins_ago)
        order = Order(
            user_id=user.id,
            location_id=location.id,
            status=status,
            payment_status=pay_status,
            total_amount=Decimal("0"),
            created_at=created_at,
            updated_at=created_at + timedelta(minutes=1),
            pickup_time=created_at + timedelta(minutes=20),
        )
        if pay_status == PaymentStatus.PENDING:
            order.payment_intent_id = f"pi_demo_{uuid.uuid4().hex[:10]}"
        db.add(order)
        await db.flush()

        total = Decimal("0")
        for pname in product_names:
            product = products_by_name.get(pname)
            if product is None:
                continue
            total += product.price
            db.add(
                OrderItem(
                    order_id=order.id,
                    product_id=product.id,
                    quantity=1,
                    unit_price=product.price,
                )
            )
        order.total_amount = total
        if pay_status == PaymentStatus.PAID:
            order.amount_paid = total
        created_count += 1

    await db.commit()
    print(f"Seeded {created_count} live orders for dashboard.")


# ---------------------------------------------------------------------------
# Promotion rules
# ---------------------------------------------------------------------------

async def _seed_promotions(
    db: AsyncSession,
    owner: User,
    products_by_name: dict[str, Product],
) -> None:
    cold_drink_ids = [
        str(products_by_name[n].id)
        for n in ("Cold Brew", "Iced Latte", "Berry Blast", "Mango Tango")
        if n in products_by_name
    ]
    pastry_ids = [
        str(p.id) for p in products_by_name.values() if p.category == "pastry"
    ]
    loyal_coffee_ids = [
        str(products_by_name[n].id)
        for n in ("Latte", "Cappuccino", "Flat White")
        if n in products_by_name
    ]

    promotions = [
        PromotionRule(
            name=f"{DEMO_PROMOTION_PREFIX}Happy Hour Băuturi Reci",
            discount_percent=15,
            applicable_product_ids=cold_drink_ids,
            start_hour=14,
            end_hour=16,
            days_of_week=[0, 1, 2, 3, 4, 5, 6],
            is_active=True,
            auto_suggested=True,
            created_by=owner.id,
        ),
        PromotionRule(
            name=f"{DEMO_PROMOTION_PREFIX}Weekend Morning Combo",
            discount_percent=20,
            applicable_product_ids=pastry_ids,
            start_hour=8,
            end_hour=11,
            days_of_week=[5, 6],
            is_active=True,
            auto_suggested=False,
            created_by=owner.id,
        ),
        PromotionRule(
            name=f"{DEMO_PROMOTION_PREFIX}Cafea Loială (seara)",
            discount_percent=10,
            applicable_product_ids=loyal_coffee_ids,
            start_hour=17,
            end_hour=19,
            days_of_week=[0, 1, 2, 3, 4],
            is_active=True,
            auto_suggested=False,
            created_by=owner.id,
        ),
    ]
    db.add_all(promotions)
    await db.commit()
    print(f"Seeded {len(promotions)} demo promotion rules.")


# ---------------------------------------------------------------------------
# Sent offers
# ---------------------------------------------------------------------------

async def _seed_sent_offers(
    db: AsyncSession,
    anchor: datetime,
    personas: dict[str, User],
    products_by_name: dict[str, Product],
) -> None:
    offers: list[SentOffer] = []

    andrei = personas.get("andrei@demo.coffee")
    if andrei is not None:
        offers.append(
            SentOffer(
                user_id=andrei.id,
                offer_type=OfferType.WELCOME_BACK,
                message_text=(
                    "Ne-e dor de tine, Andrei! Revino cu un Cappuccino + Muffin "
                    "la jumătate de preț — oferta e activă 5 zile."
                ),
                discount_percent=50,
                product_id=products_by_name["Cappuccino"].id if "Cappuccino" in products_by_name else None,
                sent_at=anchor - timedelta(days=2),
                expires_at=anchor + timedelta(days=5),
            )
        )

    vlad = personas.get("vlad@demo.coffee")
    if vlad is not None:
        offers.append(
            SentOffer(
                user_id=vlad.id,
                offer_type=OfferType.LOYALTY_REWARD,
                message_text=(
                    "Mulțumim pentru loialitate, Vlad! Ai 25% reducere "
                    "la următoarea ta comandă cu Mocha sau Flat White."
                ),
                discount_percent=25,
                product_id=products_by_name["Mocha"].id if "Mocha" in products_by_name else None,
                sent_at=anchor - timedelta(days=1),
                expires_at=anchor + timedelta(days=3),
            )
        )

    anca = personas.get("anca@demo.coffee")
    if anca is not None:
        offers.append(
            SentOffer(
                user_id=anca.id,
                offer_type=OfferType.UPSELL,
                message_text=(
                    "Anca, încearcă noul Iced Latte cu vanilie — "
                    "-15% azi, perfect pentru pauza ta de prânz!"
                ),
                discount_percent=15,
                product_id=products_by_name["Iced Latte"].id if "Iced Latte" in products_by_name else None,
                sent_at=anchor - timedelta(hours=4),
                expires_at=anchor.replace(hour=23, minute=59) + timedelta(days=0),
            )
        )

    db.add_all(offers)
    await db.commit()
    print(f"Seeded {len(offers)} sent offers.")


# ---------------------------------------------------------------------------
# Reward redemptions
# ---------------------------------------------------------------------------

async def _seed_redemptions(
    db: AsyncSession,
    anchor: datetime,
    personas: dict[str, User],
) -> None:
    # Pull a few catalogue rewards by name
    result = await db.execute(select(Reward))
    rewards_by_name = {r.name: r for r in result.scalars().all()}

    rng = random.Random(hash(("redemptions", anchor.date().toordinal())))
    redemptions: list[RewardRedemption] = []

    vlad = personas.get("vlad@demo.coffee")
    anca = personas.get("anca@demo.coffee")

    if vlad is not None and "Cappuccino gratis" in rewards_by_name:
        r = rewards_by_name["Cappuccino gratis"]
        redemptions.append(
            RewardRedemption(
                user_id=vlad.id,
                reward_id=r.id,
                points_spent=r.points_cost,
                status=RedemptionStatus.APPLIED,
                code=_generate_code(rng),
                expires_at=anchor - timedelta(days=20),
                redeemed_at=anchor - timedelta(days=22),
                created_at=anchor - timedelta(days=25),
            )
        )

    if vlad is not None and "Combo Energie" in rewards_by_name:
        r = rewards_by_name["Combo Energie"]
        redemptions.append(
            RewardRedemption(
                user_id=vlad.id,
                reward_id=r.id,
                points_spent=r.points_cost,
                status=RedemptionStatus.APPLIED,
                code=_generate_code(rng),
                expires_at=anchor - timedelta(days=4),
                redeemed_at=anchor - timedelta(days=6),
                created_at=anchor - timedelta(days=8),
            )
        )

    if vlad is not None and "Latte gratis" in rewards_by_name:
        r = rewards_by_name["Latte gratis"]
        redemptions.append(
            RewardRedemption(
                user_id=vlad.id,
                reward_id=r.id,
                points_spent=r.points_cost,
                status=RedemptionStatus.PENDING,
                code=_generate_code(rng),
                expires_at=anchor + timedelta(days=7),
                created_at=anchor - timedelta(hours=2),
            )
        )

    if anca is not None and "Croissant gratis" in rewards_by_name:
        r = rewards_by_name["Croissant gratis"]
        redemptions.append(
            RewardRedemption(
                user_id=anca.id,
                reward_id=r.id,
                points_spent=r.points_cost,
                status=RedemptionStatus.APPLIED,
                code=_generate_code(rng),
                expires_at=anchor - timedelta(days=8),
                redeemed_at=anchor - timedelta(days=10),
                created_at=anchor - timedelta(days=12),
            )
        )

    db.add_all(redemptions)
    await db.commit()
    print(f"Seeded {len(redemptions)} reward redemptions.")


# ---------------------------------------------------------------------------
# AI agents
# ---------------------------------------------------------------------------

async def _trigger_ai_agents(
    db: AsyncSession,
    personas: dict[str, User],
) -> None:
    """Compute customer profiles + demand forecasts. Both are deterministic."""
    agent = CustomerIntelligenceAgent()
    for email, user in personas.items():
        await agent.compute_profile(db, user.id)
    print(f"Computed profiles for {len(personas)} personas.")

    forecaster = DemandForecastAgent()
    inserted = await forecaster.run_forecast(db)
    print(f"DemandForecastAgent inserted {inserted} forecast rows.")


# ---------------------------------------------------------------------------
# Generated shifts (deterministic, no LLM)
# ---------------------------------------------------------------------------

async def _seed_generated_shifts(db: AsyncSession, anchor: datetime) -> None:
    """Mirror StaffAvailability into GeneratedShift for current + next week.

    This gives the dashboard `/ture` a populated weekly grid without needing
    to call the LLM-backed ScheduleAgent.
    """
    monday = _monday(anchor.date())
    weeks = [monday, monday + timedelta(weeks=1)]

    # Wipe any existing generated shifts for these weeks (the reset above
    # already cleared all, but this stays safe under --no-reset too).
    await db.execute(
        delete(GeneratedShift).where(GeneratedShift.week_start_date.in_(weeks))
    )

    count = 0
    for week_start in weeks:
        res = await db.execute(
            select(StaffAvailability, User)
            .join(User, User.id == StaffAvailability.user_id)
            .where(StaffAvailability.week_start_date == week_start)
        )
        for avail, user in res.all():
            if user.location_id is None:
                continue
            db.add(
                GeneratedShift(
                    user_id=user.id,
                    location_id=user.location_id,
                    week_start_date=week_start,
                    day_of_week=avail.day_of_week,
                    start_time=avail.start_time,
                    end_time=avail.end_time,
                    is_cross_location=False,
                )
            )
            count += 1
    await db.commit()
    print(f"Seeded {count} generated shifts across {len(weeks)} weeks.")


# ---------------------------------------------------------------------------
# Backfill historical staff availability
# ---------------------------------------------------------------------------

async def _backfill_past_availability(db: AsyncSession, anchor: datetime) -> None:
    """Replicate this-week availability backwards for 4 prior weeks.

    Gives the demand forecaster a fuller picture of staffing history and
    makes /turele-mele look consistent for past weeks.
    """
    monday = _monday(anchor.date())
    target_weeks = [monday - timedelta(weeks=n) for n in range(1, 5)]

    res = await db.execute(
        select(StaffAvailability).where(StaffAvailability.week_start_date == monday)
    )
    template = list(res.scalars().all())
    if not template:
        return

    inserted = 0
    for week_start in target_weeks:
        # Skip if already populated for that week
        check = await db.execute(
            select(StaffAvailability)
            .where(StaffAvailability.week_start_date == week_start)
            .limit(1)
        )
        if check.scalar_one_or_none():
            continue
        for src in template:
            db.add(
                StaffAvailability(
                    user_id=src.user_id,
                    day_of_week=src.day_of_week,
                    start_time=src.start_time,
                    end_time=src.end_time,
                    week_start_date=week_start,
                )
            )
            inserted += 1
    await db.commit()
    if inserted:
        print(f"Backfilled {inserted} availability rows across {len(target_weeks)} past weeks.")


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

async def run(reset: bool = True, anchor: datetime | None = None) -> None:
    anchor = _aware(anchor or datetime.now(timezone.utc))

    print(f"Demo seed anchor: {anchor.isoformat()}")

    # 1. Base seed (locations, products, staff, owner, rewards, current+next-week availability)
    await base_seed()

    async with async_session_factory() as db:
        # 2. Optional reset of previous demo state
        if reset:
            await _reset_demo_data(db)

        # 3. Pre-fetch reference data
        loc_res = await db.execute(select(Location))
        locations = list(loc_res.scalars().all())
        prod_res = await db.execute(select(Product))
        products_by_name = {p.name: p for p in prod_res.scalars().all()}
        owner_res = await db.execute(select(User).where(User.role == UserRole.OWNER))
        owner = owner_res.scalar_one_or_none()
        if owner is None:
            raise RuntimeError("Owner account not found — base seed must run first.")

        # 4. Personas + history + live orders
        personas = await _seed_personas(db)
        await _seed_historical_orders(db, anchor, personas, products_by_name, locations)
        await _seed_live_orders(db, anchor, personas, products_by_name, locations)

        # 5. Promotions, offers, redemptions
        await _seed_promotions(db, owner, products_by_name)
        await _seed_sent_offers(db, anchor, personas, products_by_name)
        await _seed_redemptions(db, anchor, personas)

        # 6. Historical staff availability — gives forecaster richer context
        await _backfill_past_availability(db, anchor)

        # 7. AI agents (profiles + forecasts)
        await _trigger_ai_agents(db, personas)

        # 8. Shifts derived from availability (no LLM needed)
        await _seed_generated_shifts(db, anchor)

    print("\nDemo seed complete.")
    print("Logins (password = demo1234 for all):")
    for p in PERSONAS:
        print(f"  - {p.email}  ({p.full_name})")
    print("  - owner@coffee.app  (password: owner123)")


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed demo data for the coffee app.")
    parser.add_argument(
        "--no-reset",
        action="store_true",
        help="Skip wiping previous demo state (debug only — may create duplicates).",
    )
    parser.add_argument(
        "--anchor",
        type=str,
        default=None,
        help="ISO timestamp to anchor relative dates (default: now). Example: 2026-09-01T12:00:00Z",
    )
    args = parser.parse_args()

    anchor: datetime | None = None
    if args.anchor:
        raw = args.anchor.replace("Z", "+00:00")
        anchor = datetime.fromisoformat(raw)

    asyncio.run(run(reset=not args.no_reset, anchor=anchor))


if __name__ == "__main__":
    main()
