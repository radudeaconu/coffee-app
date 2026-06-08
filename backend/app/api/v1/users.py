import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, Response, status
from sqlalchemy import select

from app.api.deps import CurrentUser, DbSession
from app.core.security import create_access_token
from app.models.customer_profile import CustomerProfile, OfferType
from app.models.product import Product
from app.models.sent_offer import SentOffer
from app.schemas.offer import SentOfferResponse
from app.schemas.token import Token
from app.schemas.user import (
    CustomerProfileResponse,
    LocationAssign,
    RoleUpdate,
    StaffCreate,
    UserCreate,
    UserLogin,
    UserResponse,
    UserUpdate,
)
from app.services.user_service import UserService

router = APIRouter()


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def register(data: UserCreate, db: DbSession):
    user = await UserService.register(db, data)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email already registered",
        )
    return user


@router.post("/login", response_model=Token)
async def login(data: UserLogin, db: DbSession):
    user = await UserService.authenticate(db, data.email, data.password)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )
    access_token = create_access_token(data={"sub": str(user.id)})
    return Token(access_token=access_token)


@router.get("/me", response_model=UserResponse)
async def get_me(current_user: CurrentUser):
    return current_user


@router.put("/me", response_model=UserResponse)
async def update_me(data: UserUpdate, current_user: CurrentUser, db: DbSession):
    user = await UserService.update_profile(db, current_user.id, data)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return user


@router.get(
    "/me/profile",
    response_model=CustomerProfileResponse,
    responses={204: {"description": "Profile not yet computed (no orders)"}},
)
async def get_my_customer_profile(current_user: CurrentUser, db: DbSession):
    """Behavioural profile built by CustomerIntelligenceAgent from order history."""
    result = await db.execute(
        select(CustomerProfile).where(CustomerProfile.user_id == current_user.id)
    )
    profile = result.scalar_one_or_none()
    if profile is None:
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    favorite_products: list[Product] = []
    if profile.favorite_product_ids:
        try:
            ids = [uuid.UUID(str(pid)) for pid in profile.favorite_product_ids]
        except (ValueError, TypeError):
            ids = []
        if ids:
            res = await db.execute(select(Product).where(Product.id.in_(ids)))
            by_id = {p.id: p for p in res.scalars().all()}
            favorite_products = [by_id[i] for i in ids if i in by_id]

    return CustomerProfileResponse(
        favorite_category=profile.favorite_category,
        preferred_hour_start=profile.preferred_hour_start,
        preferred_hour_end=profile.preferred_hour_end,
        preferred_days=profile.preferred_days,
        avg_order_value=profile.avg_order_value,
        total_orders=profile.total_orders,
        total_spent=profile.total_spent,
        visit_frequency_days=profile.visit_frequency_days,
        last_order_date=profile.last_order_date,
        churn_risk_score=profile.churn_risk_score,
        segment_label=profile.segment_label,
        favorite_products=favorite_products,
    )


@router.get("/me/offers", response_model=list[SentOfferResponse])
async def list_my_offers(
    current_user: CurrentUser,
    db: DbSession,
    offer_type: OfferType | None = None,
):
    """Active personalised offers (not redeemed, not expired) for the current user."""
    now = datetime.now(timezone.utc)
    query = (
        select(SentOffer)
        .where(SentOffer.user_id == current_user.id)
        .where(SentOffer.redeemed_at.is_(None))
        .where((SentOffer.expires_at.is_(None)) | (SentOffer.expires_at > now))
        .order_by(SentOffer.sent_at.desc())
    )
    if offer_type is not None:
        query = query.where(SentOffer.offer_type == offer_type)
    result = await db.execute(query)
    offers = list(result.unique().scalars().all())
    return [
        SentOfferResponse(
            id=o.id,
            offer_type=o.offer_type.value if hasattr(o.offer_type, "value") else str(o.offer_type),
            message_text=o.message_text,
            discount_percent=o.discount_percent,
            product=o.product if o.product_id else None,
            sent_at=o.sent_at,
            expires_at=o.expires_at,
        )
        for o in offers
    ]


@router.get("/staff", response_model=list[UserResponse])
async def list_staff(current_user: CurrentUser, db: DbSession):
    if current_user.role != "owner":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Owners only")
    return await UserService.list_staff(db)


@router.post("/staff", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def create_staff(data: StaffCreate, current_user: CurrentUser, db: DbSession):
    if current_user.role != "owner":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Owners only")
    user = await UserService.create_staff(db, data)
    if user is None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered")
    return user


@router.put("/{user_id}/location", response_model=UserResponse)
async def assign_user_location(
    user_id: uuid.UUID, data: LocationAssign, current_user: CurrentUser, db: DbSession
):
    if current_user.role != "owner":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Owners only")
    user = await UserService.assign_location(db, user_id, data.location_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return user


@router.put("/{user_id}/role", response_model=UserResponse)
async def update_user_role(user_id: uuid.UUID, data: RoleUpdate, current_user: CurrentUser, db: DbSession):
    if current_user.role != "owner":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Owners only")
    if user_id == current_user.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot change your own role")
    user = await UserService.update_role(db, user_id, data.role)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return user
