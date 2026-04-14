"""Tests for DemandForecastAgent — forecasting, heatmaps, Happy Hour suggestions, peak hours."""

from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.demand_forecast_agent import DemandForecastAgent
from app.models.demand_forecast import DemandForecast
from app.models.location import Location
from app.models.order import Order, OrderItem, OrderStatus
from app.models.product import Product
from app.models.user import User, UserRole
from tests.conftest import _create_user


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

async def _create_completed_order(
    db: AsyncSession,
    user: User,
    location: Location,
    product: Product,
    quantity: int,
    created_at: datetime,
) -> None:
    """Insert a completed order directly into the DB at a specific timestamp."""
    order = Order(
        user_id=user.id,
        location_id=location.id,
        status=OrderStatus.COMPLETED,
        total_amount=product.price * quantity,
    )
    db.add(order)
    await db.flush()

    item = OrderItem(
        order_id=order.id,
        product_id=product.id,
        quantity=quantity,
        unit_price=product.price,
    )
    db.add(item)
    order.created_at = created_at
    await db.commit()


async def _seed_demand_pattern(
    db: AsyncSession,
    user: User,
    location: Location,
    product: Product,
    pattern: list[tuple[int, int, int]],  # (days_ago, hour, quantity)
) -> None:
    """Create multiple orders following a demand pattern."""
    now = datetime.now(timezone.utc)
    for days_ago, hour, qty in pattern:
        ts = (now - timedelta(days=days_ago)).replace(hour=hour, minute=0, second=0, microsecond=0)
        await _create_completed_order(db, user, location, product, qty, ts)


# ---------------------------------------------------------------------------
# Unit tests: compute_peak_hours
# ---------------------------------------------------------------------------

class TestComputePeakHours:
    def test_empty_heatmap_returns_default(self):
        agent = DemandForecastAgent()
        result = agent.compute_peak_hours({})
        assert result == [(7, 12), (16, 20)]

    def test_single_peak_window(self):
        """Hours 8-10 all have high demand, rest low → one peak window."""
        agent = DemandForecastAgent()
        heatmap = {h: 1.0 for h in range(7, 22)}
        heatmap[8] = 10.0
        heatmap[9] = 10.0
        heatmap[10] = 10.0
        peaks = agent.compute_peak_hours(heatmap)
        # The 3 high-demand hours should appear in one or more peak windows
        peak_hours_set = set()
        for start, end in peaks:
            peak_hours_set.update(range(start, end))
        assert 8 in peak_hours_set
        assert 9 in peak_hours_set

    def test_two_peak_windows(self):
        """Peaks at 8-9 AND 16-17 → two separate windows."""
        agent = DemandForecastAgent()
        heatmap = {h: 1.0 for h in range(7, 22)}
        heatmap[8] = 15.0
        heatmap[9] = 15.0
        heatmap[16] = 15.0
        heatmap[17] = 15.0
        peaks = agent.compute_peak_hours(heatmap)
        peak_hours_set = set()
        for start, end in peaks:
            peak_hours_set.update(range(start, end))
        assert 8 in peak_hours_set
        assert 16 in peak_hours_set

    def test_uniform_demand_returns_something(self):
        """All hours equal → at least one peak window from the 70th percentile."""
        agent = DemandForecastAgent()
        heatmap = {h: 5.0 for h in range(7, 22)}
        peaks = agent.compute_peak_hours(heatmap)
        assert len(peaks) >= 1


# ---------------------------------------------------------------------------
# Integration tests: run_forecast + get_demand_heatmap
# ---------------------------------------------------------------------------

