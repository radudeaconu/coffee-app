import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import settings
from app.models.order import Order, OrderItem, OrderStatus, PaymentStatus
from app.models.product import Product
from app.models.reward import RedemptionStatus
from app.models.user import User
from app.schemas.order import OrderCreate, OrderUpdate
from app.services.payment_service import PaymentService
from app.services.reward_service import RewardService


class OrderService:
    @staticmethod
    async def create_order(
        db: AsyncSession, user_id: uuid.UUID, data: OrderCreate
    ) -> tuple[Order, str | None, Decimal]:
        """Create an order and (if card payment is needed) a Stripe PaymentIntent.

        Returns (order, client_secret, reward_discount). client_secret is None
        when the order is fully covered by credit/reward and no card charge is
        required. reward_discount is the value of the applied redemption (0 if
        none).
        """
        # Look up product prices
        product_ids = [item.product_id for item in data.items]
        result = await db.execute(select(Product).where(Product.id.in_(product_ids)))
        products = {p.id: p for p in result.scalars().all()}

        # Build order items and calculate gross subtotal
        order_items = []
        gross = Decimal("0")
        for item in data.items:
            product = products.get(item.product_id)
            if not product:
                raise ValueError(f"Product {item.product_id} not found")
            unit_price = product.price
            gross += unit_price * item.quantity
            order_items.append(
                OrderItem(
                    product_id=item.product_id,
                    quantity=item.quantity,
                    unit_price=unit_price,
                    customizations=item.customizations,
                )
            )

        # Apply a loyalty redemption first (it discounts off the gross before
        # credit and card). The redemption is validated against the requesting
        # user, marked APPLIED on success, and tied to this order id.
        reward_discount = Decimal("0")
        redemption = None
        if data.redemption_code:
            redemption = await RewardService.validate_code(db, user_id, data.redemption_code)
            if not redemption:
                raise ValueError("Invalid or expired redemption code")
            reward_discount = RewardService.reward_discount(redemption.reward, products)
            # Cap at the gross so we never push the total negative.
            reward_discount = min(reward_discount, gross)

        subtotal_after_reward = gross - reward_discount

        # Apply credit balance up-front. Debiting immediately prevents
        # double-spending across concurrent orders; the webhook failure path
        # restores credit if the card charge never succeeds.
        user_result = await db.execute(select(User).where(User.id == user_id))
        user = user_result.scalar_one_or_none()
        credit_applied = Decimal("0")
        if user and user.credit_balance > 0:
            credit_applied = min(user.credit_balance, subtotal_after_reward)
            user.credit_balance -= credit_applied

        amount_due = subtotal_after_reward - credit_applied

        order = Order(
            user_id=user_id,
            location_id=data.location_id,
            total_amount=amount_due,
            pickup_time=data.pickup_time,
            items=order_items,
            credit_applied=credit_applied,
        )

        client_secret: str | None = None
        if amount_due > 0:
            order.status = OrderStatus.AWAITING_PAYMENT
            order.payment_status = PaymentStatus.PENDING
            db.add(order)
            await db.flush()  # get order.id before creating the PaymentIntent
            intent = PaymentService.create_payment_intent(
                amount=amount_due,
                metadata={"order_id": str(order.id), "user_id": str(user_id)},
            )
            order.payment_intent_id = intent["id"]
            client_secret = intent["client_secret"]
        else:
            # Credit covered the full total — no card step needed.
            order.status = OrderStatus.PENDING
            order.payment_status = PaymentStatus.PAID
            db.add(order)

        # Stamp the redemption with the new order id so it can be reconciled
        # later (e.g. analytics, downstream cancellation).
        if redemption:
            redemption.status = RedemptionStatus.APPLIED
            redemption.order_id = order.id
            redemption.redeemed_at = datetime.now(timezone.utc)

        await db.commit()
        refreshed = await OrderService.get_order(db, order.id)
        return refreshed, client_secret, reward_discount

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
        refreshed = await OrderService.get_order(db, order_id)

        # Trigger async profile update after order completion (non-blocking)
        if OrderStatus(status) == OrderStatus.COMPLETED and refreshed:
            from app.services.agent_orchestrator import on_order_completed
            await on_order_completed(db, refreshed.user_id)

        return refreshed

    @staticmethod
    async def update_order(
        db: AsyncSession, order_id: uuid.UUID, user_id: uuid.UUID, data: OrderUpdate
    ) -> tuple[Order, Decimal, Decimal]:
        """Update order items and/or pickup_time. Returns (order, amount_due, credit_added)."""
        order = await OrderService.get_order(db, order_id)
        if not order:
            raise ValueError("Order not found")
        if order.user_id != user_id:
            raise PermissionError("Not your order")
        if order.status != OrderStatus.PENDING:
            raise ValueError("Only pending orders can be modified")

        amount_due = Decimal("0")
        credit_added = Decimal("0")

        if data.items is not None:
            old_total = order.total_amount

            # Look up product prices
            product_ids = [item.product_id for item in data.items]
            result = await db.execute(select(Product).where(Product.id.in_(product_ids)))
            products = {p.id: p for p in result.scalars().all()}

            # Delete old items
            for item in order.items:
                await db.delete(item)

            # Create new items
            new_total = Decimal("0")
            new_items = []
            for item in data.items:
                product = products.get(item.product_id)
                if not product:
                    raise ValueError(f"Product {item.product_id} not found")
                unit_price = product.price
                new_total += unit_price * item.quantity
                new_items.append(
                    OrderItem(
                        order_id=order_id,
                        product_id=item.product_id,
                        quantity=item.quantity,
                        unit_price=unit_price,
                        customizations=item.customizations,
                    )
                )

            diff = new_total - old_total
            if diff < 0:
                # Refund difference as credit
                credit_added = abs(diff)
                user_result = await db.execute(select(User).where(User.id == user_id))
                user = user_result.scalar_one_or_none()
                if user:
                    user.credit_balance += credit_added
            elif diff > 0:
                amount_due = diff

            order.total_amount = new_total
            for ni in new_items:
                db.add(ni)

        if data.pickup_time is not None:
            order.pickup_time = data.pickup_time

        await db.commit()
        updated_order = await OrderService.get_order(db, order_id)
        return updated_order, amount_due, credit_added
