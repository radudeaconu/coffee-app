from fastapi import APIRouter

from app.api.v1 import (
    analytics,
    availability,
    chat,
    forecasts,
    locations,
    menu,
    orders,
    payments,
    promotions,
    rewards,
    schedules,
    users,
)

api_v1_router = APIRouter(prefix="/api/v1")

api_v1_router.include_router(orders.router, prefix="/orders", tags=["orders"])
api_v1_router.include_router(menu.router, prefix="/menu", tags=["menu"])
api_v1_router.include_router(users.router, prefix="/users", tags=["users"])
api_v1_router.include_router(analytics.router, prefix="/analytics", tags=["analytics"])
api_v1_router.include_router(locations.router, prefix="/locations", tags=["locations"])
api_v1_router.include_router(availability.router, prefix="/availability", tags=["availability"])
api_v1_router.include_router(schedules.router, prefix="/schedules", tags=["schedules"])
api_v1_router.include_router(chat.router, prefix="/chat", tags=["chat"])
api_v1_router.include_router(forecasts.router, prefix="/forecasts", tags=["forecasts"])
api_v1_router.include_router(promotions.router, prefix="/promotions", tags=["promotions"])
api_v1_router.include_router(payments.router, prefix="/payments", tags=["payments"])
api_v1_router.include_router(rewards.router, prefix="/rewards", tags=["rewards"])
