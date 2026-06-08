import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.schemas.reward import RewardProduct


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


class CustomerProfileResponse(BaseModel):
    """Behavioural profile served to the mobile "Profilul meu AI" screen.

    Built by CustomerIntelligenceAgent.compute_profile() after every completed order.
    """

    model_config = ConfigDict(from_attributes=True)

    favorite_category: str | None = None
    preferred_hour_start: int | None = None
    preferred_hour_end: int | None = None
    preferred_days: list[int] | None = None
    avg_order_value: float | None = None
    total_orders: int = 0
    total_spent: float = 0.0
    visit_frequency_days: float | None = None
    last_order_date: datetime | None = None
    churn_risk_score: float = 0.0
    segment_label: str | None = None
    favorite_products: list[RewardProduct] = []
