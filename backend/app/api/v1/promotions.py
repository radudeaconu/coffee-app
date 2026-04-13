"""Promotions API — CRUD for PromotionRule (owner only)."""

import uuid
from typing import Optional

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from app.api.deps import CurrentUser, DbSession
from app.models.promotion_rule import PromotionRule
from app.schemas.promotion import PromotionCreate, PromotionResponse, PromotionUpdate

router = APIRouter()


@router.post("/", response_model=PromotionResponse, status_code=status.HTTP_201_CREATED)
async def create_promotion(
    data: PromotionCreate,
    current_user: CurrentUser,
    db: DbSession,
):
    if current_user.role != "owner":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")

    rule = PromotionRule(
        location_id=data.location_id,
        name=data.name,
        discount_percent=data.discount_percent,
        applicable_product_ids=[str(pid) for pid in data.applicable_product_ids] if data.applicable_product_ids else None,
        start_hour=data.start_hour,
        end_hour=data.end_hour,
        days_of_week=data.days_of_week,
        is_active=data.is_active,
        auto_suggested=data.auto_suggested,
        created_by=current_user.id,
    )
    db.add(rule)
    await db.commit()
    await db.refresh(rule)
    return rule


@router.get("/", response_model=list[PromotionResponse])
async def list_promotions(
    current_user: CurrentUser,
    db: DbSession,
    location_id: Optional[uuid.UUID] = None,
    active_only: bool = False,
):
    if current_user.role not in ("staff", "owner"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")

    stmt = select(PromotionRule)
    if location_id:
        stmt = stmt.where(
            (PromotionRule.location_id == location_id) | (PromotionRule.location_id == None)
        )
    if active_only:
        stmt = stmt.where(PromotionRule.is_active == True)

    result = await db.execute(stmt)
    return list(result.scalars().all())


@router.put("/{promotion_id}", response_model=PromotionResponse)
async def update_promotion(
    promotion_id: uuid.UUID,
    data: PromotionUpdate,
    current_user: CurrentUser,
    db: DbSession,
):
    if current_user.role != "owner":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")

    result = await db.execute(select(PromotionRule).where(PromotionRule.id == promotion_id))
    rule = result.scalar_one_or_none()
    if not rule:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Promotion not found")

    for field, value in data.model_dump(exclude_unset=True).items():
        if field == "applicable_product_ids" and value is not None:
            value = [str(pid) for pid in value]
        setattr(rule, field, value)

    await db.commit()
    await db.refresh(rule)
    return rule


@router.delete("/{promotion_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_promotion(
    promotion_id: uuid.UUID,
    current_user: CurrentUser,
    db: DbSession,
):
    if current_user.role != "owner":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")

    result = await db.execute(select(PromotionRule).where(PromotionRule.id == promotion_id))
    rule = result.scalar_one_or_none()
    if not rule:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Promotion not found")

    await db.delete(rule)
    await db.commit()
