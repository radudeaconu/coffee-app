import uuid
from datetime import date

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import select

from app.api.deps import CurrentUser, DbSession
from app.models.location import Location
from app.schemas.schedule import GenerateScheduleRequest, ShiftResponse, WeekScheduleResponse
from app.services.schedule_service import ScheduleService

router = APIRouter()


async def _get_location_name(db: DbSession, location_id: uuid.UUID) -> str:
    result = await db.execute(select(Location).where(Location.id == location_id))
    location = result.scalar_one_or_none()
    return location.name if location else "Unknown"


@router.post("/generate", response_model=WeekScheduleResponse)
async def generate_schedule(
    data: GenerateScheduleRequest, current_user: CurrentUser, db: DbSession
):
    if current_user.role != "owner":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Owners only")

    try:
        shifts = await ScheduleService.generate_schedule(
            db, data.location_id, data.week_start_date, use_ai=data.use_ai
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    if not shifts:
        diagnosis = await ScheduleService.diagnose_empty_schedule(
            db, data.location_id, data.week_start_date
        )
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=diagnosis,
        )

    schedule = await ScheduleService.get_schedule_by_location(
        db, data.location_id, data.week_start_date
    )
    location_name = await _get_location_name(db, data.location_id)

    return WeekScheduleResponse(
        location_id=data.location_id,
        location_name=location_name,
        week_start_date=data.week_start_date,
        shifts=[ShiftResponse(**s) for s in schedule],
        generated_at=shifts[0].created_at if shifts else None,
    )


@router.get("/", response_model=WeekScheduleResponse)
async def get_schedule(
    location_id: uuid.UUID = Query(...),
    week_start_date: date = Query(...),
    current_user: CurrentUser = None,
    db: DbSession = None,
):
    if current_user.role not in ("owner", "staff"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Staff or owners only")

    schedule = await ScheduleService.get_schedule_by_location(db, location_id, week_start_date)
    location_name = await _get_location_name(db, location_id)

    return WeekScheduleResponse(
        location_id=location_id,
        location_name=location_name,
        week_start_date=week_start_date,
        shifts=[ShiftResponse(**s) for s in schedule],
    )


@router.get("/my-shifts", response_model=list[ShiftResponse])
async def get_my_shifts(
    week_start_date: date = Query(...),
    current_user: CurrentUser = None,
    db: DbSession = None,
):
    if current_user.role not in ("owner", "staff"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Staff or owners only")

    shifts = await ScheduleService.get_my_shifts(db, current_user.id, week_start_date)
    return [ShiftResponse(**s) for s in shifts]
