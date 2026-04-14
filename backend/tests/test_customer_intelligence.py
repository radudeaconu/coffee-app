"""Tests for CustomerIntelligenceAgent — profile computation, churn scoring, segment labels."""

from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.customer_intelligence import (
    CustomerIntelligenceAgent,
    _compute_churn_score,
    _days_label,
    _hour_label,
)
from app.models.customer_profile import CustomerProfile
from app.models.location import Location
from app.models.order import Order, OrderItem, OrderStatus
from app.models.product import Product
from app.models.user import User, UserRole
from tests.conftest import _create_user


# ---------------------------------------------------------------------------
# Helper: create order at a specific datetime
# ---------------------------------------------------------------------------

async def _create_order(
    db: AsyncSession,
    user: User,
    location: Location,
    product: Product,
    quantity: int = 1,
    created_at: datetime | None = None,
    status: OrderStatus = OrderStatus.COMPLETED,
) -> Order:
    """Create a completed order with one item at a specific timestamp."""
    order = Order(
        user_id=user.id,
        location_id=location.id,
        status=status,
        total_amount=product.price * quantity,
        pickup_time=None,
    )
    db.add(order)
    await db.flush()  # Get order.id

    item = OrderItem(
        order_id=order.id,
        product_id=product.id,
        quantity=quantity,
        unit_price=product.price,
    )
    db.add(item)

    if created_at:
        order.created_at = created_at
    await db.commit()
    await db.refresh(order)
    return order


# ---------------------------------------------------------------------------
# Unit tests: helper functions
# ---------------------------------------------------------------------------

class TestHourLabel:
    def test_morning(self):
        assert _hour_label(8) == "dimineți"
        assert _hour_label(10) == "dimineți"

    def test_noon(self):
        assert _hour_label(12) == "la prânz"
        assert _hour_label(14) == "la prânz"

    def test_afternoon(self):
        assert _hour_label(16) == "după-amiaza"

    def test_evening(self):
        assert _hour_label(20) == "seara"

    def test_none(self):
        assert _hour_label(None) == "oricând"


class TestDaysLabel:
    def test_weekdays(self):
        assert _days_label([0, 1, 2, 3, 4]) == "luni–vineri"

    def test_weekend(self):
        assert _days_label([5, 6]) == "weekend"

    def test_specific_days(self):
        result = _days_label([0, 2])
        assert "luni" in result
        assert "miercuri" in result

    def test_empty(self):
        assert _days_label(None) == "oricând"
        assert _days_label([]) == "oricând"


class TestChurnScore:
    def test_no_orders(self):
        assert _compute_churn_score(None, None) == 0.0

    def test_recent_order_zero_risk(self):
        """Order 3 days ago → 0.0 risk (below 7 day floor)."""
        last = datetime.now(timezone.utc) - timedelta(days=3)
        assert _compute_churn_score(last, 5.0) == 0.0

    def test_within_normal_frequency(self):
        """Order 10 days ago, frequency 10 days → 0.0 (within 1.5x)."""
        last = datetime.now(timezone.utc) - timedelta(days=10)
        assert _compute_churn_score(last, 10.0) == 0.0

    def test_beyond_threshold_low_risk(self):
        """Order 16 days ago, frequency 10 days → threshold is 15, just exceeded."""
        last = datetime.now(timezone.utc) - timedelta(days=16)
        score = _compute_churn_score(last, 10.0)
        assert 0.0 < score < 0.5

    def test_very_high_risk(self):
        """Order 45 days ago, frequency 10 days → threshold 15, very overdue."""
        last = datetime.now(timezone.utc) - timedelta(days=45)
        score = _compute_churn_score(last, 10.0)
        assert score == 1.0  # Capped at 1.0

    def test_no_frequency_uses_default(self):
        """No frequency data → uses 30 days as fallback threshold."""
        last = datetime.now(timezone.utc) - timedelta(days=35)
        score = _compute_churn_score(last, None)
        assert 0.0 < score < 1.0

    def test_naive_datetime_handled(self):
        """Naive datetime (no timezone) should still work."""
        last = datetime.now() - timedelta(days=20)
        score = _compute_churn_score(last, 5.0)
        assert score > 0.0


