from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.product import Product
from app.models.reward import Reward, RewardKind
from app.models.user import User


@pytest.fixture
async def sample_reward(db_session: AsyncSession, sample_product: Product) -> Reward:
    reward = Reward(
        name="Latte gratis",
        description="Test reward",
        points_cost=50,
        kind=RewardKind.SINGLE,
        product_ids=[str(sample_product.id)],
        sort_order=1,
    )
    db_session.add(reward)
    await db_session.commit()
    await db_session.refresh(reward)
    return reward


@pytest.fixture
async def bundle_reward(db_session: AsyncSession, sample_product: Product) -> Reward:
    reward = Reward(
        name="Combo",
        description="Test bundle",
        points_cost=120,
        kind=RewardKind.BUNDLE,
        product_ids=[str(sample_product.id), str(sample_product.id)],
        sort_order=2,
    )
    db_session.add(reward)
    await db_session.commit()
    await db_session.refresh(reward)
    return reward


async def test_list_rewards_splits_singles_and_bundles(
    customer_client: AsyncClient, sample_reward, bundle_reward
):
    res = await customer_client.get("/api/v1/rewards/")
    assert res.status_code == 200
    body = res.json()
    assert body["points_balance"] == 0
    assert len(body["singles"]) == 1
    assert len(body["bundles"]) == 1
    assert body["singles"][0]["name"] == "Latte gratis"
    assert body["bundles"][0]["name"] == "Combo"


async def test_featured_returns_up_to_two(
    customer_client: AsyncClient, sample_reward, bundle_reward
):
    res = await customer_client.get("/api/v1/rewards/featured")
    assert res.status_code == 200
    body = res.json()
    assert len(body["featured"]) == 2
    assert all(r["is_featured"] for r in body["featured"])


async def test_redeem_requires_enough_points(
    customer_client: AsyncClient, sample_reward
):
    res = await customer_client.post(f"/api/v1/rewards/{sample_reward.id}/redeem")
    assert res.status_code == 400
    assert "loyalty points" in res.json()["detail"].lower()


async def test_redeem_debits_points_and_returns_code(
    customer_client: AsyncClient,
    db_session: AsyncSession,
    customer_user: User,
    sample_reward,
):
    customer_user.loyalty_points = 100
    await db_session.commit()

    res = await customer_client.post(f"/api/v1/rewards/{sample_reward.id}/redeem")
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["points_spent"] == 50
    assert body["status"] == "pending"
    assert len(body["code"]) == 8

    await db_session.refresh(customer_user)
    assert customer_user.loyalty_points == 50


async def test_cancel_refunds_points(
    customer_client: AsyncClient,
    db_session: AsyncSession,
    customer_user: User,
    sample_reward,
):
    customer_user.loyalty_points = 100
    await db_session.commit()

    res = await customer_client.post(f"/api/v1/rewards/{sample_reward.id}/redeem")
    redemption_id = res.json()["id"]

    cancel = await customer_client.post(
        f"/api/v1/rewards/redemptions/{redemption_id}/cancel"
    )
    assert cancel.status_code == 200
    assert cancel.json()["status"] == "cancelled"

    await db_session.refresh(customer_user)
    assert customer_user.loyalty_points == 100


async def test_order_applies_redemption_discount(
    customer_client: AsyncClient,
    db_session: AsyncSession,
    customer_user: User,
    sample_product: Product,
    sample_reward,
    sample_location,
):
    customer_user.loyalty_points = 100
    await db_session.commit()

    redeem = await customer_client.post(f"/api/v1/rewards/{sample_reward.id}/redeem")
    code = redeem.json()["code"]

    order_payload = {
        "location_id": str(sample_location.id),
        "items": [{"product_id": str(sample_product.id), "quantity": 1}],
        "redemption_code": code,
    }
    res = await customer_client.post("/api/v1/orders/", json=order_payload)
    assert res.status_code == 201, res.text
    body = res.json()
    # Reward worth 4.50 lei (Latte), product worth 4.50 lei → total_amount 0
    assert Decimal(body["reward_discount"]) == Decimal("4.50")
    assert Decimal(body["total_amount"]) == Decimal("0.00")


async def test_order_rejects_invalid_redemption_code(
    customer_client: AsyncClient,
    sample_product: Product,
    sample_location,
):
    order_payload = {
        "location_id": str(sample_location.id),
        "items": [{"product_id": str(sample_product.id), "quantity": 1}],
        "redemption_code": "NOTREAL1",
    }
    res = await customer_client.post("/api/v1/orders/", json=order_payload)
    assert res.status_code == 400
    assert "redemption" in res.json()["detail"].lower()


async def test_redemption_code_cannot_be_reused(
    customer_client: AsyncClient,
    db_session: AsyncSession,
    customer_user: User,
    sample_product: Product,
    sample_reward,
    sample_location,
):
    customer_user.loyalty_points = 100
    await db_session.commit()

    redeem = await customer_client.post(f"/api/v1/rewards/{sample_reward.id}/redeem")
    code = redeem.json()["code"]

    order_payload = {
        "location_id": str(sample_location.id),
        "items": [{"product_id": str(sample_product.id), "quantity": 1}],
        "redemption_code": code,
    }
    first = await customer_client.post("/api/v1/orders/", json=order_payload)
    assert first.status_code == 201

    second = await customer_client.post("/api/v1/orders/", json=order_payload)
    assert second.status_code == 400
