import uuid
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict


class GenerateScheduleRequest(BaseModel):
    location_id: uuid.UUID
    week_start_date: date
    use_ai: bool = True


class ShiftResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    location_id: uuid.UUID
    week_start_date: date
    day_of_week: int
    start_time: str
    end_time: str
    is_cross_location: bool
    staff_name: str
    created_at: datetime


class WeekScheduleResponse(BaseModel):
    location_id: uuid.UUID
    location_name: str
    week_start_date: date
    shifts: list[ShiftResponse]
    generated_at: datetime | None = None
