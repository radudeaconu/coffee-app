import uuid

from fastapi import APIRouter, HTTPException, status

from app.api.deps import CurrentUser, DbSession
from app.core.config import settings
from app.schemas.order import (
    OrderCreate,
    OrderCreateResponse,
    OrderResponse,
    OrderStatusUpdate,
    OrderUpdate,
    OrderUpdateResponse,
)
from app.services.notification_service import NotificationService
from app.services.order_service import OrderService
from app.services.payment_service import PaymentError

router = APIRouter()


@router.post("/", response_model=OrderCreateResponse, status_code=status.HTTP_201_CREATED)
async def create_order(data: OrderCreate, current_user: CurrentUser, db: DbSession):
    try:
        order, client_secret, reward_discount = await OrderService.create_order(
            db, current_user.id, data
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except PaymentError as e:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Payment provider error: {e}",
        )

    response = OrderCreateResponse.model_validate(order)
    response.reward_discount = reward_discount
    if client_secret:
        response.payment_required = True
        response.client_secret = client_secret
        response.publishable_key = settings.STRIPE_PUBLISHABLE_KEY or None
    return response


@router.get("/", response_model=list[OrderResponse])
async def list_orders(
    current_user: CurrentUser,
    db: DbSession,
    status: str | None = None,
    limit: int | None = None,
):
    if current_user.role in ("staff", "owner"):
        return await OrderService.get_all_orders(db, status, limit)
    return await OrderService.get_orders(db, current_user.id)


@router.get("/{order_id}", response_model=OrderResponse)
async def get_order(order_id: uuid.UUID, current_user: CurrentUser, db: DbSession):
    order = await OrderService.get_order(db, order_id)
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    if order.user_id != current_user.id and current_user.role not in ("staff", "owner"):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    return order


@router.put("/{order_id}", response_model=OrderUpdateResponse)
async def update_order(
    order_id: uuid.UUID, data: OrderUpdate, current_user: CurrentUser, db: DbSession
):
    try:
        order, amount_due, credit_added = await OrderService.update_order(
            db, order_id, current_user.id, data
        )
    except PermissionError:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not your order")
    except ValueError as e:
        msg = str(e)
        if "pending" in msg.lower():
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=msg)
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=msg)

    response = OrderUpdateResponse.model_validate(order)
    response.amount_due = amount_due
    response.credit_added = credit_added
    return response


@router.patch("/{order_id}/status", response_model=OrderResponse)
async def update_order_status(
    order_id: uuid.UUID, data: OrderStatusUpdate, current_user: CurrentUser, db: DbSession
):
    # Only staff/owner can update status
    if current_user.role not in ("staff", "owner"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")
    order = await OrderService.update_status(db, order_id, data.status)
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")

    short_id = str(order.id)[:8].upper()
    status_notifications = {
        "preparing": ("Comanda în preparare", f"Comanda ta #{short_id} este acum în preparare."),
        "ready": ("Comanda e gata!", f"Comanda ta #{short_id} este pregătită pentru ridicare."),
        "completed": ("Comanda ridicată", f"Mulțumim! Comanda #{short_id} a fost finalizată."),
        "cancelled": ("Comanda anulată", f"Comanda ta #{short_id} a fost anulată."),
    }
    notif = status_notifications.get(data.status)
    if notif:
        await NotificationService.notify_user(db, order.user_id, notif[0], notif[1])

    return order
