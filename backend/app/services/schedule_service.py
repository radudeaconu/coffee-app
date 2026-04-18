"""Service for generating and retrieving staff schedules."""

import logging
import uuid
from collections import defaultdict
from datetime import date, time

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.generated_shift import GeneratedShift
from app.models.location import Location
from app.models.staff_availability import StaffAvailability
from app.models.user import User, UserRole


class ScheduleConflictError(Exception):
    """Raised when schedule generation conflicts with existing shifts at other locations."""

logger = logging.getLogger(__name__)

# Map day-range keys in opening_hours to day indices
_DAY_NAMES = {"mon": 0, "tue": 1, "wed": 2, "thu": 3, "fri": 4, "sat": 5, "sun": 6}

MAX_WEEKLY_HOURS = 40.0
MAX_DAILY_SHIFT_HOURS = 8   # Cap a single shift at 8h even if availability spans longer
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


def _clip_to_opening(
    avail_start: time, avail_end: time, open_t: time, close_t: time
) -> tuple[time, time] | None:
    """Intersect an availability window with opening hours, capped at MAX_DAILY_SHIFT_HOURS.

    Returns None if there is no overlap.
    """
    start_min = max(avail_start.hour * 60 + avail_start.minute, open_t.hour * 60 + open_t.minute)
    end_min = min(avail_end.hour * 60 + avail_end.minute, close_t.hour * 60 + close_t.minute)
    if start_min >= end_min:
        return None
    # Cap individual shift at MAX_DAILY_SHIFT_HOURS to avoid burning weekly budget on one day
    end_min = min(end_min, start_min + MAX_DAILY_SHIFT_HOURS * 60)
    return time(start_min // 60, start_min % 60), time(end_min // 60, end_min % 60)


def generate_deterministic_schedule(
    location_id: uuid.UUID,
    week_start_date: date,
    opening_hours_by_day: dict[int, tuple[time, time]],
    primary_staff: list[User],
    primary_availability: dict[uuid.UUID, dict[int, list[tuple[time, time]]]],
    cross_staff: list[User] | None = None,
    cross_availability: dict[uuid.UUID, dict[int, list[tuple[time, time]]]] | None = None,
) -> list[dict]:
    """Generate shifts based on staff availability windows clipped to opening hours.

    Each staff member's availability window is intersected with the location's opening
    hours to produce a shift. This avoids the fixed-slot alignment problem where a staff
    member available 09:00-20:00 would fail to cover a fixed 08:00-12:00 slot.

    Constraints enforced:
    - Max MAX_WEEKLY_HOURS per staff member per week.
    - Min MIN_REST_MINUTES rest between shifts on different days.
    - No overlapping shifts on the same day.
    - Cross-location staff used only when primary staff have zero coverage on a day.
    """
    shifts: list[dict] = []
    hours_assigned: dict[uuid.UUID, float] = defaultdict(float)
    assigned_slots: dict[uuid.UUID, dict[int, list[tuple[time, time]]]] = defaultdict(lambda: defaultdict(list))

    def _try_assign(users: list[User], avail_map: dict[uuid.UUID, dict[int, list[tuple[time, time]]]], is_cross: bool) -> int:
        """Assign shifts for all eligible users on this day. Returns count of shifts assigned."""
        count = 0
        # Collect (uid, shift_start, shift_end) for all valid windows
        candidates: list[tuple[float, uuid.UUID, time, time]] = []
        for user in users:
            for a_start, a_end in avail_map.get(user.id, {}).get(day, []):
                clipped = _clip_to_opening(a_start, a_end, open_t, close_t)
                if clipped is None:
                    continue
                s, e = clipped
                duration = (e.hour * 60 + e.minute - s.hour * 60 - s.minute) / 60
                if hours_assigned[user.id] + duration > MAX_WEEKLY_HOURS:
                    continue
                if _has_overlap(assigned_slots[user.id][day], s, e):
                    continue
                if not _has_sufficient_rest(assigned_slots[user.id], day, s):
                    continue
                candidates.append((hours_assigned[user.id], user.id, s, e))
        # Sort by least hours assigned for fair distribution
        candidates.sort(key=lambda c: c[0])
        for _, uid, s, e in candidates:
            # Re-check overlap after earlier assignments in same batch
            if _has_overlap(assigned_slots[uid][day], s, e):
                continue
            _record_shift(shifts, hours_assigned, assigned_slots, uid, location_id,
                          week_start_date, day, s, e, is_cross=is_cross)
            count += 1
        return count

    for day in range(7):
        if day not in opening_hours_by_day:
            continue

        open_t, close_t = opening_hours_by_day[day]

        primary_count = _try_assign(primary_staff, primary_availability, is_cross=False)

        # Use cross-location staff only if no primary staff were scheduled today
        if primary_count == 0 and cross_staff and cross_availability:
            cross_count = _try_assign(cross_staff, cross_availability, is_cross=True)
            if cross_count == 0:
                logger.warning(
                    "ScheduleService[deterministic]: no staff available for location=%s day=%d",
                    location_id, day,
                )

    return shifts


def _has_overlap(existing: list[tuple[time, time]], start: time, end: time) -> bool:
    return any(e_start < end and e_end > start for e_start, e_end in existing)


def _subtract_busy_slots(
    avail: dict[uuid.UUID, dict[int, list[tuple[time, time]]]],
    busy: dict[uuid.UUID, dict[int, list[tuple[time, time]]]],
) -> None:
    """Remove availability windows that overlap any busy (already-scheduled) slot, in place."""
    for uid in list(avail.keys()):
        if uid not in busy:
            continue
        for day in list(avail[uid].keys()):
            busy_slots = busy[uid].get(day)
            if not busy_slots:
                continue
            avail[uid][day] = [
                (w_start, w_end)
                for w_start, w_end in avail[uid][day]
                if not any(b_start < w_end and b_end > w_start for b_start, b_end in busy_slots)
            ]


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
            cross_staff = await ScheduleService._get_cross_location_staff(db, location_id)
            if not cross_staff:
                return (
                    f"Locația '{location.name}' nu are angajați asignați și nu există personal "
                    "la alte locații care ar putea fi împrumutat. Asignează angajați din Setări."
                )
            return (
                f"Locația '{location.name}' nu are angajați asignați. Asignează angajați la această "
                "locație din pagina Setări (poți folosi și personal de la alte locații prin fallback)."
            )

        primary_ids = [u.id for u in primary_staff]
        avail = await ScheduleService._get_availability_map(db, primary_ids, week_start_date)
        staff_with_avail = [uid for uid in primary_ids if avail.get(uid)]
        if not staff_with_avail:
            names = ", ".join(u.full_name for u in primary_staff)
            return (
                f"Niciun angajat din '{location.name}' nu are disponibilitate setată pentru săptămâna "
                f"{week_start_date.isoformat()}. Angajați: {names}. "
                "Setează disponibilitatea din pagina 'Disponibilitate Staff' sau 'Turele Mele'."
            )

        # Check whether all the available staff are already fully booked elsewhere this week.
        existing = await ScheduleService._get_existing_shifts_map(db, primary_ids, week_start_date)
        blocked_by_other_locations = all(
            existing.get(uid) for uid in staff_with_avail
        )
        if blocked_by_other_locations:
            booked_names = ", ".join(
                u.full_name for u in primary_staff if existing.get(u.id)
            )
            return (
                f"Toți angajații cu disponibilitate la '{location.name}' sunt deja programați la alte "
                f"locații pentru săptămâna {week_start_date.isoformat()} (prin fallback cross-location). "
                f"Angajați afectați: {booked_names}. Șterge programele altor locații pentru această "
                "săptămână și regenerează-le după ce generezi '{location.name}'."
            )

        return (
            f"Nu s-au putut genera ture pentru '{location.name}' în săptămâna {week_start_date.isoformat()}: "
            "disponibilitatea angajaților nu acoperă niciun slot din programul locației. "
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

        cross_staff = await ScheduleService._get_cross_location_staff(db, location_id)
        cross_ids = [u.id for u in cross_staff]
        cross_avail = await ScheduleService._get_availability_map(db, cross_ids, week_start_date)

        # Strip out availability windows that overlap with existing shifts in the same week.
        # This applies to BOTH primary and cross-location staff: a staff member already
        # scheduled elsewhere this week (e.g. pulled in as cross-location at another café
        # during a prior generation) cannot be double-booked here without violating the
        # uq_generated_shift_slot constraint.
        primary_existing = await ScheduleService._get_existing_shifts_map(db, primary_ids, week_start_date)
        cross_existing = await ScheduleService._get_existing_shifts_map(db, cross_ids, week_start_date)
        _subtract_busy_slots(primary_avail, primary_existing)
        _subtract_busy_slots(cross_avail, cross_existing)

        # Load demand heatmap for data-driven peak hour awareness (Faza 2 integration).
        # Wrap in a SAVEPOINT so a failed heatmap query (e.g. missing table) does not
        # poison the outer transaction and abort subsequent writes.
        demand_peak_hours: list[tuple[int, int]] = _PEAK_HOURS
        try:
            from app.agents.demand_forecast_agent import DemandForecastAgent
            forecast_agent = DemandForecastAgent()
            async with db.begin_nested():
                heatmap = await forecast_agent.get_demand_heatmap(db, location_id, week_start_date)
            if heatmap:
                demand_peak_hours = forecast_agent.compute_peak_hours(heatmap)
                logger.info(
                    "ScheduleService: using data-driven peak hours for location %s: %s",
                    location_id, demand_peak_hours,
                )
        except Exception:
            logger.debug("ScheduleService: could not load demand heatmap, using default peak hours")

        shift_dicts: list[dict] = []

        # Deterministic-first: always run deterministic, use LLM only to enhance if requested
        shift_dicts = generate_deterministic_schedule(
            location_id=location_id,
            week_start_date=week_start_date,
            opening_hours_by_day=opening_hours,
            primary_staff=primary_staff,
            primary_availability=primary_avail,
            cross_staff=cross_staff,
            cross_availability=cross_avail,
        )

        if use_ai and not shift_dicts:
            # Only call LLM when deterministic found nothing (e.g. complex constraints)
            try:
                from app.agents.schedule_agent import ScheduleAgent
                agent = ScheduleAgent()
                ai_shifts = await agent.generate(
                    location=location,
                    opening_hours_by_day=opening_hours,
                    primary_staff=primary_staff,
                    primary_availability=primary_avail,
                    cross_staff=cross_staff,
                    cross_availability=cross_avail,
                    week_start_date=week_start_date,
                )
                if ai_shifts:
                    shift_dicts = ai_shifts
                    logger.info(
                        "ScheduleService: LLM provided %d shifts for location %s week %s",
                        len(ai_shifts), location_id, week_start_date,
                    )
            except Exception:
                logger.exception(
                    "ScheduleService: AI generation failed for location %s week %s",
                    location_id,
                    week_start_date,
                )

        # Persist shifts. A unique-constraint violation here means the scheduler produced
        # a slot that conflicts with an existing shift at another location — surface it
        # as a typed error so the API layer can return a user-friendly 409 with guidance.
        # Note: we intentionally do NOT auto-retry with expired ORM objects post-rollback;
        # the old retry path hit MissingGreenlet on lazy user.id access.
        try:
            created_shifts = await ScheduleService._persist_shifts(db, shift_dicts)
        except IntegrityError as exc:
            await db.rollback()
            logger.warning(
                "ScheduleService: unique-constraint violation persisting shifts for location %s week %s: %s",
                location_id, week_start_date, exc,
            )
            raise ScheduleConflictError(
                "Generarea programului a creat un conflict cu ture existente la alte locații. "
                "Șterge programele existente pentru această săptămână și regenerează toate locațiile "
                "în ordine, sau asignează explicit acest personal la locația curentă."
            ) from exc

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
