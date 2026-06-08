"""Smoke test for the demo seed script.

Runs the full ``seed_demo.run()`` flow against the SQLite test engine by
monkey-patching the session factory in both ``seed`` and ``seed_demo``.
Catches regressions in:
  * the reset → recreate idempotency loop
  * FK ordering inside ``_reset_demo_data``
  * persona / order / promotion / offer wiring against the live schema
"""

from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import func, select

from app.models.customer_profile import CustomerProfile
from app.models.demand_forecast import DemandForecast
from app.models.generated_shift import GeneratedShift
from app.models.order import Order, OrderStatus
from app.models.promotion_rule import PromotionRule
from app.models.reward import RewardRedemption
from app.models.sent_offer import SentOffer
from app.models.user import User

from tests.conftest import async_session_test


@pytest.fixture
def patch_session_factory(monkeypatch):
    """Point both seed scripts at the test SQLite session factory."""
    monkeypatch.setattr("app.scripts.seed.async_session_factory", async_session_test)
    monkeypatch.setattr("app.scripts.seed_demo.async_session_factory", async_session_test)


async def _count(session_factory, model) -> int:
    async with session_factory() as db:
        res = await db.execute(select(func.count()).select_from(model))
        return res.scalar_one()


async def _count_where(session_factory, model, clause) -> int:
    async with session_factory() as db:
        res = await db.execute(select(func.count()).select_from(model).where(clause))
        return res.scalar_one()


async def test_seed_demo_runs_end_to_end(patch_session_factory):
    from app.scripts import seed_demo

    anchor = datetime(2026, 6, 8, 12, 0, tzinfo=timezone.utc)
    await seed_demo.run(reset=True, anchor=anchor)

    # 5 personas exist
    demo_users = await _count_where(async_session_test, User, User.email.like("%@demo.coffee"))
    assert demo_users == 5

    # Each persona got a CustomerProfile (at least one is computed; Andrei may
    # legitimately produce one only when he has past orders — which he does)
    profile_count = await _count(async_session_test, CustomerProfile)
    assert profile_count >= 4  # Elena has very few orders but still ≥1

    # Historical + live orders combined
    order_count = await _count(async_session_test, Order)
    assert order_count > 100, f"expected backfill of >100 orders, got {order_count}"

    # Live orders span active statuses
    async with async_session_test() as db:
        active_states = await db.execute(
            select(Order.status).where(
                Order.status.in_(
                    [
                        OrderStatus.AWAITING_PAYMENT,
                        OrderStatus.PENDING,
                        OrderStatus.PREPARING,
                        OrderStatus.READY,
                    ]
                )
            )
        )
        live_statuses = {row[0] for row in active_states.all()}
        assert OrderStatus.READY in live_statuses
        assert OrderStatus.PREPARING in live_statuses
        assert OrderStatus.AWAITING_PAYMENT in live_statuses

    # Three [DEMO] promotions
    promo_count = await _count_where(
        async_session_test, PromotionRule, PromotionRule.name.like("[DEMO] %")
    )
    assert promo_count == 3

    # Sent offers cover the three intended scenarios
    offer_count = await _count(async_session_test, SentOffer)
    assert offer_count == 3

    # Reward redemptions exist (Vlad + Anca)
    redemption_count = await _count(async_session_test, RewardRedemption)
    assert redemption_count >= 3

    # Demand forecasts populated
    forecast_count = await _count(async_session_test, DemandForecast)
    assert forecast_count > 0, "DemandForecastAgent should populate forecasts"

    # Generated shifts derived from availability
    shift_count = await _count(async_session_test, GeneratedShift)
    assert shift_count > 0, "GeneratedShift should be backfilled from availability"


async def test_seed_demo_is_idempotent(patch_session_factory):
    """Running twice produces the same shape — counts must stay stable."""
    from app.scripts import seed_demo

    anchor = datetime(2026, 6, 8, 12, 0, tzinfo=timezone.utc)
    await seed_demo.run(reset=True, anchor=anchor)
    first_users = await _count_where(async_session_test, User, User.email.like("%@demo.coffee"))
    first_orders = await _count(async_session_test, Order)
    first_promos = await _count_where(
        async_session_test, PromotionRule, PromotionRule.name.like("[DEMO] %")
    )

    await seed_demo.run(reset=True, anchor=anchor)
    second_users = await _count_where(async_session_test, User, User.email.like("%@demo.coffee"))
    second_orders = await _count(async_session_test, Order)
    second_promos = await _count_where(
        async_session_test, PromotionRule, PromotionRule.name.like("[DEMO] %")
    )

    assert first_users == second_users == 5
    assert first_promos == second_promos == 3
    # Order count is deterministic per anchor (rng seeded on email + anchor date)
    assert first_orders == second_orders


async def test_seed_demo_anchor_controls_timestamps(patch_session_factory):
    """Switching the anchor shifts the entire history backwards."""
    from app.scripts import seed_demo

    far_anchor = datetime(2026, 9, 1, 12, 0, tzinfo=timezone.utc)
    await seed_demo.run(reset=True, anchor=far_anchor)

    async with async_session_test() as db:
        res = await db.execute(select(func.max(Order.created_at)))
        max_created = res.scalar_one()

    assert max_created is not None
    # The most recent order can't be in the future relative to the chosen anchor
    if max_created.tzinfo is None:
        max_created = max_created.replace(tzinfo=timezone.utc)
    assert max_created <= far_anchor + timedelta(minutes=1)
    # And the historical span should be at least a week behind the anchor
    assert max_created >= far_anchor - timedelta(days=70)
