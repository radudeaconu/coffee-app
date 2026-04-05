"""AI-powered schedule generation using LangChain + OpenAI."""

import json
import logging
import uuid
from datetime import date, time

from app.core.config import settings
from app.models.location import Location
from app.models.user import User

logger = logging.getLogger(__name__)

DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

MAX_WEEKLY_HOURS = 40
MIN_REST_HOURS = 8

SYSTEM_PROMPT = f"""You are a shift scheduling assistant for a coffee shop chain.
Generate an optimal weekly staff schedule given the constraints below.

HARD RULES (must never be violated):
1. Every hour during opening hours MUST have at least one staff member on shift.
2. Only assign a staff member if their availability fully covers the shift (start-to-end).
3. No staff member may work more than {MAX_WEEKLY_HOURS} hours in a week.
4. No staff member may have less than {MIN_REST_HOURS} hours of rest between the end of one shift and the start of the next (across any days).
5. A staff member must NOT have overlapping shifts on the same day.
6. day_of_week is an integer 0–6 (0=Monday, 6=Sunday).
7. start_time and end_time must be in "HH:MM" 24-hour format.

SOFT RULES (optimize for these):
8. Aim for 2 staff members during peak hours (07:00–12:00 and 16:00–20:00) when staff are available.
9. Prefer fewer, longer shifts (e.g. one 8-hour shift) over many short ones.
10. Distribute total weekly hours fairly across all staff.
11. Cross-location staff (marked as such) MUST only be used as a last resort when NO primary staff member can cover a slot.

OUTPUT FORMAT:
Respond with ONLY a valid JSON array, no markdown, no explanation. Each element:
{{
  "user_id": "<uuid>",
  "day_of_week": <0-6>,
  "start_time": "HH:MM",
  "end_time": "HH:MM",
  "is_cross_location": <true|false>
}}

Example:
[
  {{"user_id": "abc-123", "day_of_week": 0, "start_time": "08:00", "end_time": "16:00", "is_cross_location": false}},
  {{"user_id": "def-456", "day_of_week": 0, "start_time": "12:00", "end_time": "20:00", "is_cross_location": false}}
]
"""


def _format_availability(
    staff: list[User],
    availability: dict[uuid.UUID, dict[int, list[tuple[time, time]]]],
    label: str,
) -> str:
    lines = [f"\n{label}:"]
    for user in staff:
        avails = availability.get(user.id, {})
        if not avails:
            lines.append(f"  - {user.full_name} (id={user.id}): No availability this week — DO NOT schedule")
            continue
        parts = []
        for day in sorted(avails.keys()):
            windows = avails[day]
            for s, e in windows:
                parts.append(f"{DAY_NAMES[day]} {s.strftime('%H:%M')}-{e.strftime('%H:%M')}")
        lines.append(f"  - {user.full_name} (id={user.id}): {', '.join(parts)}")
    return "\n".join(lines)


def _format_opening_hours(opening_hours_by_day: dict[int, tuple[time, time]]) -> str:
    lines = ["Opening hours (coverage required for every hour in these windows):"]
    for day in sorted(opening_hours_by_day.keys()):
        s, e = opening_hours_by_day[day]
        lines.append(f"  {DAY_NAMES[day]}: {s.strftime('%H:%M')} - {e.strftime('%H:%M')}")
    return "\n".join(lines)


def _parse_ai_response(content: str) -> list[dict]:
    """Parse JSON from AI response, stripping markdown fences if present."""
    content = content.strip()
    if content.startswith("```"):
        first_newline = content.find("\n")
        if first_newline != -1:
            content = content[first_newline + 1:]
        content = content.rsplit("```", 1)[0]
    return json.loads(content.strip())


