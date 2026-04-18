"""Tests for the schedule service and API (deterministic mode, no API key needed)."""

from datetime import date, time

from tests.conftest import _auth_headers, _create_user

from app.models.location import Location
from app.models.staff_availability import StaffAvailability
from app.models.user import UserRole
from app.services.schedule_service import (
    ScheduleService,
    generate_deterministic_schedule,
    parse_opening_hours,
)


# --- API-level tests ---


async def _setup_location_staff_via_api(db_session, client, owner_user):
    """Create location + staff with availability, return (location, staff, week_start)."""
    location = Location(
        name="API Cafe",
        address="789 API St",
        latitude=0.0,
        longitude=0.0,
        opening_hours={"mon-fri": "08:00-20:00"},
    )
    db_session.add(location)
    await db_session.flush()

    staff = await _create_user(db_session, "api_staff@test.com", UserRole.STAFF, "API Staff")
    staff.location_id = location.id
    await db_session.flush()

    week_start = date(2026, 4, 6)
    avail = StaffAvailability(
        user_id=staff.id,
        day_of_week=0,
        start_time=time(8, 0),
        end_time=time(20, 0),
        week_start_date=week_start,
    )
    db_session.add(avail)
    await db_session.commit()

    return location, staff, week_start


async def test_api_generate_schedule_as_owner(client, owner_user, db_session):
    location, staff, week_start = await _setup_location_staff_via_api(
        db_session, client, owner_user
    )
    resp = await client.post(
        "/api/v1/schedules/generate",
        json={
            "location_id": str(location.id),
            "week_start_date": week_start.isoformat(),
            "use_ai": False,
        },
        headers=_auth_headers(owner_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["location_name"] == "API Cafe"
    assert len(data["shifts"]) > 0


async def test_api_generate_schedule_as_staff_forbidden(client, staff_user, db_session):
    location = Location(
        name="Forbidden Cafe", address="No", latitude=0.0, longitude=0.0,
        opening_hours={"mon": "08:00-20:00"},
    )
    db_session.add(location)
    await db_session.commit()
    await db_session.refresh(location)

    resp = await client.post(
        "/api/v1/schedules/generate",
        json={
            "location_id": str(location.id),
            "week_start_date": "2026-04-06",
            "use_ai": False,
        },
        headers=_auth_headers(staff_user),
    )
    assert resp.status_code == 403


async def test_api_get_schedule(client, owner_user, db_session):
    location, staff, week_start = await _setup_location_staff_via_api(
        db_session, client, owner_user
    )
    # Generate first
    await client.post(
        "/api/v1/schedules/generate",
        json={
            "location_id": str(location.id),
            "week_start_date": week_start.isoformat(),
            "use_ai": False,
        },
        headers=_auth_headers(owner_user),
    )
    # Then fetch
    resp = await client.get(
        f"/api/v1/schedules/?location_id={location.id}&week_start_date={week_start.isoformat()}",
        headers=_auth_headers(owner_user),
    )
    assert resp.status_code == 200
    assert len(resp.json()["shifts"]) > 0


async def test_api_my_shifts(client, owner_user, db_session):
    location, staff, week_start = await _setup_location_staff_via_api(
        db_session, client, owner_user
    )
    # Generate
    await client.post(
        "/api/v1/schedules/generate",
        json={
            "location_id": str(location.id),
            "week_start_date": week_start.isoformat(),
            "use_ai": False,
        },
        headers=_auth_headers(owner_user),
    )
    # Fetch as staff
    resp = await client.get(
        f"/api/v1/schedules/my-shifts?week_start_date={week_start.isoformat()}",
        headers=_auth_headers(staff),
    )
    assert resp.status_code == 200
    shifts = resp.json()
    assert len(shifts) > 0
    assert all(s["user_id"] == str(staff.id) for s in shifts)


async def test_api_assign_location(client, owner_user, staff_user, db_session):
    location = Location(
        name="Assign Cafe", address="Assign St", latitude=0.0, longitude=0.0,
    )
    db_session.add(location)
    await db_session.commit()
    await db_session.refresh(location)

    resp = await client.put(
        f"/api/v1/users/{staff_user.id}/location",
        json={"location_id": str(location.id)},
        headers=_auth_headers(owner_user),
    )
    assert resp.status_code == 200
    assert resp.json()["location_id"] == str(location.id)


# --- Unit tests for helpers ---


def test_parse_opening_hours_mon_fri():
    hours = parse_opening_hours({"mon-fri": "07:00-21:00", "sat-sun": "08:00-22:00"})
    assert len(hours) == 7
    assert hours[0] == (time(7, 0), time(21, 0))  # Monday
    assert hours[4] == (time(7, 0), time(21, 0))  # Friday
    assert hours[5] == (time(8, 0), time(22, 0))  # Saturday
    assert hours[6] == (time(8, 0), time(22, 0))  # Sunday


def test_parse_opening_hours_empty():
    assert parse_opening_hours(None) == {}
    assert parse_opening_hours({}) == {}


# --- Integration tests ---


async def _setup_location_with_staff(db_session, num_staff=3):
    """Create a location with staff and availability. Returns (location, staff_users)."""
    location = Location(
        name="Test Cafe",
        address="123 Test St",
        latitude=0.0,
        longitude=0.0,
        opening_hours={"mon-fri": "07:00-21:00", "sat-sun": "09:00-18:00"},
    )
    db_session.add(location)
    await db_session.flush()

    staff_users = []
    for i in range(num_staff):
        user = await _create_user(
            db_session,
            f"staff{i}@test.com",
            UserRole.STAFF,
            f"Staff Member {i}",
        )
        user.location_id = location.id
        staff_users.append(user)
    await db_session.flush()

    # Set availability: all staff available Mon-Fri 07:00-21:00
    week_start = date(2026, 4, 6)  # A Monday
    for user in staff_users:
        for day in range(5):  # Mon-Fri
            avail = StaffAvailability(
                user_id=user.id,
                day_of_week=day,
                start_time=time(7, 0),
                end_time=time(21, 0),
                week_start_date=week_start,
            )
            db_session.add(avail)
    await db_session.commit()

    return location, staff_users, week_start


async def test_generate_schedule_deterministic(db_session):
    location, staff_users, week_start = await _setup_location_with_staff(db_session)

    shifts = await ScheduleService.generate_schedule(
        db_session, location.id, week_start, use_ai=False
    )

    # Should have shifts covering Mon-Fri (5 days of opening hours)
    assert len(shifts) > 0
    # All shifts should be for this location
    assert all(s.location_id == location.id for s in shifts)
    # All should be primary (not cross-location)
    assert all(not s.is_cross_location for s in shifts)
    # Days covered should include weekdays
    days_covered = {s.day_of_week for s in shifts}
    assert 0 in days_covered  # Monday
    assert 4 in days_covered  # Friday


async def test_generate_schedule_fair_distribution(db_session):
    location, staff_users, week_start = await _setup_location_with_staff(db_session)

    shifts = await ScheduleService.generate_schedule(
        db_session, location.id, week_start, use_ai=False
    )

    # Count shifts per staff member — should be distributed (not all to one person)
    from collections import Counter
    shift_counts = Counter(s.user_id for s in shifts)
    assert len(shift_counts) > 1, "Shifts should be distributed across multiple staff"


async def test_regenerate_replaces_old(db_session):
    location, staff_users, week_start = await _setup_location_with_staff(db_session)

    shifts1 = await ScheduleService.generate_schedule(
        db_session, location.id, week_start, use_ai=False
    )
    count1 = len(shifts1)

    # Regenerate
    shifts2 = await ScheduleService.generate_schedule(
        db_session, location.id, week_start, use_ai=False
    )

    # Should have same count (same inputs), not doubled
    assert len(shifts2) == count1


async def test_get_schedule_by_location(db_session):
    location, staff_users, week_start = await _setup_location_with_staff(db_session)

    await ScheduleService.generate_schedule(
        db_session, location.id, week_start, use_ai=False
    )

    schedule = await ScheduleService.get_schedule_by_location(
        db_session, location.id, week_start
    )

    assert len(schedule) > 0
    # Check that staff_name is populated
    assert all(s["staff_name"] != "Unknown" for s in schedule)
    # Check time format
    assert all(":" in s["start_time"] for s in schedule)


async def test_get_my_shifts(db_session):
    location, staff_users, week_start = await _setup_location_with_staff(db_session)

    await ScheduleService.generate_schedule(
        db_session, location.id, week_start, use_ai=False
    )

    # Get shifts for first staff member
    my_shifts = await ScheduleService.get_my_shifts(
        db_session, staff_users[0].id, week_start
    )

    # Should only contain this user's shifts
    assert all(s["user_id"] == staff_users[0].id for s in my_shifts)
    # Should have location_name
    if my_shifts:
        assert "location_name" in my_shifts[0]


async def test_no_staff_returns_empty(db_session):
    """Location with no staff assigned should produce no shifts."""
    location = Location(
        name="Empty Cafe",
        address="456 Empty St",
        latitude=0.0,
        longitude=0.0,
        opening_hours={"mon-fri": "07:00-21:00"},
    )
    db_session.add(location)
    await db_session.commit()
    await db_session.refresh(location)

    week_start = date(2026, 4, 6)
    shifts = await ScheduleService.generate_schedule(
        db_session, location.id, week_start, use_ai=False
    )
    assert len(shifts) == 0


async def test_cross_location_fallback(db_session):
    """When primary location has no staff, cross-location staff fill in."""
    # Location A: no staff
    loc_a = Location(
        name="Cafe A", address="A St", latitude=0.0, longitude=0.0,
        opening_hours={"mon": "09:00-17:00"},
    )
    db_session.add(loc_a)
    await db_session.flush()

    # Location B: has staff
    loc_b = Location(
        name="Cafe B", address="B St", latitude=0.0, longitude=0.0,
    )
    db_session.add(loc_b)
    await db_session.flush()

    user = await _create_user(db_session, "cross@test.com", UserRole.STAFF, "Cross Staff")
    user.location_id = loc_b.id
    await db_session.flush()

    week_start = date(2026, 4, 6)
    avail = StaffAvailability(
        user_id=user.id, day_of_week=0,
        start_time=time(9, 0), end_time=time(17, 0),
        week_start_date=week_start,
    )
    db_session.add(avail)
    await db_session.commit()

    shifts = await ScheduleService.generate_schedule(
        db_session, loc_a.id, week_start, use_ai=False
    )

    assert len(shifts) > 0
    assert all(s.is_cross_location for s in shifts)
    assert all(s.user_id == user.id for s in shifts)


# --- Full integration test ---


async def test_full_flow_generate_fetch_staff(client, owner_user, db_session):
    """End-to-end: create location, staff, availability, generate, fetch as owner, fetch as staff."""
    # 1. Create location
    location = Location(
        name="Integration Cafe", address="1 Int St", latitude=0.0, longitude=0.0,
        opening_hours={"mon": "08:00-16:00"},
    )
    db_session.add(location)
    await db_session.flush()

    # 2. Create two staff and assign to location
    staff_a = await _create_user(db_session, "integ_a@test.com", UserRole.STAFF, "Staff A")
    staff_b = await _create_user(db_session, "integ_b@test.com", UserRole.STAFF, "Staff B")
    staff_a.location_id = location.id
    staff_b.location_id = location.id
    await db_session.flush()

    # 3. Set availability — staff_a morning, staff_b afternoon
    week_start = date(2026, 4, 6)
    db_session.add(StaffAvailability(
        user_id=staff_a.id, day_of_week=0,
        start_time=time(8, 0), end_time=time(12, 0), week_start_date=week_start,
    ))
    db_session.add(StaffAvailability(
        user_id=staff_b.id, day_of_week=0,
        start_time=time(12, 0), end_time=time(16, 0), week_start_date=week_start,
    ))
    await db_session.commit()

    # 4. Generate schedule as owner
    resp = await client.post(
        "/api/v1/schedules/generate",
        json={
            "location_id": str(location.id),
            "week_start_date": week_start.isoformat(),
            "use_ai": False,
        },
        headers=_auth_headers(owner_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["location_name"] == "Integration Cafe"
    assert len(data["shifts"]) == 2  # One shift for each staff

    # 5. Fetch as owner
    resp = await client.get(
        f"/api/v1/schedules/?location_id={location.id}&week_start_date={week_start.isoformat()}",
        headers=_auth_headers(owner_user),
    )
    assert resp.status_code == 200
    assert len(resp.json()["shifts"]) == 2

    # 6. Fetch as staff_a — should see only own shift
    resp = await client.get(
        f"/api/v1/schedules/my-shifts?week_start_date={week_start.isoformat()}",
        headers=_auth_headers(staff_a),
    )
    assert resp.status_code == 200
    my_shifts = resp.json()
    assert len(my_shifts) == 1
    assert my_shifts[0]["staff_name"] == "Staff A"
    assert my_shifts[0]["start_time"] == "08:00"

    # 7. Fetch as staff_b — should see only own shift
    resp = await client.get(
        f"/api/v1/schedules/my-shifts?week_start_date={week_start.isoformat()}",
        headers=_auth_headers(staff_b),
    )
    assert resp.status_code == 200
    my_shifts = resp.json()
    assert len(my_shifts) == 1
    assert my_shifts[0]["staff_name"] == "Staff B"
    assert my_shifts[0]["start_time"] == "12:00"


async def test_staff_with_no_availability(db_session):
    """Staff with no availability for the week should get no shifts."""
    location = Location(
        name="Quiet Cafe", address="Q St", latitude=0.0, longitude=0.0,
        opening_hours={"mon": "08:00-16:00"},
    )
    db_session.add(location)
    await db_session.flush()

    user = await _create_user(db_session, "noavail@test.com", UserRole.STAFF, "No Avail")
    user.location_id = location.id
    await db_session.commit()

    week_start = date(2026, 4, 6)
    shifts = await ScheduleService.generate_schedule(
        db_session, location.id, week_start, use_ai=False
    )
    assert len(shifts) == 0


# --- Scenario-based constraint + optimality tests ---
# Mirror the per-location scenarios defined in app/scripts/seed.py.

from collections import defaultdict  # noqa: E402

from sqlalchemy import select  # noqa: E402

from app.services.schedule_service import (  # noqa: E402
    MAX_DAILY_SHIFT_HOURS,
    MAX_WEEKLY_HOURS,
    MIN_REST_MINUTES,
)


def _shift_hours(start: time, end: time) -> float:
    return (end.hour * 60 + end.minute - start.hour * 60 - start.minute) / 60


async def _build_location(db_session, name, opening_hours):
    loc = Location(
        name=name, address=f"{name} addr", latitude=0.0, longitude=0.0,
        opening_hours=opening_hours,
    )
    db_session.add(loc)
    await db_session.flush()
    return loc


async def _add_staff(db_session, location, email, full_name):
    user = await _create_user(db_session, email, UserRole.STAFF, full_name)
    user.location_id = location.id
    await db_session.flush()
    return user


async def _add_availability(db_session, user, week_start, slots):
    for day, start_h, end_h in slots:
        db_session.add(StaffAvailability(
            user_id=user.id,
            day_of_week=day,
            start_time=time(start_h, 0),
            end_time=time(end_h, 0),
            week_start_date=week_start,
        ))


async def _setup_universitate(db_session):
    """Happy path: 3 staff with staggered full-time shifts Mon-Fri."""
    week_start = date(2026, 4, 6)
    loc = await _build_location(db_session, "Universitate Test", {"mon-fri": "07:00-21:00"})
    ana = await _add_staff(db_session, loc, "uni_ana@test.com", "Ana")
    mihai = await _add_staff(db_session, loc, "uni_mihai@test.com", "Mihai")
    elena = await _add_staff(db_session, loc, "uni_elena@test.com", "Elena")
    await _add_availability(db_session, ana,   week_start, [(d, 7, 15) for d in range(5)])
    await _add_availability(db_session, mihai, week_start, [(d, 13, 21) for d in range(5)])
    await _add_availability(db_session, elena, week_start, [(d, 9, 17) for d in range(5)])
    await db_session.commit()
    return loc, [ana, mihai, elena], week_start


async def _setup_victoriei(db_session):
    """Peak stress: 3 staff, wide overlapping availability 07–21."""
    week_start = date(2026, 4, 6)
    loc = await _build_location(db_session, "Victoriei Test", {"mon-fri": "07:00-21:00"})
    vlad = await _add_staff(db_session, loc, "vic_vlad@test.com", "Vlad")
    ioana = await _add_staff(db_session, loc, "vic_ioana@test.com", "Ioana")
    gabriel = await _add_staff(db_session, loc, "vic_gabriel@test.com", "Gabriel")
    await _add_availability(db_session, vlad,    week_start, [(d, 7, 19) for d in range(5)])
    await _add_availability(db_session, ioana,   week_start, [(d, 9, 21) for d in range(5)])
    await _add_availability(db_session, gabriel, week_start, [(d, 8, 20) for d in range(5)])
    await db_session.commit()
    return loc, [vlad, ioana, gabriel], week_start


async def test_schedule_respects_staff_availability(db_session):
    """Every generated shift must fit inside the barista's availability window for that day."""
    location, staff, week_start = await _setup_universitate(db_session)
    shifts = await ScheduleService.generate_schedule(
        db_session, location.id, week_start, use_ai=False
    )
    assert shifts

    result = await db_session.execute(
        select(StaffAvailability).where(StaffAvailability.week_start_date == week_start)
    )
    avail_by_user: dict = defaultdict(lambda: defaultdict(list))
    for a in result.scalars():
        avail_by_user[a.user_id][a.day_of_week].append((a.start_time, a.end_time))

    for s in shifts:
        windows = avail_by_user[s.user_id][s.day_of_week]
        assert any(
            a_s <= s.start_time and a_e >= s.end_time for a_s, a_e in windows
        ), (
            f"Shift {s.start_time}-{s.end_time} day {s.day_of_week} for user {s.user_id} "
            f"not covered by availability {windows}"
        )


async def test_schedule_respects_max_weekly_hours(db_session):
    """No barista should be scheduled more than MAX_WEEKLY_HOURS (40h)."""
    location, staff, week_start = await _setup_victoriei(db_session)
    shifts = await ScheduleService.generate_schedule(
        db_session, location.id, week_start, use_ai=False
    )
    assert shifts

    totals: dict = defaultdict(float)
    for s in shifts:
        totals[s.user_id] += _shift_hours(s.start_time, s.end_time)
    for uid, hours in totals.items():
        assert hours <= MAX_WEEKLY_HOURS + 1e-6, (
            f"User {uid} scheduled {hours}h exceeds MAX_WEEKLY_HOURS {MAX_WEEKLY_HOURS}"
        )


async def test_schedule_respects_daily_shift_cap(db_session):
    """No single shift should exceed MAX_DAILY_SHIFT_HOURS (8h)."""
    location, staff, week_start = await _setup_victoriei(db_session)
    shifts = await ScheduleService.generate_schedule(
        db_session, location.id, week_start, use_ai=False
    )
    assert shifts

    for s in shifts:
        hours = _shift_hours(s.start_time, s.end_time)
        assert hours <= MAX_DAILY_SHIFT_HOURS + 1e-6, (
            f"Shift day {s.day_of_week} {s.start_time}-{s.end_time} is {hours}h > "
            f"MAX_DAILY_SHIFT_HOURS {MAX_DAILY_SHIFT_HOURS}"
        )


async def test_schedule_respects_rest_period(db_session):
    """Consecutive shifts on different days must have ≥ MIN_REST_MINUTES gap."""
    location, staff, week_start = await _setup_universitate(db_session)
    shifts = await ScheduleService.generate_schedule(
        db_session, location.id, week_start, use_ai=False
    )
    assert shifts

    per_user: dict = defaultdict(list)
    for s in shifts:
        per_user[s.user_id].append(s)

    for uid, user_shifts in per_user.items():
        user_shifts.sort(key=lambda s: (s.day_of_week, s.start_time))
        for i in range(1, len(user_shifts)):
            prev = user_shifts[i - 1]
            curr = user_shifts[i]
            if curr.day_of_week == prev.day_of_week:
                continue  # same-day handled by the overlap test below
            day_diff = curr.day_of_week - prev.day_of_week
            prev_end_min = prev.end_time.hour * 60 + prev.end_time.minute
            curr_start_min = curr.start_time.hour * 60 + curr.start_time.minute
            gap = day_diff * 24 * 60 - prev_end_min + curr_start_min
            assert gap >= MIN_REST_MINUTES, (
                f"User {uid}: {gap}min gap between shift ending day {prev.day_of_week} "
                f"{prev.end_time} and shift starting day {curr.day_of_week} {curr.start_time} "
                f"< MIN_REST_MINUTES {MIN_REST_MINUTES}"
            )


async def test_schedule_no_overlapping_shifts_same_day(db_session):
    """Per (user, day), shifts must not overlap each other."""
    location, staff, week_start = await _setup_victoriei(db_session)
    shifts = await ScheduleService.generate_schedule(
        db_session, location.id, week_start, use_ai=False
    )
    assert shifts

    per_user_day: dict = defaultdict(list)
    for s in shifts:
        per_user_day[(s.user_id, s.day_of_week)].append((s.start_time, s.end_time))
    for (uid, day), windows in per_user_day.items():
        windows.sort()
        for i in range(1, len(windows)):
            prev_end = windows[i - 1][1]
            curr_start = windows[i][0]
            assert prev_end <= curr_start, (
                f"User {uid} day {day} has overlapping shifts: {windows}"
            )


async def test_schedule_peak_hours_have_double_coverage(db_session):
    """Victoriei: 3 wide-open staff → at least one peak-hour slot should have 2+ overlapping shifts."""
    location, staff, week_start = await _setup_victoriei(db_session)
    shifts = await ScheduleService.generate_schedule(
        db_session, location.id, week_start, use_ai=False
    )
    assert shifts

    peak_hours = [(7, 12), (16, 20)]
    doubles_found = False
    for day in range(5):
        day_shifts = [(s.start_time, s.end_time) for s in shifts if s.day_of_week == day]
        for peak_start, peak_end in peak_hours:
            for hour in range(peak_start, peak_end):
                overlapping = sum(
                    1 for st, en in day_shifts
                    if st.hour <= hour and en.hour > hour
                )
                if overlapping >= 2:
                    doubles_found = True
    assert doubles_found, (
        "Expected at least one peak-hour slot with ≥ 2 overlapping shifts in the Victoriei scenario"
    )


async def test_schedule_fair_distribution_tight(db_session):
    """Universitate: all 3 staff have 40h availability — hours spread should be ≤ one full shift."""
    location, staff, week_start = await _setup_universitate(db_session)
    shifts = await ScheduleService.generate_schedule(
        db_session, location.id, week_start, use_ai=False
    )
    assert shifts

    totals: dict = defaultdict(float)
    for s in shifts:
        totals[s.user_id] += _shift_hours(s.start_time, s.end_time)
    assert len(totals) == 3, f"Expected all 3 staff scheduled, got {len(totals)}: {totals}"
    values = list(totals.values())
    spread = max(values) - min(values)
    assert spread <= MAX_DAILY_SHIFT_HOURS + 1e-6, (
        f"Unfair distribution: hours {dict(totals)}, spread {spread}h > one shift ({MAX_DAILY_SHIFT_HOURS}h)"
    )


async def test_schedule_cross_location_fires_on_uncovered_days(db_session):
    """Unirii scenario: own staff cover Mon-Thu only; Fri should pull cross-location staff."""
    week_start = date(2026, 4, 6)
    unirii = await _build_location(db_session, "Unirii Test", {"mon-fri": "07:00-21:00"})
    andrei = await _add_staff(db_session, unirii, "uni_andrei@test.com", "Andrei")
    sofia = await _add_staff(db_session, unirii, "uni_sofia@test.com", "Sofia")
    await _add_availability(db_session, andrei, week_start, [(0, 7, 15), (1, 7, 15)])
    await _add_availability(db_session, sofia,  week_start, [(2, 7, 15), (3, 7, 15)])

    other = await _build_location(db_session, "Other Test", {"mon-fri": "07:00-21:00"})
    helper = await _add_staff(db_session, other, "uni_helper@test.com", "Helper")
    await _add_availability(db_session, helper, week_start, [(4, 9, 17)])
    await db_session.commit()

    shifts = await ScheduleService.generate_schedule(
        db_session, unirii.id, week_start, use_ai=False
    )
    fri_shifts = [s for s in shifts if s.day_of_week == 4]
    assert fri_shifts, "Expected Friday to be covered via cross-location fallback"
    assert any(s.is_cross_location and s.user_id == helper.id for s in fri_shifts), (
        "Expected Friday coverage to come from the cross-location helper"
    )


async def test_regenerating_primary_after_cross_location_assignment(db_session):
    """Regression: generating B pulls A's staff cross-location; regenerating A must not 500.

    Previously the second generation tried to insert A's primary shifts at the same
    (user, day, start_time) slot that A's cross-location shift at B already occupied,
    violating uq_generated_shift_slot. Now primary availability is filtered the same
    way cross-location availability is, so the conflict is sidestepped.
    """
    week_start = date(2026, 4, 6)

    # Location A has primary staff Ana; Location B has NO staff and Mon opening.
    loc_a = await _build_location(db_session, "Loc A", {"mon-fri": "07:00-21:00"})
    loc_b = await _build_location(db_session, "Loc B", {"mon": "09:00-17:00"})
    ana = await _add_staff(db_session, loc_a, "ana_cross@test.com", "Ana")
    await _add_availability(db_session, ana, week_start, [(d, 7, 15) for d in range(5)])
    await db_session.commit()

    # Step 1: Generate B first → Ana gets pulled in as cross-location on Monday.
    b_shifts = await ScheduleService.generate_schedule(
        db_session, loc_b.id, week_start, use_ai=False
    )
    assert b_shifts and all(s.is_cross_location for s in b_shifts)
    assert any(s.user_id == ana.id and s.day_of_week == 0 for s in b_shifts)

    # Step 2: Generate A — Ana's Monday 07-15 would collide with her cross-location
    # shift at B. With the fix, her Monday availability is filtered out; remaining
    # days schedule normally and the insert succeeds without IntegrityError.
    a_shifts = await ScheduleService.generate_schedule(
        db_session, loc_a.id, week_start, use_ai=False
    )
    assert a_shifts
    # Monday slot is skipped because Ana is already at B that day.
    ana_mon_at_a = [s for s in a_shifts if s.user_id == ana.id and s.day_of_week == 0]
    assert not ana_mon_at_a, "Monday should be skipped at A since Ana is at B that day"
    # Tue-Fri should have shifts.
    tue_fri = {s.day_of_week for s in a_shifts if s.user_id == ana.id}
    assert tue_fri == {1, 2, 3, 4}, f"Expected Tue-Fri coverage at A, got {tue_fri}"


async def test_api_empty_schedule_returns_422_with_diagnostic(client, owner_user, db_session):
    """Floreasca-like scenario: own staff exists but has no availability → API returns 422 + Romanian diagnostic."""
    location = Location(
        name="No Avail Cafe",
        address="None",
        latitude=0.0, longitude=0.0,
        opening_hours={"mon-fri": "07:00-21:00"},
    )
    db_session.add(location)
    await db_session.flush()
    user = await _create_user(db_session, "flor_maria@test.com", UserRole.STAFF, "Maria")
    user.location_id = location.id
    await db_session.commit()

    resp = await client.post(
        "/api/v1/schedules/generate",
        json={
            "location_id": str(location.id),
            "week_start_date": "2026-04-06",
            "use_ai": False,
        },
        headers=_auth_headers(owner_user),
    )
    assert resp.status_code == 422
    detail = resp.json()["detail"].lower()
    assert "disponibilitate" in detail, f"Expected Romanian availability diagnostic, got: {detail}"
