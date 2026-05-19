"""Tests for CustomerIntelligenceAgent.generate_featured_rewards + /rewards/featured."""

from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents import customer_intelligence as ci_module
from app.agents.customer_intelligence import CustomerIntelligenceAgent
from app.models.customer_profile import CustomerProfile
from app.models.product import Product
from app.models.reward import Reward, RewardKind
from app.models.user import User


@pytest.fixture(autouse=True)
def clear_featured_cache():
    """Cache is module-level — wipe between tests to keep them independent."""
    ci_module._featured_cache.clear()
    yield
    ci_module._featured_cache.clear()


@pytest.fixture
async def coffee_and_pastry(db_session: AsyncSession):
    coffee = Product(name="Cappuccino", price=Decimal("4.00"), category="coffee", is_available=True)
    pastry = Product(name="Croissant", price=Decimal("3.50"), category="pastry", is_available=True)
    db_session.add_all([coffee, pastry])
    await db_session.commit()
    await db_session.refresh(coffee)
    await db_session.refresh(pastry)
    return coffee, pastry


@pytest.fixture
async def reward_catalog(db_session: AsyncSession, coffee_and_pastry):
    coffee, pastry = coffee_and_pastry
    cheap_coffee = Reward(
        name="Cappuccino gratis",
        points_cost=80,
        kind=RewardKind.SINGLE,
        product_ids=[str(coffee.id)],
        sort_order=1,
    )
    cheap_pastry = Reward(
        name="Croissant gratis",
        points_cost=60,
        kind=RewardKind.SINGLE,
        product_ids=[str(pastry.id)],
        sort_order=2,
    )
    bundle = Reward(
        name="Combo dimineata",
        points_cost=200,
        kind=RewardKind.BUNDLE,
        product_ids=[str(coffee.id), str(pastry.id)],
        sort_order=3,
    )
    db_session.add_all([cheap_coffee, cheap_pastry, bundle])
    await db_session.commit()
    for r in (cheap_coffee, cheap_pastry, bundle):
        await db_session.refresh(r)
    return cheap_coffee, cheap_pastry, bundle


async def test_featured_prefers_favorite_product(
    db_session: AsyncSession,
    customer_user: User,
    coffee_and_pastry,
    reward_catalog,
):
    coffee, _ = coffee_and_pastry
    profile = CustomerProfile(
        user_id=customer_user.id,
        favorite_product_ids=[str(coffee.id)],
        favorite_category="coffee",
        total_orders=5,
        total_spent=20.0,
        avg_order_value=4.0,
        segment_label="Cappuccino devotee",
    )
    db_session.add(profile)
    await db_session.commit()

    agent = CustomerIntelligenceAgent()
    entries = await agent.generate_featured_rewards(db_session, customer_user.id)
    assert len(entries) == 2
    # The cappuccino-only reward must be in the top 2 (highest score: favorite product match).
    reward_names = [e["reward"].name for e in entries]
    assert "Cappuccino gratis" in reward_names
    # Reason should mention the favorite product
    cappuccino_entry = next(e for e in entries if e["reward"].name == "Cappuccino gratis")
    assert "Cappuccino" in cappuccino_entry["reason"]


async def test_featured_falls_back_for_new_user(
    db_session: AsyncSession,
    customer_user: User,
    reward_catalog,
):
    """User with no CustomerProfile still gets up to 2 featured rewards."""
    agent = CustomerIntelligenceAgent()
    entries = await agent.generate_featured_rewards(db_session, customer_user.id)
    assert len(entries) == 2
    for e in entries:
        assert e["reason"]  # reason string always present


async def test_featured_endpoint_personalised(
    customer_client: AsyncClient,
    db_session: AsyncSession,
    customer_user: User,
    coffee_and_pastry,
    reward_catalog,
):
    coffee, _ = coffee_and_pastry
    profile = CustomerProfile(
        user_id=customer_user.id,
        favorite_product_ids=[str(coffee.id)],
        favorite_category="coffee",
        total_orders=3,
        total_spent=12.0,
        avg_order_value=4.0,
        segment_label="Cappuccino devotee",
    )
    db_session.add(profile)
    customer_user.loyalty_points = 150
    await db_session.commit()

    res = await customer_client.get("/api/v1/rewards/featured")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["points_balance"] == 150
    assert len(body["featured"]) == 2
    for item in body["featured"]:
        assert item["is_featured"] is True
        assert item["featured_reason"]


async def test_featured_cache_returns_same_result(
    db_session: AsyncSession,
    customer_user: User,
    coffee_and_pastry,
    reward_catalog,
):
    agent = CustomerIntelligenceAgent()
    first = await agent.generate_featured_rewards(db_session, customer_user.id)
    # Mutate the catalog after caching — the cache should still return the
    # original selection until the TTL expires.
    new_reward = Reward(
        name="Mocha gratis",
        points_cost=10,  # absurdly cheap, would dominate ranking
        kind=RewardKind.SINGLE,
        product_ids=[],
        sort_order=99,
    )
    db_session.add(new_reward)
    await db_session.commit()

    second = await agent.generate_featured_rewards(db_session, customer_user.id)
    assert [e["reward"].id for e in first] == [e["reward"].id for e in second]
