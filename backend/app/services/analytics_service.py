from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.order import Order, OrderItem, OrderStatus
from app.models.product import Product


class AnalyticsService:
    @staticmethod
    async def get_revenue(
        db: AsyncSession,
        start_date: date | None = None,
        end_date: date | None = None,
    ) -> dict:
        stmt = select(func.coalesce(func.sum(Order.total_amount), 0)).where(
            Order.status != OrderStatus.CANCELLED
        )
        if start_date:
            stmt = stmt.where(func.date(Order.created_at) >= start_date)
        if end_date:
            stmt = stmt.where(func.date(Order.created_at) <= end_date)

        result = await db.execute(stmt)
        total = result.scalar_one()

        return {
            "total_revenue": float(total),
            "start_date": str(start_date) if start_date else None,
            "end_date": str(end_date) if end_date else None,
        }

    @staticmethod
    async def get_popular_items(db: AsyncSession, limit: int = 10) -> list[dict]:
        stmt = (
            select(
                Product.id,
                Product.name,
                Product.category,
                func.sum(OrderItem.quantity).label("total_quantity"),
                func.sum(OrderItem.quantity * OrderItem.unit_price).label("total_revenue"),
            )
            .join(OrderItem, OrderItem.product_id == Product.id)
            .join(Order, Order.id == OrderItem.order_id)
            .where(Order.status != OrderStatus.CANCELLED)
            .group_by(Product.id, Product.name, Product.category)
            .order_by(func.sum(OrderItem.quantity).desc())
            .limit(limit)
        )
        result = await db.execute(stmt)
        rows = result.all()
        return [
            {
                "product_id": str(row.id),
                "product_name": row.name,
                "category": row.category,
                "total_quantity": int(row.total_quantity),
                "total_revenue": float(row.total_revenue),
            }
            for row in rows
        ]

    @staticmethod
    async def get_order_volume(
        db: AsyncSession,
        start_date: date | None = None,
        end_date: date | None = None,
    ) -> dict:
        stmt = select(func.count(Order.id)).where(
            Order.status != OrderStatus.CANCELLED
        )
        if start_date:
            stmt = stmt.where(func.date(Order.created_at) >= start_date)
        if end_date:
            stmt = stmt.where(func.date(Order.created_at) <= end_date)

        result = await db.execute(stmt)
        total = result.scalar_one()

        # Active orders (pending + preparing)
        active_stmt = select(func.count(Order.id)).where(
            Order.status.in_([OrderStatus.PENDING, OrderStatus.PREPARING])
        )
        active_result = await db.execute(active_stmt)
        active = active_result.scalar_one()

        return {
            "total_orders": total,
            "active_orders": active,
            "start_date": str(start_date) if start_date else None,
            "end_date": str(end_date) if end_date else None,
        }
