import enum
import uuid
from datetime import datetime

from sqlalchemy import DateTime, Enum, Float, Integer, Numeric, String, Text, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSON, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class OfferType(str, enum.Enum):
    WELCOME_BACK = "welcome_back"
    LOYALTY_REWARD = "loyalty_reward"
    HAPPY_HOUR = "happy_hour"
    UPSELL = "upsell"


class CustomerProfile(Base):
    __tablename__ = "customer_profiles"
    __table_args__ = (
        UniqueConstraint("user_id", name="uq_customer_profile_user"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False, index=True)

    # Behavioral data (computed deterministically from order history)
    favorite_product_ids: Mapped[list | None] = mapped_column(JSON, nullable=True)
    favorite_category: Mapped[str | None] = mapped_column(String(100), nullable=True)
    preferred_hour_start: Mapped[int | None] = mapped_column(Integer, nullable=True)  # 0-23
    preferred_hour_end: Mapped[int | None] = mapped_column(Integer, nullable=True)    # 0-23
    preferred_days: Mapped[list | None] = mapped_column(JSON, nullable=True)          # [0-6]

    # Aggregates
    avg_order_value: Mapped[float | None] = mapped_column(Float, nullable=True)
    total_orders: Mapped[int] = mapped_column(Integer, default=0, nullable=False, server_default="0")
    total_spent: Mapped[float] = mapped_column(Float, default=0.0, nullable=False, server_default="0")
    visit_frequency_days: Mapped[float | None] = mapped_column(Float, nullable=True)  # avg days between orders

    # Engagement signals
    last_order_date: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    churn_risk_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False, server_default="0")
    segment_label: Mapped[str | None] = mapped_column(String(255), nullable=True)

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )
