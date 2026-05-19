"""Seed the database with sample locations, products, and staff accounts."""

import asyncio
from datetime import date, time, timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_password_hash
from app.db.session import async_session_factory
from app.models.location import Location
from app.models.product import Product
from app.models.reward import Reward, RewardKind
from app.models.staff_availability import StaffAvailability
from app.models.user import User, UserRole

LOCATIONS = [
    {
        "name": "5 to go Universitate",
        "address": "Bd. Regina Elisabeta 7-9, Sector 3, Bucuresti",
        "latitude": 44.4358,
        "longitude": 26.1003,
        "opening_hours": {"mon-fri": "07:00-21:00", "sat-sun": "08:00-20:00"},
    },
    {
        "name": "5 to go Victoriei",
        "address": "Calea Victoriei 155, Sector 1, Bucuresti",
        "latitude": 44.4530,
        "longitude": 26.0856,
        "opening_hours": {"mon-fri": "07:00-21:00", "sat-sun": "08:00-20:00"},
    },
    {
        "name": "5 to go Unirii",
        "address": "Bd. Unirii 27, Sector 4, Bucuresti",
        "latitude": 44.4268,
        "longitude": 26.1044,
        "opening_hours": {"mon-fri": "07:00-21:00", "sat-sun": "08:00-20:00"},
    },
    {
        "name": "5 to go Romana",
        "address": "Bd. Magheru 28-30, Sector 1, Bucuresti",
        "latitude": 44.4478,
        "longitude": 26.0972,
        "opening_hours": {"mon-fri": "06:30-22:00", "sat-sun": "08:00-20:00"},
    },
    {
        "name": "5 to go Floreasca",
        "address": "Calea Floreasca 111-113, Sector 1, Bucuresti",
        "latitude": 44.4630,
        "longitude": 26.0977,
        "opening_hours": {"mon-fri": "07:00-20:00", "sat-sun": "09:00-18:00"},
    },
]

