import uuid
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.order import Order, OrderItem, OrderStatus
from app.models.product import Product
from app.models.user import User
from app.schemas.order import OrderCreate


class OrderService:
    @staticmethod
    async def create_order(db: AsyncSession, user_id: uuid.UUID, data: OrderCreate) -> Order:
        # Look up product prices
        product_ids = [item.product_id for item in data.items]
        result = await db.execute(select(Product).where(Product.id.in_(product_ids)))
        products = {p.id: p for p in result.scalars().all()}

        # Build order items and calculate total
        order_items = []
        total = Decimal("0")
        for item in data.items:
            product = products.get(item.product_id)
            if not product:
                raise ValueError(f"Product {item.product_id} not found")
            unit_price = product.price
            total += unit_price * item.quantity
            order_items.append(
                OrderItem(
                    product_id=item.product_id,
                    quantity=item.quantity,
                    unit_price=unit_price,
                    customizations=item.customizations,
                )
            )

        order = Order(
            user_id=user_id,
            location_id=data.location_id,
            total_amount=total,
            pickup_time=data.pickup_time,
            items=order_items,
        )
        db.add(order)
        await db.commit()

        # Re-fetch with relationships loaded
        return await OrderService.get_order(db, order.id)

    @staticmethod
    async def get_orders(db: AsyncSession, user_id: uuid.UUID) -> list[Order]:
        result = await db.execute(
            select(Order)
            .where(Order.user_id == user_id)
            .options(selectinload(Order.items).selectinload(OrderItem.product))
            .order_by(Order.created_at.desc())
        )
        return list(result.scalars().all())

    @staticmethod
    async def get_all_orders(
        db: AsyncSession,
        status: str | None = None,
        limit: int | None = None,
    ) -> list[Order]:
        stmt = (
            select(Order)
            .options(selectinload(Order.items).selectinload(OrderItem.product))
            .order_by(Order.created_at.desc())
        )
        if status:
            stmt = stmt.where(Order.status == OrderStatus(status))
        if limit:
            stmt = stmt.limit(limit)
        result = await db.execute(stmt)
        return list(result.scalars().all())

    @staticmethod
    async def get_order(db: AsyncSession, order_id: uuid.UUID) -> Order | None:
        result = await db.execute(
            select(Order)
            .where(Order.id == order_id)
            .options(selectinload(Order.items).selectinload(OrderItem.product))
        )
        return result.scalar_one_or_none()

    @staticmethod
    async def update_status(db: AsyncSession, order_id: uuid.UUID, status: str) -> Order | None:
        order = await OrderService.get_order(db, order_id)
        if not order:
            return None
        order.status = OrderStatus(status)

        # Award loyalty points when order is completed (1 point per RON)
        if OrderStatus(status) == OrderStatus.COMPLETED:
            user_result = await db.execute(select(User).where(User.id == order.user_id))
            user = user_result.scalar_one_or_none()
            if user:
                points = int(order.total_amount)
                user.loyalty_points += points

        await db.commit()
        await db.refresh(order)
        return await OrderService.get_order(db, order_id)
