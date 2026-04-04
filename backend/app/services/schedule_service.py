"""Service for generating and retrieving staff schedules."""

import uuid
from datetime import date, time, datetime, timezone
from collections import defaultdict

from sqlalchemy import select, delete
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.generated_shift import GeneratedShift
from app.models.location import Location
from app.models.staff_availability import StaffAvailability
from app.models.user import User, UserRole


# Map day-range keys in opening_hours to day indices
_DAY_NAMES = {"mon": 0, "tue": 1, "wed": 2, "thu": 3, "fri": 4, "sat": 5, "sun": 6}


def parse_opening_hours(opening_hours: dict | None) -> dict[int, tuple[time, time]]:
    """Expand opening_hours like {"mon-fri": "07:00-21:00"} to {0: (07:00, 21:00), ...}."""
    if not opening_hours:
        return {}

    result: dict[int, tuple[time, time]] = {}
    for key, value in opening_hours.items():
        # Parse time range
        start_str, end_str = value.split("-")
        sh, sm = map(int, start_str.split(":"))
        eh, em = map(int, end_str.split(":"))
        t_start = time(sh, sm)
        t_end = time(eh, em)

        # Parse day range
        parts = key.lower().replace(" ", "").split("-")
        if len(parts) == 2:
            d_start = _DAY_NAMES.get(parts[0])
            d_end = _DAY_NAMES.get(parts[1])
            if d_start is not None and d_end is not None:
                for d in range(d_start, d_end + 1):
                    result[d] = (t_start, t_end)
        elif len(parts) == 1:
            d = _DAY_NAMES.get(parts[0])
            if d is not None:
                result[d] = (t_start, t_end)

    return result


def _generate_time_slots(open_time: time, close_time: time, slot_hours: int = 4) -> list[tuple[time, time]]:
    """Split an opening window into slots of slot_hours length."""
    slots = []
    current_h = open_time.hour
    current_m = open_time.minute
    end_h = close_time.hour
    end_m = close_time.minute

    while current_h < end_h or (current_h == end_h and current_m < end_m):
        next_h = current_h + slot_hours
        next_m = current_m
        if next_h > end_h or (next_h == end_h and next_m > end_m):
            next_h = end_h
            next_m = end_m
        # Skip tiny leftover slots (less than 1 hour)
        if next_h - current_h < 1 and next_m == current_m:
            break
        slots.append((time(current_h, current_m), time(next_h, next_m)))
        current_h = next_h
        current_m = next_m

    return slots


def _staff_available_for_slot(
    avail_map: dict[uuid.UUID, list[tuple[time, time]]],
    slot_start: time,
    slot_end: time,
) -> list[uuid.UUID]:
    """Return user IDs that have availability covering the slot."""
    available = []
    for user_id, windows in avail_map.items():
        for a_start, a_end in windows:
            if a_start <= slot_start and a_end >= slot_end:
                available.append(user_id)
                break
    return available


def generate_deterministic_schedule(
    location_id: uuid.UUID,
    week_start_date: date,
    opening_hours_by_day: dict[int, tuple[time, time]],
    primary_staff: list[User],
    primary_availability: dict[uuid.UUID, dict[int, list[tuple[time, time]]]],
    cross_staff: list[User] | None = None,
    cross_availability: dict[uuid.UUID, dict[int, list[tuple[time, time]]]] | None = None,
) -> list[dict]:
    """Generate shifts using round-robin assignment.

    Returns list of dicts ready to create GeneratedShift objects.
    """
    shifts = []
    # Track hours assigned to each staff for fair distribution
    hours_assigned: dict[uuid.UUID, float] = defaultdict(float)

    for day in range(7):
        if day not in opening_hours_by_day:
            continue

        open_t, close_t = opening_hours_by_day[day]
        slots = _generate_time_slots(open_t, close_t)

        for slot_start, slot_end in slots:
            # Find primary staff available for this slot
            primary_avail = {}
            for user in primary_staff:
                day_avails = primary_availability.get(user.id, {}).get(day, [])
                primary_avail[user.id] = day_avails

            available_primary = _staff_available_for_slot(primary_avail, slot_start, slot_end)

            if available_primary:
                # Sort by hours assigned (least first) for fairness
                available_primary.sort(key=lambda uid: hours_assigned[uid])
                chosen = available_primary[0]
                slot_duration = (slot_end.hour + slot_end.minute / 60) - (slot_start.hour + slot_start.minute / 60)
                hours_assigned[chosen] += slot_duration
                shifts.append({
                    "user_id": chosen,
                    "location_id": location_id,
                    "week_start_date": week_start_date,
                    "day_of_week": day,
                    "start_time": slot_start,
                    "end_time": slot_end,
                    "is_cross_location": False,
                })
            elif cross_staff and cross_availability:
                # Last resort: cross-location staff
                cross_avail = {}
                for user in cross_staff:
                    day_avails = cross_availability.get(user.id, {}).get(day, [])
                    cross_avail[user.id] = day_avails

                available_cross = _staff_available_for_slot(cross_avail, slot_start, slot_end)
                if available_cross:
                    available_cross.sort(key=lambda uid: hours_assigned[uid])
                    chosen = available_cross[0]
                    slot_duration = (slot_end.hour + slot_end.minute / 60) - (slot_start.hour + slot_start.minute / 60)
                    hours_assigned[chosen] += slot_duration
                    shifts.append({
                        "user_id": chosen,
                        "location_id": location_id,
                        "week_start_date": week_start_date,
                        "day_of_week": day,
                        "start_time": slot_start,
                        "end_time": slot_end,
                        "is_cross_location": True,
                    })

    return shifts