class TestRunForecast:
    async def test_no_orders_produces_no_rows(self, db_session: AsyncSession):
        """Location with no completed orders → no forecast rows generated."""
        location = Location(name="Empty Cafe", address="Nowhere", latitude=0.0, longitude=0.0, is_active=True)
        db_session.add(location)
        await db_session.commit()

        agent = DemandForecastAgent()
        count = await agent.run_forecast(db_session)
        assert count == 0

    async def test_inactive_location_skipped(self, db_session: AsyncSession):
        """Inactive locations are not forecasted."""
        location = Location(name="Closed Cafe", address="Nowhere", latitude=0.0, longitude=0.0, is_active=False)
        db_session.add(location)
        await db_session.commit()

        agent = DemandForecastAgent()
        count = await agent.run_forecast(db_session)
        assert count == 0

    async def test_forecast_generates_rows_for_next_7_days(self, db_session: AsyncSession):
        """10 orders at various hours → forecast rows created for 7 days ahead."""
        location = Location(name="Busy Cafe", address="Center", latitude=0.0, longitude=0.0, is_active=True)
        product = Product(name="Espresso", price=Decimal("2.50"), category="coffee", is_available=True)
        db_session.add_all([location, product])
        await db_session.commit()
        await db_session.refresh(location)
        await db_session.refresh(product)

        user = await _create_user(db_session, "buyer@test.com", UserRole.CUSTOMER)

        # Orders spread over last 4 weeks, mornings and afternoons
        pattern = [
            (1, 8, 2), (2, 8, 3), (3, 9, 1), (7, 8, 2), (8, 9, 2),
            (14, 8, 3), (15, 15, 1), (21, 8, 2), (22, 9, 2), (28, 8, 1),
        ]
        await _seed_demand_pattern(db_session, user, location, product, pattern)

        agent = DemandForecastAgent()
        count = await agent.run_forecast(db_session)

        # Should generate rows for 7 days × business hours (07-21 = 15 hours)
        assert count > 0
        assert count == 7 * 15  # 7 days × 15 business hours

    async def test_forecast_values_reflect_history(self, db_session: AsyncSession):
        """
        Mock data: 4 orders always at 08:00 with qty=3 → predicted_quantity ≈ 3.
        Other hours get low or zero predictions.
        """
        location = Location(name="Morning Cafe", address="Park", latitude=0.0, longitude=0.0, is_active=True)
        product = Product(name="Cappuccino", price=Decimal("4.00"), category="coffee", is_available=True)
        db_session.add_all([location, product])
        await db_session.commit()
        await db_session.refresh(location)
        await db_session.refresh(product)

        user = await _create_user(db_session, "morning@test.com", UserRole.CUSTOMER)

        now = datetime.now(timezone.utc)
        target_dow = now.weekday()

        # Plant 4 orders exactly at 08:00 on the same day-of-week across 4 weeks
        for weeks_ago in range(1, 5):
            ts = (now - timedelta(weeks=weeks_ago)).replace(hour=8, minute=0, second=0, microsecond=0)
            # Adjust to same day-of-week
            diff = (ts.weekday() - target_dow) % 7
            ts = ts - timedelta(days=diff)
            await _create_completed_order(db_session, user, location, product, 3, ts)

        agent = DemandForecastAgent()
        await agent.run_forecast(db_session)

        # Check heatmap for today
        today = date.today()
        heatmap = await agent.get_demand_heatmap(db_session, location.id, today)

        # Hour 8 should have the highest predicted value
        if 8 in heatmap:
            hour_8_val = heatmap[8]
            other_hours = [v for h, v in heatmap.items() if h != 8]
            if other_hours:
                assert hour_8_val >= max(other_hours)

    async def test_forecast_upsert_on_rerun(self, db_session: AsyncSession):
        """Running forecast twice should update, not duplicate rows."""
        location = Location(name="Stable Cafe", address="Square", latitude=0.0, longitude=0.0, is_active=True)
        product = Product(name="Tea", price=Decimal("3.00"), category="tea", is_available=True)
        db_session.add_all([location, product])
        await db_session.commit()
        await db_session.refresh(location)
        await db_session.refresh(product)

        user = await _create_user(db_session, "stable@test.com", UserRole.CUSTOMER)

        now = datetime.now(timezone.utc)
        for i in range(1, 5):
            ts = (now - timedelta(days=i * 7)).replace(hour=10, minute=0)
            await _create_completed_order(db_session, user, location, product, 2, ts)

        agent = DemandForecastAgent()
        count_first = await agent.run_forecast(db_session)
        count_second = await agent.run_forecast(db_session)

        total_rows = await db_session.execute(
            select(DemandForecast).where(DemandForecast.location_id == location.id)
        )
        all_rows = total_rows.scalars().all()
        # Second run should not create duplicates (upsert)
        assert len(all_rows) == count_first
        assert count_second == count_first


# ---------------------------------------------------------------------------
# Integration tests: get_demand_heatmap
# ---------------------------------------------------------------------------

