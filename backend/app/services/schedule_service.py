"""Service for generating and retrieving staff schedules."""

import logging
import uuid
from collections import defaultdict
from datetime import date, time

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.generated_shift import GeneratedShift
from app.models.location import Location
from app.models.staff_availability import StaffAvailability
from app.models.user import User, UserRole

logger = logging.getLogger(__name__)

# Map day-range keys in opening_hours to day indices
_DAY_NAMES = {"mon": 0, "tue": 1, "wed": 2, "thu": 3, "fri": 4, "sat": 5, "sun": 6}

MAX_WEEKLY_HOURS = 40.0
MIN_REST_MINUTES = 480  # 8 hours
# Peak coverage windows: try to assign 2 staff per slot during these hour ranges
_PEAK_HOURS: list[tuple[int, int]] = [(7, 12), (16, 20)]


def _is_peak_slot(slot_start: time, slot_end: time) -> bool:
    """Return True if the slot overlaps with any peak hour window."""
    start_h = slot_start.hour
    end_h = slot_end.hour + (1 if slot_end.minute else 0)
    for peak_s, peak_e in _PEAK_HOURS:
        if start_h < peak_e and end_h > peak_s:
            return True
    return False


def _has_sufficient_rest(
    assigned_slots: dict[int, list[tuple[time, time]]],
    day: int,
    slot_start: time,
) -> bool:
    """Return True if the candidate has >= MIN_REST_MINUTES gap before this shift."""
    slot_start_minutes = slot_start.hour * 60 + slot_start.minute
    for prev_day, windows in assigned_slots.items():
        day_diff = day - prev_day
        if day_diff <= 0:
            continue
        for _, prev_end in windows:
            prev_end_minutes = prev_end.hour * 60 + prev_end.minute
            gap = day_diff * 24 * 60 - prev_end_minutes + slot_start_minutes
            if gap < MIN_REST_MINUTES:
                return False
    return True


