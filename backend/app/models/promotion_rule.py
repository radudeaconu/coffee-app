import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, func
from sqlalchemy.dialects.postgresql import JSON, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class PromotionRule(Base):
    __tablename__ = "promotion_rules"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    # Null location_id = applies to all locations
    location_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("locations.id"), nullable=True, index=True
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    discount_percent: Mapped[int] = mapped_column(Integer, nullable=False)
    # Null = applies to all products
    applicable_product_ids: Mapped[list | None] = mapped_column(JSON, nullable=True)
    start_hour: Mapped[int] = mapped_column(Integer, nullable=False)   # 0-23
    end_hour: Mapped[int] = mapped_column(Integer, nullable=False)     # 0-23
    days_of_week: Mapped[list] = mapped_column(JSON, nullable=False)   # [0-6], 0=Mon

    is_active: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    # True = suggested by system, awaiting owner approval
    auto_suggested: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_by: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    location: Mapped["Location"] = relationship(foreign_keys=[location_id], lazy="joined")
    created_by_user: Mapped["User"] = relationship(foreign_keys=[created_by], lazy="joined")
