"""Forecast API endpoints — demand heatmaps and Happy Hour suggestions.

All endpoints are owner-only (operational intelligence).
"""

import uuid
from datetime import date
from typing import Optional

from fastapi import APIRouter, HTTPException, status

from app.api.deps import CurrentUser, DbSession
from app.schemas.forecast import DemandHeatmapResponse, HappyHourResponse, HappyHourSuggestion

router = APIRouter()


@router.get("/demand", response_model=DemandHeatmapResponse)
async def get_demand_heatmap(
    current_user: CurrentUser,
    db: DbSession,
    location_id: uuid.UUID,
    target_date: Optional[date] = None,
):
    """Return demand heatmap (hour → predicted quantity) for a location and date."""
    if current_user.role not in ("staff", "owner"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")

    from app.agents.demand_forecast_agent import DemandForecastAgent
    agent = DemandForecastAgent()

    heatmap = await agent.get_demand_heatmap(db, location_id, target_date)
    peak_hours = agent.compute_peak_hours(heatmap)

    return DemandHeatmapResponse(
        location_id=location_id,
        target_date=target_date or date.today(),
        heatmap=heatmap,
        peak_hours=peak_hours,
    )


@router.get("/happy-hour", response_model=HappyHourResponse)
async def get_happy_hour_suggestions(
    current_user: CurrentUser,
    db: DbSession,
    location_id: uuid.UUID,
    target_date: Optional[date] = None,
):
    """Return Happy Hour slot suggestions (low-demand windows) for a location."""
    if current_user.role != "owner":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")

    from app.agents.demand_forecast_agent import DemandForecastAgent
    agent = DemandForecastAgent()

    raw = await agent.get_happy_hour_suggestions(db, location_id, target_date)
    suggestions = [HappyHourSuggestion(**s) for s in raw]

    return HappyHourResponse(
        location_id=location_id,
        target_date=target_date or date.today(),
        suggestions=suggestions,
    )


@router.post("/refresh", status_code=status.HTTP_202_ACCEPTED)
async def trigger_forecast_refresh(
    current_user: CurrentUser,
    db: DbSession,
):
    """Manually trigger a demand forecast refresh for all locations (owner only)."""
    if current_user.role != "owner":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")

    from app.agents.demand_forecast_agent import DemandForecastAgent
    agent = DemandForecastAgent()
    count = await agent.run_forecast(db)

    return {"message": f"Forecast refreshed: {count} rows updated"}