PRODUCTS = [
    # Coffee
    {"name": "Espresso", "description": "Rich and bold single shot of espresso", "price": 2.50, "category": "coffee", "image_url": "https://placehold.co/400x300/6F4E37/white?text=Espresso"},
    {"name": "Americano", "description": "Espresso with hot water for a smooth, full-bodied coffee", "price": 3.00, "category": "coffee", "image_url": "https://placehold.co/400x300/6F4E37/white?text=Americano"},
    {"name": "Cappuccino", "description": "Equal parts espresso, steamed milk, and foam", "price": 4.00, "category": "coffee", "image_url": "https://placehold.co/400x300/6F4E37/white?text=Cappuccino"},
    {"name": "Latte", "description": "Espresso with steamed milk and a light layer of foam", "price": 4.50, "category": "coffee", "image_url": "https://placehold.co/400x300/6F4E37/white?text=Latte"},
    {"name": "Flat White", "description": "Double espresso with velvety steamed milk", "price": 4.50, "category": "coffee", "image_url": "https://placehold.co/400x300/6F4E37/white?text=Flat+White"},
    {"name": "Mocha", "description": "Espresso with chocolate and steamed milk, topped with whipped cream", "price": 5.00, "category": "coffee", "image_url": "https://placehold.co/400x300/6F4E37/white?text=Mocha"},
    {"name": "Cold Brew", "description": "Slow-steeped for 20 hours, smooth and refreshing", "price": 4.00, "category": "coffee", "image_url": "https://placehold.co/400x300/6F4E37/white?text=Cold+Brew"},
    {"name": "Iced Latte", "description": "Espresso and cold milk over ice", "price": 4.50, "category": "coffee", "image_url": "https://placehold.co/400x300/6F4E37/white?text=Iced+Latte"},
    # Tea
    {"name": "Earl Grey", "description": "Classic black tea with bergamot", "price": 3.00, "category": "tea", "image_url": "https://placehold.co/400x300/2E8B57/white?text=Earl+Grey"},
    {"name": "Green Tea", "description": "Light and refreshing Japanese green tea", "price": 3.00, "category": "tea", "image_url": "https://placehold.co/400x300/2E8B57/white?text=Green+Tea"},
    {"name": "Chai Latte", "description": "Spiced black tea with steamed milk", "price": 4.50, "category": "tea", "image_url": "https://placehold.co/400x300/2E8B57/white?text=Chai+Latte"},
    {"name": "Matcha Latte", "description": "Premium matcha whisked with steamed milk", "price": 5.00, "category": "tea", "image_url": "https://placehold.co/400x300/2E8B57/white?text=Matcha+Latte"},
    # Pastries
    {"name": "Croissant", "description": "Buttery, flaky French pastry", "price": 3.50, "category": "pastry", "image_url": "https://placehold.co/400x300/D4A574/white?text=Croissant"},
    {"name": "Chocolate Muffin", "description": "Rich double chocolate muffin", "price": 3.00, "category": "pastry", "image_url": "https://placehold.co/400x300/D4A574/white?text=Muffin"},
    {"name": "Blueberry Scone", "description": "Fresh-baked scone with wild blueberries", "price": 3.50, "category": "pastry", "image_url": "https://placehold.co/400x300/D4A574/white?text=Scone"},
    {"name": "Cinnamon Roll", "description": "Warm cinnamon roll with cream cheese glaze", "price": 4.00, "category": "pastry", "image_url": "https://placehold.co/400x300/D4A574/white?text=Cinnamon+Roll"},
    {"name": "Banana Bread", "description": "Moist banana bread with walnuts", "price": 3.50, "category": "pastry", "image_url": "https://placehold.co/400x300/D4A574/white?text=Banana+Bread"},
    # Smoothies
    {"name": "Berry Blast", "description": "Mixed berries, banana, and yogurt", "price": 5.50, "category": "smoothie", "image_url": "https://placehold.co/400x300/8B4585/white?text=Berry+Blast"},
    {"name": "Mango Tango", "description": "Mango, pineapple, and coconut milk", "price": 5.50, "category": "smoothie", "image_url": "https://placehold.co/400x300/8B4585/white?text=Mango+Tango"},
]

# Staff accounts distributed across 5 locations.
# Each tuple: (full_name, email, location_name). Name-keyed so seeding is
# independent of LOCATIONS insertion order or alphabetical sort.
#
# Each location is set up as a distinct test scenario (see AVAILABILITY_PATTERNS):
#   - Universitate → happy path (peak coverage + fair distribution)
#   - Victoriei    → peak-hour stress (wide availability, doubles on peaks)
#   - Unirii       → sparse availability, forces cross-location fallback
#   - Romana       → weekend-only crew, Mon–Thu uncovered
#   - Floreasca    → no availability (exercises empty-schedule diagnostic)
STAFF_ACCOUNTS = [
    # Universitate (3 staff) — happy path
    ("Ana Popescu", "ana.popescu@coffee.ro", "5 to go Universitate"),
    ("Mihai Radu", "mihai.radu@coffee.ro", "5 to go Universitate"),
    ("Elena Dinu", "elena.dinu@coffee.ro", "5 to go Universitate"),
    # Victoriei (3 staff) — peak-hour stress
    ("Vlad Tudor", "vlad.tudor@coffee.ro", "5 to go Victoriei"),
    ("Ioana Marin", "ioana.marin@coffee.ro", "5 to go Victoriei"),
    ("Gabriel Enache", "gabriel.enache@coffee.ro", "5 to go Victoriei"),
    # Unirii (2 staff) — sparse, cross-location fallback
    ("Andrei Popa", "andrei.popa@coffee.ro", "5 to go Unirii"),
    ("Sofia Lungu", "sofia.lungu@coffee.ro", "5 to go Unirii"),
    # Romana (3 staff) — weekend-only
    ("Cristina Balan", "cristina.balan@coffee.ro", "5 to go Romana"),
    ("Dan Gheorghe", "dan.gheorghe@coffee.ro", "5 to go Romana"),
    ("Paul Iacob", "paul.iacob@coffee.ro", "5 to go Romana"),
    # Floreasca (1 staff) — no availability set (scenario: empty schedule)
    ("Maria Stancu", "maria.stancu@coffee.ro", "5 to go Floreasca"),
]