class ScheduleService:

    @staticmethod
    async def _get_location(db: AsyncSession, location_id: uuid.UUID) -> Location | None:
        result = await db.execute(select(Location).where(Location.id == location_id))
        return result.scalar_one_or_none()

    @staticmethod
    async def _get_location_staff(db: AsyncSession, location_id: uuid.UUID) -> list[User]:
        result = await db.execute(
            select(User).where(
                User.location_id == location_id,
                User.role == UserRole.STAFF,
                User.is_active == True,
            )
        )
        return list(result.scalars().all())

    @staticmethod
    async def _get_cross_location_staff(db: AsyncSession, location_id: uuid.UUID) -> list[User]:
        """Get staff from other locations (for cross-location fallback)."""
        result = await db.execute(
            select(User).where(
                User.location_id != location_id,
                User.location_id.isnot(None),
                User.role == UserRole.STAFF,
                User.is_active == True,
            )
        )
        return list(result.scalars().all())

    @staticmethod
    async def _get_availability_map(
        db: AsyncSession, user_ids: list[uuid.UUID], week_start_date: date
    ) -> dict[uuid.UUID, dict[int, list[tuple[time, time]]]]:
        """Build {user_id: {day: [(start, end), ...]}} from StaffAvailability."""
        if not user_ids:
            return {}
        result = await db.execute(
            select(StaffAvailability).where(
                StaffAvailability.user_id.in_(user_ids),
                StaffAvailability.week_start_date == week_start_date,
            )
        )
        avails = result.scalars().all()

        avail_map: dict[uuid.UUID, dict[int, list[tuple[time, time]]]] = defaultdict(lambda: defaultdict(list))
        for a in avails:
            avail_map[a.user_id][a.day_of_week].append((a.start_time, a.end_time))
        return avail_map

    @staticmethod
    async def _get_existing_shifts_map(
        db: AsyncSession, user_ids: list[uuid.UUID], week_start_date: date
    ) -> dict[uuid.UUID, dict[int, list[tuple[time, time]]]]:
        """Build map of already-generated shifts for these users this week."""
        if not user_ids:
            return {}
        result = await db.execute(
            select(GeneratedShift).where(
                GeneratedShift.user_id.in_(user_ids),
                GeneratedShift.week_start_date == week_start_date,
            )
        )
        shifts = result.scalars().all()

        shift_map: dict[uuid.UUID, dict[int, list[tuple[time, time]]]] = defaultdict(lambda: defaultdict(list))
        for s in shifts:
            shift_map[s.user_id][s.day_of_week].append((s.start_time, s.end_time))
        return shift_map

    @staticmethod
    async def delete_schedule(db: AsyncSession, location_id: uuid.UUID, week_start_date: date) -> int:
        result = await db.execute(
            delete(GeneratedShift).where(
                GeneratedShift.location_id == location_id,
                GeneratedShift.week_start_date == week_start_date,
            )
        )
        return result.rowcount

    @staticmethod
    async def generate_schedule(
        db: AsyncSession,
        location_id: uuid.UUID,
        week_start_date: date,
        use_ai: bool = True,
    ) -> list[GeneratedShift]:
        """Generate a weekly schedule for a location. Deletes existing schedule first."""
        location = await ScheduleService._get_location(db, location_id)
        if not location:
            raise ValueError("Location not found")

        # Delete old schedule for this location+week
        await ScheduleService.delete_schedule(db, location_id, week_start_date)

        opening_hours = parse_opening_hours(location.opening_hours)
        primary_staff = await ScheduleService._get_location_staff(db, location_id)
        primary_ids = [u.id for u in primary_staff]
        primary_avail = await ScheduleService._get_availability_map(db, primary_ids, week_start_date)

        # Cross-location staff for fallback — exclude times they're already scheduled
        cross_staff = await ScheduleService._get_cross_location_staff(db, location_id)
        cross_ids = [u.id for u in cross_staff]
        cross_avail = await ScheduleService._get_availability_map(db, cross_ids, week_start_date)
        existing_shifts = await ScheduleService._get_existing_shifts_map(db, cross_ids, week_start_date)

        # Remove availability windows that overlap with existing shifts
        for uid in list(cross_avail.keys()):
            if uid not in existing_shifts:
                continue
            for day in list(cross_avail[uid].keys()):
                if day not in existing_shifts[uid]:
                    continue
                busy_slots = existing_shifts[uid][day]
                free_windows = cross_avail[uid][day]
                filtered = []
                for w_start, w_end in free_windows:
                    # Check if any busy slot overlaps this window
                    conflict = any(
                        b_start < w_end and b_end > w_start
                        for b_start, b_end in busy_slots
                    )
                    if not conflict:
                        filtered.append((w_start, w_end))
                cross_avail[uid][day] = filtered

        shift_dicts = []

        if use_ai:
            try:
                from app.agents.schedule_agent import ScheduleAgent
                agent = ScheduleAgent()
                shift_dicts = await agent.generate(
                    location=location,
                    opening_hours_by_day=opening_hours,
                    primary_staff=primary_staff,
                    primary_availability=primary_avail,
                    cross_staff=cross_staff,
                    cross_availability=cross_avail,
                    week_start_date=week_start_date,
                )
            except Exception:
                shift_dicts = []

        if not shift_dicts:
            shift_dicts = generate_deterministic_schedule(
                location_id=location_id,
                week_start_date=week_start_date,
                opening_hours_by_day=opening_hours,
                primary_staff=primary_staff,
                primary_availability=primary_avail,
                cross_staff=cross_staff,
                cross_availability=cross_avail,
            )

        # Persist shifts — if AI-generated data fails, fall back to deterministic
        try:
            created_shifts = await ScheduleService._persist_shifts(db, shift_dicts)
        except Exception:
            await db.rollback()
            # Delete any partial data and retry with deterministic
            await ScheduleService.delete_schedule(db, location_id, week_start_date)
            shift_dicts = generate_deterministic_schedule(
                location_id=location_id,
                week_start_date=week_start_date,
                opening_hours_by_day=opening_hours,
                primary_staff=primary_staff,
                primary_availability=primary_avail,
                cross_staff=cross_staff,
                cross_availability=cross_avail,
            )
            created_shifts = await ScheduleService._persist_shifts(db, shift_dicts)

        return created_shifts

    @staticmethod
    async def _persist_shifts(db: AsyncSession, shift_dicts: list[dict]) -> list[GeneratedShift]:
        created = []
        for sd in shift_dicts:
            shift = GeneratedShift(**sd)
            db.add(shift)
            created.append(shift)
        await db.commit()
        for s in created:
            await db.refresh(s)
        return created

    @staticmethod
    async def get_schedule_by_location(
        db: AsyncSession, location_id: uuid.UUID, week_start_date: date
    ) -> list[dict]:
        """Get schedule with staff names for a location+week."""
        result = await db.execute(
            select(GeneratedShift)
            .where(
                GeneratedShift.location_id == location_id,
                GeneratedShift.week_start_date == week_start_date,
            )
            .order_by(GeneratedShift.day_of_week, GeneratedShift.start_time)
        )
        shifts = result.scalars().all()

        return [
            {
                "id": s.id,
                "user_id": s.user_id,
                "location_id": s.location_id,
                "week_start_date": s.week_start_date,
                "day_of_week": s.day_of_week,
                "start_time": s.start_time.strftime("%H:%M"),
                "end_time": s.end_time.strftime("%H:%M"),
                "is_cross_location": s.is_cross_location,
                "staff_name": s.user.full_name if s.user else "Unknown",
                "created_at": s.created_at,
            }
            for s in shifts
        ]

    @staticmethod
    async def get_my_shifts(
        db: AsyncSession, user_id: uuid.UUID, week_start_date: date
    ) -> list[dict]:
        """Get shifts for a single staff member."""
        result = await db.execute(
            select(GeneratedShift)
            .where(
                GeneratedShift.user_id == user_id,
                GeneratedShift.week_start_date == week_start_date,
            )
            .order_by(GeneratedShift.day_of_week, GeneratedShift.start_time)
        )
        shifts = result.scalars().all()

        return [
            {
                "id": s.id,
                "user_id": s.user_id,
                "location_id": s.location_id,
                "week_start_date": s.week_start_date,
                "day_of_week": s.day_of_week,
                "start_time": s.start_time.strftime("%H:%M"),
                "end_time": s.end_time.strftime("%H:%M"),
                "is_cross_location": s.is_cross_location,
                "staff_name": s.user.full_name if s.user else "Unknown",
                "location_name": s.location.name if s.location else "Unknown",
                "created_at": s.created_at,
            }
            for s in shifts
        ]
