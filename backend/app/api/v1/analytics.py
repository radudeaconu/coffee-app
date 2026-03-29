from fastapi import APIRouter

from app.api.deps import DbSession

router = APIRouter()


@router.get("/revenue")
async def get_revenue(db: DbSession):
    return {"total_revenue": 0, "period": "today"}


@router.get("/popular-items")
async def get_popular_items(db: DbSession):
    return {"items": []}


@router.get("/order-volume")
async def get_order_volume(db: DbSession):
    return {"total_orders": 0, "period": "today"}
