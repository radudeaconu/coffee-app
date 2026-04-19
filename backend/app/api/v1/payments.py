"""Stripe payment endpoints: webhook (source of truth) + owner-triggered refunds."""
from __future__ import annotations

import logging
import uuid
from decimal import Decimal

from fastapi import APIRouter, HTTPException, Request, status
from sqlalchemy import select

from app.api.deps import CurrentUser, DbSession
from app.models.order import Order, OrderStatus, PaymentStatus
from app.models.user import User
from app.schemas.order import OrderResponse
from app.services.payment_service import PaymentError, PaymentService

logger = logging.getLogger(__name__)

router = APIRouter()


@router.post("/webhook", status_code=status.HTTP_200_OK)
async def stripe_webhook(request: Request, db: DbSession):
    """Handle Stripe payment_intent.* events.

    This endpoint must read the raw request body (not the parsed JSON) because
    signature verification depends on the exact bytes Stripe signed.
    """
    payload = await request.body()
    sig_header = request.headers.get("stripe-signature", "")

    try:
        event = PaymentService.construct_event(payload, sig_header)
    except PaymentError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    event_type = event["type"]
    intent = event["data"]["object"]
    intent_id = intent["id"]

    result = await db.execute(select(Order).where(Order.payment_intent_id == intent_id))
    order = result.scalar_one_or_none()
    if order is None:
        # Orders may be created for other products on the same Stripe account in
        # the future; not finding one here is not a 4xx — just acknowledge.
        logger.warning("Webhook %s received for unknown PaymentIntent %s", event_type, intent_id)
        return {"received": True}

    if event_type == "payment_intent.succeeded":
        # Idempotent: skip if we've already marked it paid.
        if order.payment_status == PaymentStatus.PAID:
            return {"received": True, "idempotent": True}
        order.status = OrderStatus.PENDING
        order.payment_status = PaymentStatus.PAID
        order.amount_paid = order.total_amount
        await db.commit()
        return {"received": True}

    if event_type in ("payment_intent.payment_failed", "payment_intent.canceled"):
        if order.payment_status in (PaymentStatus.FAILED, PaymentStatus.REFUNDED):
            return {"received": True, "idempotent": True}
        order.status = OrderStatus.CANCELLED
        order.payment_status = PaymentStatus.FAILED
        # Restore any credit we debited at order creation.
        if order.credit_applied and order.credit_applied > 0:
            user_result = await db.execute(select(User).where(User.id == order.user_id))
            user = user_result.scalar_one_or_none()
            if user is not None:
                user.credit_balance += order.credit_applied
        await db.commit()
        return {"received": True}

    # Any other event type — acknowledge, do nothing.
    logger.info("Ignoring Stripe event %s for order %s", event_type, order.id)
    return {"received": True}


@router.post("/refund/{order_id}", response_model=OrderResponse)
async def refund_order(order_id: uuid.UUID, current_user: CurrentUser, db: DbSession):
    """Refund a paid order. Owner-only. Returns the updated order."""
    if current_user.role != "owner":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Owner only")

    result = await db.execute(select(Order).where(Order.id == order_id))
    order = result.scalar_one_or_none()
    if order is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    if order.payment_status != PaymentStatus.PAID:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Order is not in a refundable state (payment_status={order.payment_status.value})",
        )

    # Refund card portion via Stripe (if any was charged).
    if order.payment_intent_id and order.amount_paid and order.amount_paid > 0:
        try:
            PaymentService.refund(order.payment_intent_id, amount=order.amount_paid)
        except PaymentError as e:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Refund failed: {e}",
            )

    # Restore credit portion to the user.
    if order.credit_applied and order.credit_applied > 0:
        user_result = await db.execute(select(User).where(User.id == order.user_id))
        user = user_result.scalar_one_or_none()
        if user is not None:
            user.credit_balance += order.credit_applied

    order.payment_status = PaymentStatus.REFUNDED
    order.status = OrderStatus.CANCELLED
    await db.commit()

    # Re-fetch with items loaded for the response.
    from app.services.order_service import OrderService

    refreshed = await OrderService.get_order(db, order.id)
    return refreshed
