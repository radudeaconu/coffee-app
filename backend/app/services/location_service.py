import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.location import Location
from app.schemas.location import LocationCreate, LocationUpdate


class LocationService:
    @staticmethod
    async def list_locations(db: AsyncSession) -> list[Location]:
        result = await db.execute(
            select(Location).where(Location.is_active == True).order_by(Location.name)
        )
        return list(result.scalars().all())

    @staticmethod
    async def get_location(db: AsyncSession, location_id: uuid.UUID) -> Location | None:
        result = await db.execute(select(Location).where(Location.id == location_id))
        return result.scalar_one_or_none()

    @staticmethod
    async def create_location(db: AsyncSession, data: LocationCreate) -> Location:
        location = Location(**data.model_dump())
        db.add(location)
        await db.commit()
        await db.refresh(location)
        return location

    @staticmethod
    async def update_location(
        db: AsyncSession, location_id: uuid.UUID, data: LocationUpdate
    ) -> Location | None:
        location = await LocationService.get_location(db, location_id)
        if not location:
            return None
        for field, value in data.model_dump(exclude_unset=True).items():
            setattr(location, field, value)
        await db.commit()
        await db.refresh(location)
        return location
