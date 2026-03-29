from fastapi import APIRouter

from app.api.deps import DbSession

router = APIRouter()


@router.post("/")
async def create_order(db: DbSession):
    return {"message": "Order created", "order_id": "placeholder"}


@router.get("/")
async def list_orders(db: DbSession):
    return {"orders": []}


@router.get("/{order_id}")
async def get_order(order_id: str, db: DbSession):
    return {"order_id": order_id, "status": "pending", "items": []}


@router.patch("/{order_id}/status")
async def update_order_status(order_id: str, status: str, db: DbSession):
    return {"order_id": order_id, "status": status}
