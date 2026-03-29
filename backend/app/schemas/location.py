import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class LocationCreate(BaseModel):
    name: str = Field(min_length=1)
    address: str = Field(min_length=1)
    latitude: float | None = None
    longitude: float | None = None
    opening_hours: dict | None = None


class LocationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    address: str
    latitude: float | None
    longitude: float | None
    is_active: bool
    opening_hours: dict | None
    created_at: datetime
