"""AI-powered schedule generation using LangChain + OpenAI."""

import json
import uuid
from datetime import date, time

from app.core.config import settings
from app.models.location import Location
from app.models.user import User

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

        # Parse JSON from response
        content = response.content.strip()
        # Strip markdown code fences if present
        if content.startswith("```"):
            content = content.split("\n", 1)[1]
            content = content.rsplit("```", 1)[0]

        raw_shifts = json.loads(content)

        # Convert to shift dicts
        shifts = []
        for rs in raw_shifts:
            sh, sm = map(int, rs["start_time"].split(":"))
            eh, em = map(int, rs["end_time"].split(":"))
            shifts.append({
                "user_id": uuid.UUID(rs["user_id"]),
                "location_id": location.id,
                "week_start_date": week_start_date,
                "day_of_week": rs["day_of_week"],
                "start_time": time(sh, sm),
                "end_time": time(eh, em),
                "is_cross_location": rs.get("is_cross_location", False),
            })

        return shifts
