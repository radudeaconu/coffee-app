import uuid
from datetime import date

from fastapi import APIRouter, HTTPException, Query, status

from app.api.deps import CurrentUser, DbSession
from app.schemas.availability import AvailabilityCreate, AvailabilityResponse
from app.services.availability_service import AvailabilityService

router = APIRouter()


@router.post("/", response_model=list[AvailabilityResponse])
async def set_availability(
    data: AvailabilityCreate,
    db: DbSession,
    current_user: CurrentUser,
):
    if current_user.role not in ("staff", "owner"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only staff and owners can set availability",
        )
    records = await AvailabilityService.set_availability(db, current_user.id, data)
    return [AvailabilityResponse.from_orm_instance(r) for r in records]


@router.get("/", response_model=list[AvailabilityResponse])
async def get_my_availability(
    db: DbSession,
    current_user: CurrentUser,
    week_start_date: date = Query(...),
):
    records = await AvailabilityService.get_availability(
        db, current_user.id, week_start_date
    )
    return [AvailabilityResponse.from_orm_instance(r) for r in records]


@router.get("/all", response_model=list[AvailabilityResponse])
async def get_all_availability(
    db: DbSession,
    current_user: CurrentUser,
    week_start_date: date = Query(...),
):
    if current_user.role != "owner":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only owners can view all availability",
        )
    records = await AvailabilityService.get_all_availability(db, week_start_date)
    return [AvailabilityResponse.from_orm_instance(r) for r in records]


@router.post("/staff/{user_id}", response_model=list[AvailabilityResponse])
async def set_staff_availability(
    user_id: uuid.UUID,
    data: AvailabilityCreate,
    db: DbSession,
    current_user: CurrentUser,
):
    if current_user.role != "owner":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only owners can edit staff availability",
        )
    records = await AvailabilityService.set_availability(db, user_id, data)
    return [AvailabilityResponse.from_orm_instance(r) for r in records]
