import uuid
from datetime import date
from typing import Optional

from pydantic import BaseModel, ConfigDict


class DemandForecastItem(BaseModel):
    """One forecast slot: (location, optional product, date, hour)."""
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    location_id: uuid.UUID
    product_id: Optional[uuid.UUID]
    target_date: date
    hour_slot: int
    predicted_quantity: float
    confidence: float


class DemandHeatmapResponse(BaseModel):
    location_id: uuid.UUID
    target_date: date
    heatmap: dict[int, float]  # {hour: predicted_quantity}
    peak_hours: list[tuple[int, int]]


class HappyHourSuggestion(BaseModel):
    start_hour: int
    end_hour: int
    avg_predicted_quantity: float
    suggested_discount_percent: int
    reason: str


class HappyHourResponse(BaseModel):
    location_id: uuid.UUID
    target_date: date
    suggestions: list[HappyHourSuggestion]
