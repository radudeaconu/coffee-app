import uuid
from datetime import date, time

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.staff_availability import StaffAvailability
from app.schemas.availability import AvailabilityCreate


class AvailabilityService:
    @staticmethod
    async def set_availability(
        db: AsyncSession, user_id: uuid.UUID, data: AvailabilityCreate
    ) -> list[StaffAvailability]:
        # Delete existing for this user + week
        await db.execute(
            delete(StaffAvailability).where(
                StaffAvailability.user_id == user_id,
                StaffAvailability.week_start_date == data.week_start_date,
            )
        )

        records = []
        for slot in data.slots:
            h_start, m_start = map(int, slot.start_time.split(":"))
            h_end, m_end = map(int, slot.end_time.split(":"))
            record = StaffAvailability(
                user_id=user_id,
                day_of_week=slot.day_of_week,
                start_time=time(h_start, m_start),
                end_time=time(h_end, m_end),
                week_start_date=data.week_start_date,
            )
            db.add(record)
            records.append(record)

        await db.commit()
        for r in records:
            await db.refresh(r)
        return records

    @staticmethod
    async def get_availability(
        db: AsyncSession, user_id: uuid.UUID, week_start_date: date
    ) -> list[StaffAvailability]:
        result = await db.execute(
            select(StaffAvailability).where(
                StaffAvailability.user_id == user_id,
                StaffAvailability.week_start_date == week_start_date,
            )
        )
        return list(result.scalars().all())

    @staticmethod
    async def get_all_availability(
        db: AsyncSession, week_start_date: date
    ) -> list[StaffAvailability]:
        result = await db.execute(
            select(StaffAvailability).where(
                StaffAvailability.week_start_date == week_start_date,
            )
        )
        return list(result.scalars().all())
