import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8)
    full_name: str = Field(min_length=1)


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    full_name: str
    role: str
    is_active: bool
    loyalty_points: int = 0
    credit_balance: Decimal = Decimal("0")
    location_id: uuid.UUID | None = None
    created_at: datetime


class UserUpdate(BaseModel):
    full_name: str | None = None
    push_token: str | None = None


class StaffCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8)
    full_name: str = Field(min_length=1)
    role: str = Field(default="staff", pattern="^(staff|owner)$")


class RoleUpdate(BaseModel):
    role: str = Field(pattern="^(staff|owner)$")


class LocationAssign(BaseModel):
    location_id: uuid.UUID