# Availability patterns keyed by email — list of (day_of_week, start_hour, end_hour).
# day_of_week: 0=Mon .. 6=Sun. Emails absent from this dict (e.g. Maria) get no slots.
AVAILABILITY_PATTERNS: dict[str, list[tuple[int, int, int]]] = {
    # --- Universitate: staggered full-time shifts, each 40h/week, clean peak overlap ---
    "ana.popescu@coffee.ro": [(0, 7, 15), (1, 7, 15), (2, 7, 15), (3, 7, 15), (4, 7, 15)],
    "mihai.radu@coffee.ro":  [(0, 13, 21), (1, 13, 21), (2, 13, 21), (3, 13, 21), (4, 13, 21)],
    "elena.dinu@coffee.ro":  [(0, 9, 17), (1, 9, 17), (2, 9, 17), (3, 9, 17), (4, 9, 17)],

    # --- Victoriei: wide overlapping availability → agent should double up on peaks ---
    "vlad.tudor@coffee.ro":     [(0, 7, 19), (1, 7, 19), (2, 7, 19), (3, 7, 19), (4, 7, 19)],
    "ioana.marin@coffee.ro":    [(0, 9, 21), (1, 9, 21), (2, 9, 21), (3, 9, 21), (4, 9, 21)],
    "gabriel.enache@coffee.ro": [(0, 8, 20), (1, 8, 20), (2, 8, 20), (3, 8, 20), (4, 8, 20)],

    # --- Unirii: only Mon–Thu own coverage → Fri–Sun forces cross-location fallback ---
    "andrei.popa@coffee.ro": [(0, 7, 15), (1, 7, 15)],
    "sofia.lungu@coffee.ro": [(2, 7, 15), (3, 7, 15)],

    # --- Romana: weekend-biased crew, Mon–Thu uncovered ---
    "cristina.balan@coffee.ro": [(4, 7, 15), (5, 9, 17), (6, 9, 17)],
    "dan.gheorghe@coffee.ro":   [(4, 13, 21), (5, 12, 20), (6, 10, 18)],
    "paul.iacob@coffee.ro":     [(5, 7, 15), (6, 7, 15)],

    # Floreasca's Maria intentionally omitted — tests the empty-availability diagnostic.
}

STAFF_PASSWORD = "staff123456"

OWNER_ACCOUNT = ("Owner Coffee Chain", "owner@coffee.app")
OWNER_PASSWORD = "owner123"


def _get_current_monday() -> date:
    today = date.today()
    return today - timedelta(days=today.weekday())


