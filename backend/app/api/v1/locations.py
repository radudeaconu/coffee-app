import uuid

from fastapi import APIRouter, HTTPException, status

from app.api.deps import CurrentUser, DbSession
from app.schemas.location import LocationCreate, LocationResponse, LocationUpdate
from app.services.location_service import LocationService

router = APIRouter()


@router.get("/", response_model=list[LocationResponse])
async def list_locations(db: DbSession):
    return await LocationService.list_locations(db)


@router.get("/{location_id}", response_model=LocationResponse)
async def get_location(location_id: uuid.UUID, db: DbSession):
    location = await LocationService.get_location(db, location_id)
    if not location:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Location not found")
    return location


@router.post("/", response_model=LocationResponse, status_code=status.HTTP_201_CREATED)
async def create_location(data: LocationCreate, current_user: CurrentUser, db: DbSession):
    if current_user.role not in ("staff", "owner"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")
    return await LocationService.create_location(db, data)


@router.put("/{location_id}", response_model=LocationResponse)
async def update_location(
    location_id: uuid.UUID, data: LocationUpdate, current_user: CurrentUser, db: DbSession
):
    if current_user.role not in ("staff", "owner"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")
    location = await LocationService.update_location(db, location_id, data)
    if not location:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Location not found")
    return location
