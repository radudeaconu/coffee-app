import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class OrderItemCreate(BaseModel):
    product_id: uuid.UUID
    quantity: int = Field(ge=1)
    customizations: dict | None = None


class OrderCreate(BaseModel):
    location_id: uuid.UUID
    items: list[OrderItemCreate] = Field(min_length=1)
    pickup_time: datetime | None = None


class OrderItemResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    product_id: uuid.UUID
    product_name: str | None = None
    quantity: int
    unit_price: Decimal
    customizations: dict | None


class OrderResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    location_id: uuid.UUID
    location_name: str | None = None
    status: str
    total_amount: Decimal
    pickup_time: datetime | None = None
    items: list[OrderItemResponse]
    created_at: datetime


class OrderUpdate(BaseModel):
    items: list[OrderItemCreate] | None = None
    pickup_time: datetime | None = None


class OrderUpdateResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    location_id: uuid.UUID
    location_name: str | None = None
    status: str
    total_amount: Decimal
    pickup_time: datetime | None = None
    items: list[OrderItemResponse]
    created_at: datetime
    amount_due: Decimal = Decimal("0")
    credit_added: Decimal = Decimal("0")


class OrderStatusUpdate(BaseModel):
    status: str