def _validate_shifts(
    raw_shifts: list[dict],
    known_user_ids: set[uuid.UUID],
    location_id: uuid.UUID,
    week_start_date: date,
) -> list[dict]:
    """Validate and convert raw AI shift dicts into typed shift dicts.

    Enforces: valid user IDs, day range, time format, start < end, no duplicates,
    max weekly hours, and minimum rest between shifts.
    """
    shifts: list[dict] = []
    seen: set[tuple[uuid.UUID, int, time]] = set()
    # Track cumulative hours and last end time per user per day for rest checks
    weekly_hours: dict[uuid.UUID, float] = {}
    # {user_id: {day: end_time}} — last shift end time per user per day
    last_end: dict[uuid.UUID, dict[int, time]] = {}

    for rs in raw_shifts:
        try:
            user_id = uuid.UUID(str(rs["user_id"]))
        except (ValueError, KeyError):
            logger.warning("ScheduleAgent: skipping shift with invalid user_id: %s", rs.get("user_id"))
            continue

        if user_id not in known_user_ids:
            logger.warning("ScheduleAgent: skipping shift for unknown user %s", user_id)
            continue

        day = rs.get("day_of_week")
        if not isinstance(day, int) or not 0 <= day <= 6:
            logger.warning("ScheduleAgent: skipping shift with invalid day_of_week: %s", day)
            continue

        try:
            sh, sm = map(int, rs["start_time"].split(":"))
            eh, em = map(int, rs["end_time"].split(":"))
            start = time(sh, sm)
            end = time(eh, em)
        except (KeyError, ValueError):
            logger.warning("ScheduleAgent: skipping shift with invalid times: %s", rs)
            continue

        if start >= end:
            logger.warning("ScheduleAgent: skipping shift where start >= end: %s", rs)
            continue

        duration_h = (end.hour * 60 + end.minute - start.hour * 60 - start.minute) / 60

        # Check max weekly hours
        current_hours = weekly_hours.get(user_id, 0.0)
        if current_hours + duration_h > MAX_WEEKLY_HOURS:
            logger.warning(
                "ScheduleAgent: skipping shift for user %s — would exceed %dh/week (current=%.1f, new=%.1f)",
                user_id, MAX_WEEKLY_HOURS, current_hours, duration_h,
            )
            continue

        # Check minimum rest between shifts across days
        user_last = last_end.get(user_id, {})
        for prev_day, prev_end in user_last.items():
            day_diff = day - prev_day
            if day_diff <= 0:
                continue
            # Gap in hours from prev shift end to this shift start, across day_diff days
            gap_minutes = (
                day_diff * 24 * 60
                - (prev_end.hour * 60 + prev_end.minute)
                + (start.hour * 60 + start.minute)
            )
            if gap_minutes < MIN_REST_HOURS * 60:
                logger.warning(
                    "ScheduleAgent: skipping shift for user %s day %d — only %.1fh rest after day %d shift",
                    user_id, day, gap_minutes / 60, prev_day,
                )
                break
        else:
            # Deduplication check
            dedup_key = (user_id, day, start)
            if dedup_key in seen:
                logger.warning(
                    "ScheduleAgent: skipping duplicate shift for user %s day %d at %s", user_id, day, start
                )
                continue
            seen.add(dedup_key)

            # Record and accept
            weekly_hours[user_id] = current_hours + duration_h
            if user_id not in last_end:
                last_end[user_id] = {}
            # Keep latest end time for the day
            if day not in last_end[user_id] or end > last_end[user_id][day]:
                last_end[user_id][day] = end

            shifts.append({
                "user_id": user_id,
                "location_id": location_id,
                "week_start_date": week_start_date,
                "day_of_week": day,
                "start_time": start,
                "end_time": end,
                "is_cross_location": bool(rs.get("is_cross_location", False)),
            })

    return shifts


class ScheduleAgent:
    """Generates optimal staff schedules using OpenAI."""

    async def generate(
        self,
        location: Location,
        opening_hours_by_day: dict[int, tuple[time, time]],
        primary_staff: list[User],
        primary_availability: dict[uuid.UUID, dict[int, list[tuple[time, time]]]],
        cross_staff: list[User],
        cross_availability: dict[uuid.UUID, dict[int, list[tuple[time, time]]]],
        week_start_date: date,
    ) -> list[dict]:
        """Call OpenAI to generate an optimal schedule. Returns list of shift dicts."""
        if not settings.OPENAI_API_KEY:
            logger.info("ScheduleAgent: no OPENAI_API_KEY configured, skipping AI generation")
            return []

        from langchain_openai import ChatOpenAI

        llm = ChatOpenAI(
            model="gpt-4o-mini",
            temperature=0,
            api_key=settings.OPENAI_API_KEY,
        )

        staff_count = len(primary_staff) + len(cross_staff)
        user_message = (
            f"Location: {location.name}\n"
            f"Week starting: {week_start_date.isoformat()}\n"
            f"Total available staff this week: {staff_count} "
            f"({len(primary_staff)} primary, {len(cross_staff)} cross-location)\n\n"
            f"{_format_opening_hours(opening_hours_by_day)}\n"
            f"{_format_availability(primary_staff, primary_availability, 'Primary staff (preferred)')}\n"
            f"{_format_availability(cross_staff, cross_availability, 'Cross-location staff (last resort only)')}\n\n"
            f"Constraints reminder: max {MAX_WEEKLY_HOURS}h/week per person, "
            f"min {MIN_REST_HOURS}h rest between shifts on different days."
        )

        response = await llm.ainvoke([
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user_message},
        ])

        raw_shifts = _parse_ai_response(response.content)

        all_staff = primary_staff + cross_staff
        known_ids = {u.id for u in all_staff}

        shifts = _validate_shifts(raw_shifts, known_ids, location.id, week_start_date)
        logger.info(
            "ScheduleAgent: generated %d valid shifts out of %d returned by AI",
            len(shifts),
            len(raw_shifts),
        )
        return shifts
