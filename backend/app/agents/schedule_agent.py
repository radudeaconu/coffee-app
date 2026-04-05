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

SYSTEM_PROMPT = """You are a shift scheduling assistant for a coffee shop chain.
Generate an optimal weekly staff schedule given the constraints below.

RULES:
1. Every time slot during opening hours MUST have at least one staff member assigned.
2. Distribute hours fairly across staff members.
3. Only assign a staff member to a time slot if their availability covers it entirely.
4. Cross-location staff (from other locations) should ONLY be used as a LAST RESORT when no primary staff can cover a slot.
5. Prefer assigning fewer, longer shifts over many short ones when possible.
6. A staff member should not be assigned overlapping shifts on the same day.
7. day_of_week must be an integer 0–6 (0=Monday, 6=Sunday).
8. start_time and end_time must be in "HH:MM" format (24-hour).

Respond with ONLY a JSON array. Each element:
{
  "user_id": "<uuid>",
  "day_of_week": <0-6>,
  "start_time": "HH:MM",
  "end_time": "HH:MM",
  "is_cross_location": <true/false>
}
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
            lines.append(f"  - {user.full_name} ({user.id}): No availability")
            continue
        parts = []
        for day in sorted(avails.keys()):
            windows = avails[day]
            for s, e in windows:
                parts.append(f"{DAY_NAMES[day]} {s.strftime('%H:%M')}-{e.strftime('%H:%M')}")
        lines.append(f"  - {user.full_name} ({user.id}): {', '.join(parts)}")
    return "\n".join(lines)


def _format_opening_hours(opening_hours_by_day: dict[int, tuple[time, time]]) -> str:
    lines = ["Opening hours:"]
    for day in sorted(opening_hours_by_day.keys()):
        s, e = opening_hours_by_day[day]
        lines.append(f"  {DAY_NAMES[day]}: {s.strftime('%H:%M')} - {e.strftime('%H:%M')}")
    return "\n".join(lines)


def _parse_ai_response(content: str) -> list[dict]:
    """Parse JSON from AI response, stripping markdown fences if present."""
    content = content.strip()
    if content.startswith("```"):
        # Remove opening fence line (e.g. "```json")
        first_newline = content.find("\n")
        if first_newline != -1:
            content = content[first_newline + 1:]
        # Remove closing fence
        content = content.rsplit("```", 1)[0]
    return json.loads(content.strip())


def _validate_shifts(
    raw_shifts: list[dict],
    known_user_ids: set[uuid.UUID],
    location_id: uuid.UUID,
    week_start_date: date,
) -> list[dict]:
    """Validate and convert raw AI shift dicts into typed shift dicts.

    Skips shifts with invalid user IDs, out-of-range day_of_week, or bad time formats.
    Also deduplicates (same user + day + start_time).
    """
    shifts = []
    seen: set[tuple[uuid.UUID, int, time]] = set()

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

        dedup_key = (user_id, day, start)
        if dedup_key in seen:
            logger.warning("ScheduleAgent: skipping duplicate shift for user %s day %d at %s", user_id, day, start)
            continue
        seen.add(dedup_key)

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

        user_message = (
            f"Location: {location.name}\n"
            f"Week starting: {week_start_date.isoformat()}\n\n"
            f"{_format_opening_hours(opening_hours_by_day)}\n"
            f"{_format_availability(primary_staff, primary_availability, 'Primary staff (preferred)')}\n"
            f"{_format_availability(cross_staff, cross_availability, 'Cross-location staff (last resort only)')}\n"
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
