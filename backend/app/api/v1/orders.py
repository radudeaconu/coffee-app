import uuid

from fastapi import APIRouter, HTTPException, status

from app.api.deps import CurrentUser, DbSession
from app.schemas.order import OrderCreate, OrderResponse, OrderStatusUpdate
from app.services.notification_service import NotificationService
from app.services.order_service import OrderService

router = APIRouter()


@router.post("/", response_model=OrderResponse, status_code=status.HTTP_201_CREATED)
async def create_order(data: OrderCreate, current_user: CurrentUser, db: DbSession):
    try:
        order = await OrderService.create_order(db, current_user.id, data)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    return order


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

    if data.status == "ready":
        await NotificationService.notify_user(
            db, order.user_id, "Comanda e gata!", "Comanda ta este pregătită pentru ridicare."
        )

    return order
