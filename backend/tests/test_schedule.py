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
