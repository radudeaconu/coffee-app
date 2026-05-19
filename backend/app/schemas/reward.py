import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict


class RewardProduct(BaseModel):
    """Lightweight product reference embedded in a reward."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    image_url: str | None = None
    category: str | None = None


class RewardResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    description: str | None = None
    points_cost: int
    kind: str  # "single" | "bundle"
    discount_amount: Decimal | None = None
    image_url: str | None = None
    products: list[RewardProduct] = []
    is_featured: bool = False
    featured_reason: str | None = None  # personalised hint from the AI agent


class RewardsListResponse(BaseModel):
    points_balance: int
    singles: list[RewardResponse] = []
    bundles: list[RewardResponse] = []


class FeaturedRewardsResponse(BaseModel):
    points_balance: int
    featured: list[RewardResponse] = []


class RewardRedemptionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    reward_id: uuid.UUID
    points_spent: int
    code: str
    status: str
    expires_at: datetime | None = None
    created_at: datetime
    reward: RewardResponse | None = None
