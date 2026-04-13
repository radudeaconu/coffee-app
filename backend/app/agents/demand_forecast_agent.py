"""DemandForecastAgent — deterministic demand forecasting from historical order data.

Zero LLM calls. Entirely SQL aggregations + simple math.

Outputs:
- demand_forecasts table: predicted_quantity per (location, product, date, hour)
- Happy Hour slot recommendations: low-demand windows suitable for promotions
- Demand heatmap: dict[day_of_week][hour] -> avg_quantity (used by ScheduleService)
"""

import logging
import uuid
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

logger = logging.getLogger(__name__)

# Number of historical days to use for the demand baseline
HISTORY_DAYS = 30
# Generate forecasts for this many days ahead
FORECAST_DAYS_AHEAD = 7
# Minimum average quantity per hour to NOT be considered low-demand
HAPPY_HOUR_LOW_THRESHOLD = 0.5
# Top N% hours are "peak" (used by schedule service)
PEAK_PERCENTILE = 0.7  # hours above 70th percentile of avg demand = peak


class DemandForecastAgent:
    """Forecasts order demand per location, product, day-of-week, and hour of day."""

    async def run_forecast(self, db: AsyncSession) -> int:
        """Refresh demand forecasts for all active locations. Returns number of rows upserted."""
        from app.models.location import Location

        result = await db.execute(select(Location).where(Location.is_active == True))
        locations = result.scalars().all()

        total = 0
        for location in locations:
            count = await self._forecast_location(db, location)
            total += count
            logger.info("DemandForecastAgent: location %s — upserted %d forecast rows", location.name, count)

        logger.info("DemandForecastAgent: total rows upserted %d", total)
        return total

    async def _forecast_location(self, db: AsyncSession, location) -> int:
        """Compute and upsert demand forecasts for one location."""
        from app.models.demand_forecast import DemandForecast
        from app.models.order import Order, OrderItem, OrderStatus

        cutoff = datetime.now(timezone.utc) - timedelta(days=HISTORY_DAYS)

        # Fetch completed orders for this location in the last HISTORY_DAYS
        result = await db.execute(
            select(Order)
            .where(Order.location_id == location.id)
            .where(Order.status == OrderStatus.COMPLETED)
            .where(Order.created_at >= cutoff)
            .options(selectinload(Order.items))
        )
        orders = list(result.scalars().all())

        if not orders:
            return 0

        # Build aggregation: (day_of_week, hour) -> {product_id: [quantities]}
        # We track counts per (day_of_week, hour, product_id) to compute averages
        # Keys: (dow, hour, product_id_str_or_None)
        slot_quantities: dict[tuple, list[float]] = defaultdict(list)
        total_slot_quantities: dict[tuple, list[float]] = defaultdict(list)  # location total

        # Group orders by week to compute weekly averages
        week_counts: dict[tuple, set] = defaultdict(set)  # (dow, hour) -> set of week_numbers

        for order in orders:
            ts = order.created_at
            if ts.tzinfo is None:
                ts = ts.replace(tzinfo=timezone.utc)
            dow = ts.weekday()
            hour = ts.hour
            week_num = ts.isocalendar()[1]

            order_total_qty = sum(item.quantity for item in order.items)
            total_slot_quantities[(dow, hour)].append(float(order_total_qty))
            week_counts[(dow, hour)].add((ts.year, week_num))

            for item in order.items:
                slot_quantities[(dow, hour, str(item.product_id))].append(float(item.quantity))

        # Compute averages and upsert forecasts for next FORECAST_DAYS_AHEAD days
        today = date.today()
        upserted = 0

        for day_offset in range(FORECAST_DAYS_AHEAD):
            target = today + timedelta(days=day_offset)
            dow = target.weekday()

            # Total location demand per hour
            for hour in range(7, 22):  # Only forecast business hours 07:00-21:59
                key = (dow, hour)
                quantities = total_slot_quantities.get(key, [])
                if quantities:
                    # Average order count per occurrence of this (dow, hour)
                    weeks_seen = len(week_counts.get(key, {1}))  # avoid div by zero
                    predicted = sum(quantities) / max(weeks_seen, 1)
                    confidence = min(len(quantities) / 10.0, 1.0)  # higher with more data
                else:
                    predicted = 0.0
                    confidence = 0.1

                existing = await db.execute(
                    select(DemandForecast)
                    .where(DemandForecast.location_id == location.id)
                    .where(DemandForecast.product_id == None)
                    .where(DemandForecast.target_date == target)
                    .where(DemandForecast.hour_slot == hour)
                )
                row = existing.scalar_one_or_none()
                if row is None:
                    row = DemandForecast(
                        location_id=location.id,
                        product_id=None,
                        target_date=target,
                        hour_slot=hour,
                    )
                    db.add(row)
                row.predicted_quantity = round(predicted, 2)
                row.confidence = round(confidence, 2)
                upserted += 1

        await db.commit()
        return upserted

    async def get_demand_heatmap(
        self,
        db: AsyncSession,
        location_id: uuid.UUID,
        target_date: Optional[date] = None,
    ) -> dict[int, float]:
        """Return {hour: avg_predicted_quantity} for the target date (or today).

        Used by ScheduleService to make peak-hour decisions data-driven.
        """
        from app.models.demand_forecast import DemandForecast

        if target_date is None:
            target_date = date.today()

        result = await db.execute(
            select(DemandForecast)
            .where(DemandForecast.location_id == location_id)
            .where(DemandForecast.product_id == None)
            .where(DemandForecast.target_date == target_date)
        )
        rows = result.scalars().all()

        return {row.hour_slot: row.predicted_quantity for row in rows}

    async def get_happy_hour_suggestions(
        self,
        db: AsyncSession,
        location_id: uuid.UUID,
        target_date: Optional[date] = None,
    ) -> list[dict]:
        """Return time slots with low demand suitable for Happy Hour promotions."""
        heatmap = await self.get_demand_heatmap(db, location_id, target_date)
        if not heatmap:
            return []

        avg_demand = sum(heatmap.values()) / len(heatmap)
        suggestions = []

        # Find consecutive low-demand blocks (min 1 hour)
        low_hours = [h for h, qty in sorted(heatmap.items()) if qty < avg_demand * 0.6]

        # Group consecutive hours
        if not low_hours:
            return []

        blocks = []
        block_start = low_hours[0]
        prev = low_hours[0]
        for h in low_hours[1:]:
            if h == prev + 1:
                prev = h
            else:
                blocks.append((block_start, prev + 1))
                block_start = h
                prev = h
        blocks.append((block_start, prev + 1))

        for start_h, end_h in blocks:
            avg_qty = sum(heatmap.get(h, 0) for h in range(start_h, end_h)) / (end_h - start_h)
            suggestions.append({
                "start_hour": start_h,
                "end_hour": end_h,
                "avg_predicted_quantity": round(avg_qty, 2),
                "suggested_discount_percent": 15,
                "reason": f"Cerere scăzută ({avg_qty:.1f} comenzi/oră față de media {avg_demand:.1f})",
            })

        return suggestions

    def compute_peak_hours(self, heatmap: dict[int, float]) -> list[tuple[int, int]]:
        """Derive peak-hour ranges from heatmap (replaces hardcoded _PEAK_HOURS).

        Returns list of (start_hour, end_hour) tuples representing peak windows.
        Fallback: [(7, 12), (16, 20)] if no heatmap data.
        """
        if not heatmap:
            return [(7, 12), (16, 20)]

        values = list(heatmap.values())
        if not values:
            return [(7, 12), (16, 20)]

        threshold = sorted(values)[int(len(values) * PEAK_PERCENTILE)]
        peak_hours = sorted(h for h, qty in heatmap.items() if qty >= threshold)

        if not peak_hours:
            return [(7, 12), (16, 20)]

        # Group consecutive hours into windows
        windows = []
        start = peak_hours[0]
        prev = peak_hours[0]
        for h in peak_hours[1:]:
            if h == prev + 1:
                prev = h
            else:
                windows.append((start, prev + 1))
                start = h
                prev = h
        windows.append((start, prev + 1))
        return windows