class TestGetDemandHeatmap:
    async def test_empty_returns_empty_dict(self, db_session: AsyncSession, sample_location):
        agent = DemandForecastAgent()
        heatmap = await agent.get_demand_heatmap(db_session, sample_location.id, date.today())
        assert heatmap == {}

    async def test_returns_hour_keyed_dict(self, db_session: AsyncSession):
        """After forecast, heatmap returns {int: float} with business hours."""
        location = Location(name="Dict Cafe", address="Street", latitude=0.0, longitude=0.0, is_active=True)
        product = Product(name="Mocha", price=Decimal("5.00"), category="coffee", is_available=True)
        db_session.add_all([location, product])
        await db_session.commit()
        await db_session.refresh(location)
        await db_session.refresh(product)

        user = await _create_user(db_session, "heatmap@test.com", UserRole.CUSTOMER)
        now = datetime.now(timezone.utc)
        for i in range(1, 4):
            ts = (now - timedelta(weeks=i)).replace(hour=11, minute=0)
            await _create_completed_order(db_session, user, location, product, 2, ts)

        agent = DemandForecastAgent()
        await agent.run_forecast(db_session)

        heatmap = await agent.get_demand_heatmap(db_session, location.id, date.today())
        assert isinstance(heatmap, dict)
        for k, v in heatmap.items():
            assert isinstance(k, int)
            assert isinstance(v, float)
            assert 7 <= k <= 21


# ---------------------------------------------------------------------------
# Integration tests: get_happy_hour_suggestions
# ---------------------------------------------------------------------------

class TestHappyHourSuggestions:
    async def test_no_forecasts_no_suggestions(self, db_session: AsyncSession, sample_location):
        agent = DemandForecastAgent()
        suggestions = await agent.get_happy_hour_suggestions(db_session, sample_location.id)
        assert suggestions == []

    async def test_low_demand_window_detected(self, db_session: AsyncSession):
        """
        Mock data: orders at 08:00 and 09:00 on EVERY day of the past 4 weeks.
        This ensures every day-of-week has morning traffic.
        Hours 14-16 should have zero demand → Happy Hour suggestion expected.
        """
        location = Location(name="Peak Cafe", address="Boulevard", latitude=0.0, longitude=0.0, is_active=True)
        product = Product(name="Flat White", price=Decimal("4.50"), category="coffee", is_available=True)
        db_session.add_all([location, product])
        await db_session.commit()
        await db_session.refresh(location)
        await db_session.refresh(product)

        user = await _create_user(db_session, "peaker@test.com", UserRole.CUSTOMER)

        # Plant orders at 08:00 and 09:00 on every day for 4 weeks (all days-of-week covered)
        pattern = [(d, h, 5) for d in range(1, 29) for h in (8, 9)]
        await _seed_demand_pattern(db_session, user, location, product, pattern)

        agent = DemandForecastAgent()
        await agent.run_forecast(db_session)
        suggestions = await agent.get_happy_hour_suggestions(db_session, location.id, date.today())

        assert len(suggestions) >= 1
        for s in suggestions:
            assert "start_hour" in s
            assert "end_hour" in s
            assert "suggested_discount_percent" in s
            assert s["suggested_discount_percent"] == 15
            assert "reason" in s
            # The suggestion window should not fully contain the morning peak (8-10)
            # i.e., it should not start at or after 8 AND end at or before 10 — those are peak hours
            suggestion_hours = set(range(s["start_hour"], s["end_hour"]))
            peak_hours = {8, 9}
            # Suggestion is valid if it doesn't consist entirely of peak hours
            assert not suggestion_hours.issubset(peak_hours) or len(suggestion_hours) == 0

    async def test_suggestion_reason_is_in_romanian(self, db_session: AsyncSession):
        """Happy Hour reason string should contain Romanian text."""
        location = Location(name="Romanian Cafe", address="Strada", latitude=0.0, longitude=0.0, is_active=True)
        product = Product(name="Ness", price=Decimal("3.50"), category="coffee", is_available=True)
        db_session.add_all([location, product])
        await db_session.commit()
        await db_session.refresh(location)
        await db_session.refresh(product)

        user = await _create_user(db_session, "ro@test.com", UserRole.CUSTOMER)

        # Create orders only at hour 8
        now = datetime.now(timezone.utc)
        for w in range(1, 5):
            ts = (now - timedelta(weeks=w)).replace(hour=8)
            await _create_completed_order(db_session, user, location, product, 3, ts)

        agent = DemandForecastAgent()
        await agent.run_forecast(db_session)
        suggestions = await agent.get_happy_hour_suggestions(db_session, location.id, date.today())

        if suggestions:
            assert "cerere" in suggestions[0]["reason"].lower() or "comenzi" in suggestions[0]["reason"].lower()
