import uuid

from fastapi import APIRouter, HTTPException, status

from app.api.deps import CurrentUser, DbSession
from app.models.reward import Reward, RewardKind
from app.schemas.reward import (
    FeaturedRewardsResponse,
    RewardProduct,
    RewardRedemptionResponse,
    RewardResponse,
    RewardsListResponse,
)
from app.services.reward_service import RewardService

router = APIRouter()


def _serialize_reward(
    reward: Reward,
    products,
    is_featured: bool = False,
    featured_reason: str | None = None,
) -> RewardResponse:
    return RewardResponse(
        id=reward.id,
        name=reward.name,
        description=reward.description,
        points_cost=reward.points_cost,
        kind=reward.kind.value if hasattr(reward.kind, "value") else str(reward.kind),
        discount_amount=reward.discount_amount,
        image_url=reward.image_url,
        products=[RewardProduct.model_validate(p) for p in products],
        is_featured=is_featured,
        featured_reason=featured_reason,
    )


@router.get("/", response_model=RewardsListResponse)
async def list_rewards(current_user: CurrentUser, db: DbSession):
    rewards = await RewardService.list_active(db)
    products_by_reward = await RewardService.hydrate_products(db, rewards)

    singles: list[RewardResponse] = []
    bundles: list[RewardResponse] = []
    for r in rewards:
        item = _serialize_reward(r, products_by_reward.get(r.id, []))
        kind = r.kind.value if hasattr(r.kind, "value") else str(r.kind)
        if kind == RewardKind.BUNDLE.value:
            bundles.append(item)
        else:
            singles.append(item)
    return RewardsListResponse(
        points_balance=current_user.loyalty_points,
        singles=singles,
        bundles=bundles,
    )


@router.get("/featured", response_model=FeaturedRewardsResponse)
async def featured_rewards(current_user: CurrentUser, db: DbSession):
    """Return up to 2 personalised featured rewards for the current user.

    Delegates to CustomerIntelligenceAgent which scores the catalog against
    the user's CustomerProfile (favorite product/category, reachability) and
    optionally rewrites the copy via LLM. Results are cached in-process for
    6h per user to bound LLM cost.
    """
    from app.agents.customer_intelligence import CustomerIntelligenceAgent

    agent = CustomerIntelligenceAgent()
    entries = await agent.generate_featured_rewards(db, current_user.id)
    if not entries:
        return FeaturedRewardsResponse(
            points_balance=current_user.loyalty_points, featured=[]
        )

    rewards_only = [e["reward"] for e in entries]
    products_by_reward = await RewardService.hydrate_products(db, rewards_only)
    featured = []
    for entry in entries:
        r = entry["reward"]
        item = _serialize_reward(
            r,
            products_by_reward.get(r.id, []),
            is_featured=True,
            featured_reason=entry.get("reason"),
        )
        # Override with personalised copy when the agent produced any.
        if entry.get("personalized_name"):
            item.name = entry["personalized_name"]
        if entry.get("personalized_description"):
            item.description = entry["personalized_description"]
        featured.append(item)

    return FeaturedRewardsResponse(
        points_balance=current_user.loyalty_points,
        featured=featured,
    )


@router.post("/{reward_id}/redeem", response_model=RewardRedemptionResponse, status_code=status.HTTP_201_CREATED)
async def redeem_reward(reward_id: uuid.UUID, current_user: CurrentUser, db: DbSession):
    try:
        redemption = await RewardService.redeem(db, current_user, reward_id)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    return RewardRedemptionResponse(
        id=redemption.id,
        reward_id=redemption.reward_id,
        points_spent=redemption.points_spent,
        code=redemption.code,
        status=redemption.status.value if hasattr(redemption.status, "value") else str(redemption.status),
        expires_at=redemption.expires_at,
        created_at=redemption.created_at,
        reward=_serialize_reward(redemption.reward, []) if redemption.reward else None,
    )


@router.post("/redemptions/{redemption_id}/cancel", response_model=RewardRedemptionResponse)
async def cancel_redemption(redemption_id: uuid.UUID, current_user: CurrentUser, db: DbSession):
    try:
        redemption = await RewardService.cancel(db, current_user, redemption_id)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    return RewardRedemptionResponse(
        id=redemption.id,
        reward_id=redemption.reward_id,
        points_spent=redemption.points_spent,
        code=redemption.code,
        status=redemption.status.value if hasattr(redemption.status, "value") else str(redemption.status),
        expires_at=redemption.expires_at,
        created_at=redemption.created_at,
        reward=None,
    )
