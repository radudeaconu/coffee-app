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

    @classmethod
    def from_orm_instance(cls, obj: object) -> "AvailabilityResponse":
        """Create from ORM with time-to-str conversion."""
        import datetime as dt
        st = obj.start_time  # type: ignore[attr-defined]
        et = obj.end_time  # type: ignore[attr-defined]
        return cls(
            id=obj.id,  # type: ignore[attr-defined]
            user_id=obj.user_id,  # type: ignore[attr-defined]
            day_of_week=obj.day_of_week,  # type: ignore[attr-defined]
            start_time=st.strftime("%H:%M") if isinstance(st, dt.time) else st,
            end_time=et.strftime("%H:%M") if isinstance(et, dt.time) else et,
            week_start_date=obj.week_start_date,  # type: ignore[attr-defined]
            created_at=obj.created_at,  # type: ignore[attr-defined]
        )
