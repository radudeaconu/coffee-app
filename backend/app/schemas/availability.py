import uuid
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field


class AvailabilitySlot(BaseModel):
    day_of_week: int = Field(ge=0, le=6)
    start_time: str  # "HH:MM"
    end_time: str  # "HH:MM"


class AvailabilityCreate(BaseModel):
    week_start_date: date
    slots: list[AvailabilitySlot]


class AvailabilityResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    day_of_week: int
    start_time: str
    end_time: str
    week_start_date: date
    created_at: datetime
