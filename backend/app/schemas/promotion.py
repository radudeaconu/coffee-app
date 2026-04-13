import uuid
from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict


class PromotionCreate(BaseModel):
    location_id: Optional[uuid.UUID] = None
    name: str
    discount_percent: int
    applicable_product_ids: Optional[list[uuid.UUID]] = None
    start_hour: int
    end_hour: int
    days_of_week: list[int]  # 0=Mon, 6=Sun
    is_active: bool = False
    auto_suggested: bool = False


class PromotionUpdate(BaseModel):
    name: Optional[str] = None
    discount_percent: Optional[int] = None
    applicable_product_ids: Optional[list[uuid.UUID]] = None
    start_hour: Optional[int] = None
    end_hour: Optional[int] = None
    days_of_week: Optional[list[int]] = None
    is_active: Optional[bool] = None


class PromotionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    location_id: Optional[uuid.UUID]
    name: str
    discount_percent: int
    applicable_product_ids: Optional[list]
    start_hour: int
    end_hour: int
    days_of_week: list
    is_active: bool
    auto_suggested: bool
    created_by: uuid.UUID
    created_at: datetime