# ---------------------------------------------------------------------------
# Integration tests: compute_profile
# ---------------------------------------------------------------------------

class TestComputeProfile:
    """Mock data: customer with 4 orders at specific times, verify all profile fields."""

    async def test_single_order_profile(self, db_session: AsyncSession, sample_product, sample_location):
        """One order → minimal profile with total=1, correct product, no frequency."""
        user = await _create_user(db_session, "buyer@test.com", UserRole.CUSTOMER, "Ana Pop")

        now = datetime.now(timezone.utc)
        await _create_order(db_session, user, sample_location, sample_product, quantity=2, created_at=now)

        agent = CustomerIntelligenceAgent()
        await agent.compute_profile(db_session, user.id)

        result = await db_session.execute(
            select(CustomerProfile).where(CustomerProfile.user_id == user.id)
        )
        profile = result.scalar_one()

        assert profile.total_orders == 1
        assert profile.total_spent == float(Decimal("4.50") * 2)
        assert profile.avg_order_value == float(Decimal("4.50") * 2)
        assert profile.favorite_product_ids == [str(sample_product.id)]
        assert profile.favorite_category == "coffee"
        assert profile.visit_frequency_days is None  # Need 2+ orders
        assert profile.churn_risk_score == 0.0  # Recent order
        assert "devotee" in profile.segment_label

    async def test_multi_order_profile(self, db_session: AsyncSession, sample_location):
        """4 orders over 3 weeks → full profile with frequency, favorites, preferred times."""
        user = await _create_user(db_session, "regular@test.com", UserRole.CUSTOMER, "Mihai Ion")

        latte = Product(name="Latte", price=Decimal("5.00"), category="coffee", is_available=True)
        croissant = Product(name="Croissant", price=Decimal("3.00"), category="pastry", is_available=True)
        db_session.add_all([latte, croissant])
        await db_session.commit()
        await db_session.refresh(latte)
        await db_session.refresh(croissant)

        now = datetime.now(timezone.utc)
        # Order 1: Monday 08:00, 21 days ago — 2x Latte
        t1 = (now - timedelta(days=21)).replace(hour=8, minute=0)
        await _create_order(db_session, user, sample_location, latte, quantity=2, created_at=t1)

        # Order 2: Wednesday 09:00, 14 days ago — 1x Latte + 1x Croissant
        t2 = (now - timedelta(days=14)).replace(hour=9, minute=0)
        o2 = await _create_order(db_session, user, sample_location, latte, quantity=1, created_at=t2)
        item_extra = OrderItem(order_id=o2.id, product_id=croissant.id, quantity=1, unit_price=croissant.price)
        db_session.add(item_extra)
        o2.total_amount += croissant.price
        await db_session.commit()

        # Order 3: Monday 08:30, 7 days ago — 1x Latte
        t3 = (now - timedelta(days=7)).replace(hour=8, minute=30)
        await _create_order(db_session, user, sample_location, latte, quantity=1, created_at=t3)

        # Order 4: Today 09:00 — 3x Latte
        t4 = now.replace(hour=9, minute=0)
        await _create_order(db_session, user, sample_location, latte, quantity=3, created_at=t4)

        agent = CustomerIntelligenceAgent()
        await agent.compute_profile(db_session, user.id)

        result = await db_session.execute(
            select(CustomerProfile).where(CustomerProfile.user_id == user.id)
        )
        profile = result.scalar_one()

        # Aggregates
        assert profile.total_orders == 4
        assert profile.total_spent > 0
        assert profile.avg_order_value > 0

        # Visit frequency: ~7 days on average
        assert profile.visit_frequency_days is not None
        assert 5.0 <= profile.visit_frequency_days <= 9.0

        # Favorite product: Latte (7 total qty) should be first
        assert str(latte.id) == profile.favorite_product_ids[0]
        assert profile.favorite_category == "coffee"

        # Preferred hours: 8-9
        assert profile.preferred_hour_start in (8, 9)

        # Churn risk: last order is today → 0.0
        assert profile.churn_risk_score == 0.0

        # Segment label
        assert "Latte" in profile.segment_label
        assert "dimineți" in profile.segment_label

    async def test_cancelled_orders_excluded(self, db_session: AsyncSession, sample_product, sample_location):
        """Cancelled orders should not appear in profile calculations."""
        user = await _create_user(db_session, "cancel@test.com", UserRole.CUSTOMER)

        now = datetime.now(timezone.utc)
        # 1 completed order
        await _create_order(db_session, user, sample_location, sample_product, quantity=1, created_at=now)
        # 1 cancelled order — should be ignored
        await _create_order(
            db_session, user, sample_location, sample_product,
            quantity=5, created_at=now - timedelta(days=2), status=OrderStatus.CANCELLED,
        )

        agent = CustomerIntelligenceAgent()
        await agent.compute_profile(db_session, user.id)

        result = await db_session.execute(
            select(CustomerProfile).where(CustomerProfile.user_id == user.id)
        )
        profile = result.scalar_one()
        assert profile.total_orders == 1  # Only the completed order

    async def test_zero_orders_no_profile(self, db_session: AsyncSession):
        """Customer with no orders → no profile created."""
        user = await _create_user(db_session, "new@test.com", UserRole.CUSTOMER)

        agent = CustomerIntelligenceAgent()
        await agent.compute_profile(db_session, user.id)

        result = await db_session.execute(
            select(CustomerProfile).where(CustomerProfile.user_id == user.id)
        )
        assert result.scalar_one_or_none() is None

    async def test_profile_upsert(self, db_session: AsyncSession, sample_product, sample_location):
        """Running compute_profile twice updates existing profile, not duplicates."""
        user = await _create_user(db_session, "repeat@test.com", UserRole.CUSTOMER)

        now = datetime.now(timezone.utc)
        await _create_order(db_session, user, sample_location, sample_product, quantity=1, created_at=now)

        agent = CustomerIntelligenceAgent()
        await agent.compute_profile(db_session, user.id)

        # Add another order and recompute
        await _create_order(
            db_session, user, sample_location, sample_product,
            quantity=2, created_at=now + timedelta(hours=1),
        )
        await agent.compute_profile(db_session, user.id)

        result = await db_session.execute(
            select(CustomerProfile).where(CustomerProfile.user_id == user.id)
        )
        profiles = result.scalars().all()
        assert len(profiles) == 1  # No duplicate
        assert profiles[0].total_orders == 2

    async def test_high_churn_risk(self, db_session: AsyncSession, sample_product, sample_location):
        """Customer who hasn't ordered in 30 days (normal freq 5 days) → high churn."""
        user = await _create_user(db_session, "churned@test.com", UserRole.CUSTOMER)

        now = datetime.now(timezone.utc)
        # 3 orders 5 days apart, last one 30 days ago
        for i in range(3):
            t = now - timedelta(days=30 + (2 - i) * 5)
            await _create_order(db_session, user, sample_location, sample_product, quantity=1, created_at=t)

        agent = CustomerIntelligenceAgent()
        await agent.compute_profile(db_session, user.id)

        result = await db_session.execute(
            select(CustomerProfile).where(CustomerProfile.user_id == user.id)
        )
        profile = result.scalar_one()
        assert profile.churn_risk_score > 0.5


class TestGetProfileSummary:
    async def test_no_profile_returns_none(self, db_session: AsyncSession):
        user = await _create_user(db_session, "nobody@test.com", UserRole.CUSTOMER)
        agent = CustomerIntelligenceAgent()
        result = await agent.get_profile_summary(db_session, user.id)
        assert result is None

    async def test_with_profile_returns_string(self, db_session: AsyncSession, sample_product, sample_location):
        user = await _create_user(db_session, "summary@test.com", UserRole.CUSTOMER)
        now = datetime.now(timezone.utc)
        await _create_order(db_session, user, sample_location, sample_product, quantity=1, created_at=now)

        agent = CustomerIntelligenceAgent()
        await agent.compute_profile(db_session, user.id)
        summary = await agent.get_profile_summary(db_session, user.id)

        assert summary is not None
        assert "Segment:" in summary
        assert "Comenzi totale: 1" in summary
