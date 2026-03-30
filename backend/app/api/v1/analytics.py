from datetime import date

from fastapi import APIRouter, HTTPException, status

from app.api.deps import CurrentUser, DbSession
from app.services.analytics_service import AnalyticsService

router = APIRouter()


@router.get("/revenue")
async def get_revenue(
    current_user: CurrentUser,
    db: DbSession,
    start_date: date | None = None,
    end_date: date | None = None,
):
    if current_user.role not in ("staff", "owner"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")
    return await AnalyticsService.get_revenue(db, start_date, end_date)


@router.get("/popular-items")
async def get_popular_items(
    current_user: CurrentUser,
    db: DbSession,
    limit: int = 10,
):
    if current_user.role not in ("staff", "owner"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")
    return await AnalyticsService.get_popular_items(db, limit)


@router.get("/order-volume")
async def get_order_volume(
    current_user: CurrentUser,
    db: DbSession,
    start_date: date | None = None,
    end_date: date | None = None,
):
    if current_user.role not in ("staff", "owner"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")
    return await AnalyticsService.get_order_volume(db, start_date, end_date)
