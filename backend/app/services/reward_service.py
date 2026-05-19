"""RewardService — list, redeem and validate loyalty-point rewards."""

import secrets
import string
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.product import Product
from app.models.reward import RedemptionStatus, Reward, RewardKind, RewardRedemption
from app.models.user import User

REDEMPTION_TTL_DAYS = 7
CODE_ALPHABET = string.ascii_uppercase + string.digits


def _generate_code() -> str:
    return "".join(secrets.choice(CODE_ALPHABET) for _ in range(8))


class RewardService:
    @staticmethod
    async def list_active(db: AsyncSession) -> list[Reward]:
        result = await db.execute(
            select(Reward)
            .where(Reward.is_active == True)  # noqa: E712
            .order_by(Reward.sort_order.asc(), Reward.points_cost.asc())
        )
        return list(result.scalars().all())

    @staticmethod
    async def get_reward(db: AsyncSession, reward_id: uuid.UUID) -> Reward | None:
        result = await db.execute(select(Reward).where(Reward.id == reward_id))
        return result.scalar_one_or_none()

    @staticmethod
    async def hydrate_products(
        db: AsyncSession, rewards: list[Reward]
    ) -> dict[uuid.UUID, list[Product]]:
        """Return {reward_id: [Product, ...]} for the union of product_ids."""
        all_ids: set[uuid.UUID] = set()
        for r in rewards:
            if r.product_ids:
                for pid in r.product_ids:
                    try:
                        all_ids.add(uuid.UUID(pid) if isinstance(pid, str) else pid)
                    except (ValueError, TypeError):
                        continue
        if not all_ids:
            return {r.id: [] for r in rewards}
        result = await db.execute(select(Product).where(Product.id.in_(all_ids)))
        products = {p.id: p for p in result.scalars().all()}
        out: dict[uuid.UUID, list[Product]] = {}
        for r in rewards:
            ids = []
            for pid in r.product_ids or []:
                try:
                    ids.append(uuid.UUID(pid) if isinstance(pid, str) else pid)
                except (ValueError, TypeError):
                    continue
            out[r.id] = [products[pid] for pid in ids if pid in products]
        return out

    @staticmethod
    async def redeem(
        db: AsyncSession, user: User, reward_id: uuid.UUID
    ) -> RewardRedemption:
        reward = await RewardService.get_reward(db, reward_id)
        if not reward or not reward.is_active:
            raise ValueError("Reward not found")
        if user.loyalty_points < reward.points_cost:
            raise ValueError("Not enough loyalty points")

        # Debit points and create a pending redemption with a unique code.
        user.loyalty_points -= reward.points_cost

        # Retry a couple of times in case of code collision (extremely unlikely
        # with 8-char alphanumeric, but keep the DB happy).
        for _ in range(5):
            code = _generate_code()
            existing = await db.execute(
                select(RewardRedemption).where(RewardRedemption.code == code)
            )
            if not existing.scalar_one_or_none():
                break
        else:
            raise RuntimeError("Could not allocate a unique redemption code")

        redemption = RewardRedemption(
            user_id=user.id,
            reward_id=reward.id,
            points_spent=reward.points_cost,
            code=code,
            expires_at=datetime.now(timezone.utc) + timedelta(days=REDEMPTION_TTL_DAYS),
        )
        db.add(redemption)
        await db.commit()
        await db.refresh(redemption)
        return redemption

    @staticmethod
    async def cancel(
        db: AsyncSession, user: User, redemption_id: uuid.UUID
    ) -> RewardRedemption:
        result = await db.execute(
            select(RewardRedemption).where(RewardRedemption.id == redemption_id)
        )
        redemption = result.scalar_one_or_none()
        if not redemption or redemption.user_id != user.id:
            raise ValueError("Redemption not found")
        if redemption.status != RedemptionStatus.PENDING:
            raise ValueError("Only pending redemptions can be cancelled")

        # Refund points
        user.loyalty_points += redemption.points_spent
        redemption.status = RedemptionStatus.CANCELLED
        await db.commit()
        await db.refresh(redemption)
        return redemption

    @staticmethod
    async def validate_code(
        db: AsyncSession, user_id: uuid.UUID, code: str
    ) -> RewardRedemption | None:
        """Return a usable redemption for the given user+code, or None."""
        result = await db.execute(
            select(RewardRedemption).where(RewardRedemption.code == code.upper())
        )
        redemption = result.scalar_one_or_none()
        if not redemption:
            return None
        if redemption.user_id != user_id:
            return None
        if redemption.status != RedemptionStatus.PENDING:
            return None
        if redemption.expires_at:
            expires = redemption.expires_at
            if expires.tzinfo is None:
                expires = expires.replace(tzinfo=timezone.utc)
            if expires < datetime.now(timezone.utc):
                return None
        return redemption

    @staticmethod
    def reward_discount(reward: Reward, products_by_id: dict[uuid.UUID, Product]) -> Decimal:
        """Sum of the value the reward grants the customer.

        For SINGLE/BUNDLE rewards with product_ids: sum the matching product prices.
        For rewards with discount_amount: use that.
        """
        if reward.discount_amount is not None:
            return Decimal(reward.discount_amount)
        total = Decimal("0")
        for pid in reward.product_ids or []:
            try:
                key = uuid.UUID(pid) if isinstance(pid, str) else pid
            except (ValueError, TypeError):
                continue
            product = products_by_id.get(key)
            if product:
                total += product.price
        return total
