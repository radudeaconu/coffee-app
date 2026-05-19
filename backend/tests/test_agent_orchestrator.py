"""Tests for AgentOrchestrator — hooks, cron dispatch, error isolation."""

from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.customer_profile import CustomerProfile
from app.models.demand_forecast import DemandForecast
from app.models.location import Location
from app.models.order import Order, OrderItem, OrderStatus
from app.models.product import Product
from app.models.user import User, UserRole
from app.services.agent_orchestrator import on_order_completed, run_daily_forecast
from tests.conftest import _create_user


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

async def _setup_completed_order(db: AsyncSession) -> tuple[User, Order]:
    """Create a customer, product, location, and a completed order."""
    location = Location(name="Orchestrator Cafe", address="Test St", latitude=0.0, longitude=0.0, is_active=True)
    product = Product(name="Espresso", price=Decimal("3.00"), category="coffee", is_available=True)
    db.add_all([location, product])
    await db.commit()
    await db.refresh(location)
    await db.refresh(product)

    user = await _create_user(db, "orch@test.com", UserRole.CUSTOMER, "Orchestrator User")

    order = Order(
        user_id=user.id,
        location_id=location.id,
        status=OrderStatus.COMPLETED,
        total_amount=product.price,
    )
    db.add(order)
    await db.flush()

    item = OrderItem(order_id=order.id, product_id=product.id, quantity=1, unit_price=product.price)
    db.add(item)
    order.created_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(order)

    return user, order


# ---------------------------------------------------------------------------
# on_order_completed
# ---------------------------------------------------------------------------

class TestOnOrderCompleted:
    async def test_creates_customer_profile(self, db_session: AsyncSession):
        """Completing an order should trigger profile creation."""
        user, order = await _setup_completed_order(db_session)

        await on_order_completed(db_session, user.id)

        result = await db_session.execute(
            select(CustomerProfile).where(CustomerProfile.user_id == user.id)
        )
        profile = result.scalar_one_or_none()
        assert profile is not None
        assert profile.total_orders == 1

    async def test_does_not_raise_on_unknown_user(self, db_session: AsyncSession):
        """If user has no orders, orchestrator swallows error gracefully."""
        import uuid
        fake_id = uuid.uuid4()
        # Should not raise
        await on_order_completed(db_session, fake_id)

    async def test_profile_updated_on_second_order(self, db_session: AsyncSession):
        """Two calls → profile total_orders increments correctly."""
        user, _ = await _setup_completed_order(db_session)
        await on_order_completed(db_session, user.id)

        # Add a second order
        location_result = await db_session.execute(select(Location).limit(1))
        location = location_result.scalar_one()
        product_result = await db_session.execute(select(Product).limit(1))
        product = product_result.scalar_one()

        order2 = Order(
            user_id=user.id,
            location_id=location.id,
            status=OrderStatus.COMPLETED,
            total_amount=product.price,
            created_at=datetime.now(timezone.utc) + timedelta(hours=1),
        )
        db_session.add(order2)
        await db_session.flush()
        db_session.add(OrderItem(order_id=order2.id, product_id=product.id, quantity=1, unit_price=product.price))
        await db_session.commit()

        await on_order_completed(db_session, user.id)

        result = await db_session.execute(
            select(CustomerProfile).where(CustomerProfile.user_id == user.id)
        )
        profile = result.scalar_one()
        assert profile.total_orders == 2


# ---------------------------------------------------------------------------
# run_daily_forecast
# ---------------------------------------------------------------------------

class TestRunDailyForecast:
    async def test_no_locations_no_error(self, db_session: AsyncSession):
        """With no active locations, forecast runs without error."""
        await run_daily_forecast(db_session)
        result = await db_session.execute(select(DemandForecast))
        assert result.scalars().all() == []

    async def test_generates_forecast_for_active_location(self, db_session: AsyncSession):
        """Active location with orders → forecast rows generated after cron."""
        location = Location(name="Cron Cafe", address="Cron St", latitude=0.0, longitude=0.0, is_active=True)
        product = Product(name="Americano", price=Decimal("3.50"), category="coffee", is_available=True)
        db_session.add_all([location, product])
        await db_session.commit()
        await db_session.refresh(location)
        await db_session.refresh(product)

        user = await _create_user(db_session, "cron@test.com", UserRole.CUSTOMER)

        now = datetime.now(timezone.utc)
        for weeks_ago in range(1, 5):
            ts = (now - timedelta(weeks=weeks_ago)).replace(hour=9, minute=0)
            order = Order(
                user_id=user.id,
                location_id=location.id,
                status=OrderStatus.COMPLETED,
                total_amount=product.price,
            )
            db_session.add(order)
            await db_session.flush()
            db_session.add(OrderItem(order_id=order.id, product_id=product.id, quantity=1, unit_price=product.price))
            order.created_at = ts
            await db_session.commit()

        await run_daily_forecast(db_session)

        result = await db_session.execute(
            select(DemandForecast).where(DemandForecast.location_id == location.id)
        )
        rows = result.scalars().all()
        assert len(rows) > 0

    async def test_inactive_location_not_forecasted(self, db_session: AsyncSession):
        """Inactive locations are skipped by the daily forecast cron."""
        location = Location(name="Closed", address="Nowhere", latitude=0.0, longitude=0.0, is_active=False)
        db_session.add(location)
        await db_session.commit()

        await run_daily_forecast(db_session)

        result = await db_session.execute(select(DemandForecast))
        assert result.scalars().all() == []


# ---------------------------------------------------------------------------
# Integration: order_service hook triggers profile update
# ---------------------------------------------------------------------------

class TestOrderServiceHook:
    async def test_completing_order_via_service_creates_profile(self, db_session: AsyncSession):
        """End-to-end via service layer: complete order → OrderService hook → profile created."""
        from app.services.order_service import OrderService
        from app.schemas.order import OrderCreate, OrderItemCreate

        location = Location(name="Hook Cafe", address="Hook St", latitude=0.0, longitude=0.0, is_active=True)
        product = Product(name="Ristretto", price=Decimal("2.50"), category="coffee", is_available=True)
        db_session.add_all([location, product])
        await db_session.commit()
        await db_session.refresh(location)
        await db_session.refresh(product)

        user = await _create_user(db_session, "hooky@test.com", UserRole.CUSTOMER, "Hook User")

        # Place order via service
        order, _, _ = await OrderService.create_order(
            db_session, user.id,
            OrderCreate(
                location_id=location.id,
                items=[OrderItemCreate(product_id=product.id, quantity=1)],
            ),
        )

        # Update status to completed — this triggers on_order_completed via the hook
        await OrderService.update_status(db_session, order.id, "completed")

        # Profile should now exist
        result = await db_session.execute(
            select(CustomerProfile).where(CustomerProfile.user_id == user.id)
        )
        profile = result.scalar_one_or_none()
        assert profile is not None
        assert profile.total_orders == 1
        assert profile.favorite_category == "coffee"