async def seed():
    async with async_session_factory() as db:
        # --- Seed locations (idempotent) ---
        result = await db.execute(select(Location).limit(1))
        if result.scalar_one_or_none():
            print("Locations already exist, loading them.")
            result = await db.execute(select(Location))
            locations = list(result.scalars().all())
        else:
            locations = []
            for loc_data in LOCATIONS:
                loc = Location(**loc_data)
                db.add(loc)
                locations.append(loc)
            await db.flush()
            print(f"Seeded {len(locations)} locations.")

        # Name-keyed lookup — staff assignment no longer depends on insertion order.
        locations_by_name: dict[str, Location] = {loc.name: loc for loc in locations}

        # --- Seed products (idempotent) ---
        result = await db.execute(select(Product).limit(1))
        if result.scalar_one_or_none():
            print("Products already exist, skipping.")
        else:
            # Attach products to the Universitate location by default.
            default_loc = locations_by_name.get("5 to go Universitate", locations[0])
            for prod_data in PRODUCTS:
                prod_data["location_id"] = default_loc.id
                product = Product(**prod_data)
                db.add(product)
            await db.flush()
            print(f"Seeded {len(PRODUCTS)} products.")

        # --- Seed staff accounts (idempotent per email) ---
        hashed_pw = get_password_hash(STAFF_PASSWORD)
        staff_users = []
        created_count = 0
        for full_name, email, location_name in STAFF_ACCOUNTS:
            target_location = locations_by_name.get(location_name)
            if target_location is None:
                raise RuntimeError(
                    f"Seed misconfiguration: location '{location_name}' not found for staff {email}"
                )
            result = await db.execute(select(User).where(User.email == email))
            existing = result.scalar_one_or_none()
            if existing:
                staff_users.append(existing)
                # Ensure location_id is set even for existing staff
                if existing.location_id != target_location.id:
                    existing.location_id = target_location.id
            else:
                user = User(
                    email=email,
                    hashed_password=hashed_pw,
                    full_name=full_name,
                    role=UserRole.STAFF,
                    location_id=target_location.id,
                )
                db.add(user)
                staff_users.append(user)
                created_count += 1
        await db.flush()
        if created_count:
            print(f"Seeded {created_count} new staff accounts.")
        else:
            print("Staff accounts already exist, skipping.")

        # --- Seed owner account (idempotent) ---
        owner_name, owner_email = OWNER_ACCOUNT
        result = await db.execute(select(User).where(User.email == owner_email))
        if result.scalar_one_or_none():
            print("Owner account already exists, skipping.")
        else:
            owner = User(
                email=owner_email,
                hashed_password=get_password_hash(OWNER_PASSWORD),
                full_name=owner_name,
                role=UserRole.OWNER,
            )
            db.add(owner)
            await db.flush()
            print(f"Seeded owner account: {owner_email}")

        # --- Seed availability (idempotent — skip if user already has slots for that week) ---
        current_monday = _get_current_monday()
        weeks = [current_monday, current_monday + timedelta(weeks=1)]

        availability_count = 0
        for user in staff_users:
            pattern = AVAILABILITY_PATTERNS.get(user.email, [])
            if not pattern:
                continue
            for week_start in weeks:
                # Check if availability already exists for this user+week
                result = await db.execute(
                    select(StaffAvailability).where(
                        StaffAvailability.user_id == user.id,
                        StaffAvailability.week_start_date == week_start,
                    ).limit(1)
                )
                if result.scalar_one_or_none():
                    continue
                for day, start_h, end_h in pattern:
                    avail = StaffAvailability(
                        user_id=user.id,
                        day_of_week=day,
                        start_time=time(start_h, 0),
                        end_time=time(end_h, 0),
                        week_start_date=week_start,
                    )
                    db.add(avail)
                    availability_count += 1
        await db.commit()
        if availability_count:
            print(f"Seeded {availability_count} availability slots across {len(weeks)} weeks.")
        else:
            print("Availability slots already exist, skipping.")

        # --- Seed rewards catalog (idempotent) ---
        result = await db.execute(select(Reward).limit(1))
        if result.scalar_one_or_none():
            print("Rewards already exist, skipping.")
        else:
            products_by_name: dict[str, Product] = {}
            prod_result = await db.execute(select(Product))
            for p in prod_result.scalars().all():
                products_by_name[p.name] = p

            def pids(*names: str) -> list[str]:
                return [str(products_by_name[n].id) for n in names if n in products_by_name]

            REWARDS = [
                # ---- SINGLE offers ----
                {
                    "name": "Espresso gratis",
                    "description": "Un shot de espresso pe casa.",
                    "points_cost": 50,
                    "kind": RewardKind.SINGLE,
                    "product_ids": pids("Espresso"),
                    "sort_order": 1,
                    "image_url": "https://placehold.co/600x400/6F4E37/white?text=Espresso+Free",
                },
                {
                    "name": "Cappuccino gratis",
                    "description": "Cappuccino-ul tau preferat, fara cost.",
                    "points_cost": 80,
                    "kind": RewardKind.SINGLE,
                    "product_ids": pids("Cappuccino"),
                    "sort_order": 2,
                    "image_url": "https://placehold.co/600x400/6F4E37/white?text=Cappuccino+Free",
                },
                {
                    "name": "Latte gratis",
                    "description": "Un latte cremos cadou.",
                    "points_cost": 90,
                    "kind": RewardKind.SINGLE,
                    "product_ids": pids("Latte"),
                    "sort_order": 3,
                    "image_url": "https://placehold.co/600x400/6F4E37/white?text=Latte+Free",
                },
                {
                    "name": "Croissant gratis",
                    "description": "Un croissant fraged, perfect cu cafeaua ta.",
                    "points_cost": 70,
                    "kind": RewardKind.SINGLE,
                    "product_ids": pids("Croissant"),
                    "sort_order": 4,
                    "image_url": "https://placehold.co/600x400/D4A574/white?text=Croissant+Free",
                },
                {
                    "name": "Muffin gratis",
                    "description": "Muffin cu ciocolata, ca rasplata.",
                    "points_cost": 60,
                    "kind": RewardKind.SINGLE,
                    "product_ids": pids("Chocolate Muffin"),
                    "sort_order": 5,
                    "image_url": "https://placehold.co/600x400/D4A574/white?text=Muffin+Free",
                },
                {
                    "name": "Cold Brew gratis",
                    "description": "Cold Brew racoritor pentru zilele caniculare.",
                    "points_cost": 80,
                    "kind": RewardKind.SINGLE,
                    "product_ids": pids("Cold Brew"),
                    "sort_order": 6,
                    "image_url": "https://placehold.co/600x400/6F4E37/white?text=Cold+Brew+Free",
                },
                # ---- BUNDLE offers ----
                {
                    "name": "Combo Dimineata",
                    "description": "Cappuccino + Croissant pentru un start perfect.",
                    "points_cost": 220,
                    "kind": RewardKind.BUNDLE,
                    "product_ids": pids("Cappuccino", "Croissant"),
                    "sort_order": 10,
                    "image_url": "https://placehold.co/600x400/6F4E37/white?text=Morning+Combo",
                },
                {
                    "name": "Combo Energie",
                    "description": "Flat White + Banana Bread, fuel pentru deadline.",
                    "points_cost": 250,
                    "kind": RewardKind.BUNDLE,
                    "product_ids": pids("Flat White", "Banana Bread"),
                    "sort_order": 11,
                    "image_url": "https://placehold.co/600x400/6F4E37/white?text=Energy+Combo",
                },
                {
                    "name": "Combo Weekend",
                    "description": "Mocha + Cinnamon Roll pentru rasfat de weekend.",
                    "points_cost": 320,
                    "kind": RewardKind.BUNDLE,
                    "product_ids": pids("Mocha", "Cinnamon Roll"),
                    "sort_order": 12,
                    "image_url": "https://placehold.co/600x400/6F4E37/white?text=Weekend+Combo",
                },
                {
                    "name": "Combo Familie",
                    "description": "Doua latte + doua croissant pentru voi doi.",
                    "points_cost": 480,
                    "kind": RewardKind.BUNDLE,
                    "product_ids": pids("Latte", "Latte", "Croissant", "Croissant"),
                    "sort_order": 13,
                    "image_url": "https://placehold.co/600x400/6F4E37/white?text=Family+Combo",
                },
            ]

            added = 0
            for data in REWARDS:
                if not data["product_ids"]:
                    # Skip if the products aren't seeded yet (defensive).
                    continue
                reward = Reward(**data)
                db.add(reward)
                added += 1
            await db.commit()
            print(f"Seeded {added} rewards.")


if __name__ == "__main__":
    asyncio.run(seed())