def parse_opening_hours(opening_hours: dict | None) -> dict[int, tuple[time, time]]:
    """Expand opening_hours like {"mon-fri": "07:00-21:00"} to {0: (07:00, 21:00), ...}."""
    if not opening_hours:
        return {}

    result: dict[int, tuple[time, time]] = {}
    for key, value in opening_hours.items():
        # Parse time range — value is "HH:MM-HH:MM"
        colon_pos = value.index(":")
        dash_pos = value.index("-", colon_pos)
        start_str = value[:dash_pos]
        end_str = value[dash_pos + 1:]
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
    current_minutes = open_time.hour * 60 + open_time.minute
    end_minutes = close_time.hour * 60 + close_time.minute

    while current_minutes < end_minutes:
        next_minutes = min(current_minutes + slot_hours * 60, end_minutes)
        # Skip tiny leftover slots (less than 1 hour)
        if next_minutes - current_minutes < 60:
            break
        slots.append((
            time(current_minutes // 60, current_minutes % 60),
            time(next_minutes // 60, next_minutes % 60),
        ))
        current_minutes = next_minutes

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
    """Generate shifts using coverage-based assignment with fair hour distribution.

    - Assigns 2 staff per slot during peak hours (07-12, 16-20) when available.
    - Enforces max MAX_WEEKLY_HOURS per staff member.
    - Enforces min MIN_REST_MINUTES rest between shifts on different days.
    - Falls back to cross-location staff only when no primary staff can cover a slot.

    Returns list of dicts ready to create GeneratedShift objects.
    """
    shifts: list[dict] = []
    hours_assigned: dict[uuid.UUID, float] = defaultdict(float)
    assigned_slots: dict[uuid.UUID, dict[int, list[tuple[time, time]]]] = defaultdict(lambda: defaultdict(list))

    def _eligible(uid: uuid.UUID, avail_map: dict[uuid.UUID, list[tuple[time, time]]], s: time, e: time) -> bool:
        slot_duration = (e.hour * 60 + e.minute - s.hour * 60 - s.minute) / 60
        return (
            uid in avail_map
            and not _has_overlap(assigned_slots[uid][day], s, e)
            and hours_assigned[uid] + slot_duration <= MAX_WEEKLY_HOURS
            and _has_sufficient_rest(assigned_slots[uid], day, s)
        )

    for day in range(7):
        if day not in opening_hours_by_day:
            continue

        open_t, close_t = opening_hours_by_day[day]
        slots = _generate_time_slots(open_t, close_t)
        is_peak = {(s, e): _is_peak_slot(s, e) for s, e in slots}

        for slot_start, slot_end in slots:
            # Build availability maps for this day/slot
            primary_avail: dict[uuid.UUID, list[tuple[time, time]]] = {
                user.id: primary_availability.get(user.id, {}).get(day, [])
                for user in primary_staff
            }
            available_primary = [
                uid for uid in _staff_available_for_slot(primary_avail, slot_start, slot_end)
                if _eligible(uid, primary_avail, slot_start, slot_end)
            ]
            available_primary.sort(key=lambda uid: hours_assigned[uid])

            # Target coverage: 2 during peak, 1 otherwise
            target_coverage = 2 if is_peak[(slot_start, slot_end)] else 1
            assigned_count = 0

            for uid in available_primary[:target_coverage]:
                _record_shift(shifts, hours_assigned, assigned_slots, uid, location_id,
                              week_start_date, day, slot_start, slot_end, is_cross=False)
                assigned_count += 1

            # If slot has zero coverage, try cross-location staff
            if assigned_count == 0 and cross_staff and cross_availability:
                cross_avail: dict[uuid.UUID, list[tuple[time, time]]] = {
                    user.id: cross_availability.get(user.id, {}).get(day, [])
                    for user in cross_staff
                }
                available_cross = [
                    uid for uid in _staff_available_for_slot(cross_avail, slot_start, slot_end)
                    if _eligible(uid, cross_avail, slot_start, slot_end)
                ]
                if available_cross:
                    available_cross.sort(key=lambda uid: hours_assigned[uid])
                    _record_shift(shifts, hours_assigned, assigned_slots, available_cross[0], location_id,
                                  week_start_date, day, slot_start, slot_end, is_cross=True)
                else:
                    logger.warning(
                        "ScheduleService[deterministic]: no staff available for location=%s day=%d slot=%s-%s",
                        location_id, day, slot_start, slot_end,
                    )

    return shifts


def _has_overlap(existing: list[tuple[time, time]], start: time, end: time) -> bool:
    return any(e_start < end and e_end > start for e_start, e_end in existing)


def _record_shift(
    shifts: list[dict],
    hours_assigned: dict[uuid.UUID, float],
    assigned_slots: dict[uuid.UUID, dict[int, list[tuple[time, time]]]],
    user_id: uuid.UUID,
    location_id: uuid.UUID,
    week_start_date: date,
    day: int,
    start: time,
    end: time,
    is_cross: bool,
) -> None:
    duration = (end.hour * 60 + end.minute - start.hour * 60 - start.minute) / 60
    hours_assigned[user_id] += duration
    assigned_slots[user_id][day].append((start, end))
    shifts.append({
        "user_id": user_id,
        "location_id": location_id,
        "week_start_date": week_start_date,
        "day_of_week": day,
        "start_time": start,
        "end_time": end,
        "is_cross_location": is_cross,
    })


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
    async def diagnose_empty_schedule(
        db: AsyncSession, location_id: uuid.UUID, week_start_date: date
    ) -> str:
        """Return a human-readable explanation for why schedule generation produced no shifts."""
        location = await ScheduleService._get_location(db, location_id)
        if not location:
            return "Locația nu a fost găsită."

        opening_hours = parse_opening_hours(location.opening_hours)
        if not opening_hours:
            return (
                f"Locația '{location.name}' nu are program de funcționare (opening_hours) configurat. "
                "Adaugă un program în Setări (ex: {\"mon-fri\": \"08:00-20:00\"})."
            )

        primary_staff = await ScheduleService._get_location_staff(db, location_id)
        if not primary_staff:
            return (
                f"Locația '{location.name}' nu are angajați asignați. "
                "Asignează angajați la această locație din pagina Setări."
            )

        primary_ids = [u.id for u in primary_staff]
        avail = await ScheduleService._get_availability_map(db, primary_ids, week_start_date)
        staff_with_avail = [uid for uid in primary_ids if avail.get(uid)]
        if not staff_with_avail:
            names = ", ".join(u.full_name for u in primary_staff)
            return (
                f"Niciun angajat din '{location.name}' nu are disponibilitate setată pentru săptămâna {week_start_date}. "
                f"Angajați: {names}. Setează disponibilitatea din pagina 'Disponibilitate Staff' sau 'Turele Mele'."
            )

        return (
            "Nu s-au putut genera ture: disponibilitatea angajaților nu acoperă niciun slot din programul locației. "
            "Verifică că orele de disponibilitate se suprapun cu programul de funcționare."
        )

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
                cross_avail[uid][day] = [
                    (w_start, w_end)
                    for w_start, w_end in cross_avail[uid][day]
                    if not any(b_start < w_end and b_end > w_start for b_start, b_end in busy_slots)
                ]

        shift_dicts: list[dict] = []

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
                logger.exception(
                    "ScheduleService: AI generation failed for location %s week %s, falling back to deterministic",
                    location_id,
                    week_start_date,
                )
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

        # Persist shifts — if data fails integrity check, fall back to deterministic
        try:
            created_shifts = await ScheduleService._persist_shifts(db, shift_dicts)
        except Exception:
            logger.exception(
                "ScheduleService: failed to persist AI shifts for location %s week %s, retrying with deterministic",
                location_id,
                week_start_date,
            )
            await db.rollback()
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
