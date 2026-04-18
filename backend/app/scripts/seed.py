"""Seed the database with sample locations, products, and staff accounts."""

import asyncio
from datetime import date, time, timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_password_hash
from app.db.session import async_session_factory
from app.models.location import Location
from app.models.product import Product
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

# Staff accounts distributed across 5 locations
# Each tuple: (full_name, email, location_index)
STAFF_ACCOUNTS = [
    # 5 to go Universitate (3 staff)
    ("Ana Popescu", "ana.popescu@coffee.ro", 0),
    ("Mihai Radu", "mihai.radu@coffee.ro", 0),
    ("Elena Dinu", "elena.dinu@coffee.ro", 0),
    # 5 to go Victoriei (2 staff)
    ("Vlad Tudor", "vlad.tudor@coffee.ro", 1),
    ("Ioana Marin", "ioana.marin@coffee.ro", 1),
    # 5 to go Unirii (2 staff)
    ("Andrei Popa", "andrei.popa@coffee.ro", 2),
    ("Sofia Lungu", "sofia.lungu@coffee.ro", 2),
    # 5 to go Romana (2 staff)
    ("Cristina Balan", "cristina.balan@coffee.ro", 3),
    ("Dan Gheorghe", "dan.gheorghe@coffee.ro", 3),
    # 5 to go Floreasca (1 staff)
    ("Maria Stancu", "maria.stancu@coffee.ro", 4),
]

# Availability patterns: list of (day_of_week, start_hour, end_hour) per staff index
# Varied patterns to make scheduling interesting
AVAILABILITY_PATTERNS = [
    # Ana - full time Mon-Fri mornings
    [(0, 7, 15), (1, 7, 15), (2, 7, 15), (3, 7, 15), (4, 7, 15)],
    # Mihai - afternoons + weekends
    [(0, 12, 21), (1, 12, 21), (2, 12, 21), (5, 8, 22), (6, 8, 22)],
    # Elena - part time Mon/Wed/Fri
    [(0, 9, 17), (2, 9, 17), (4, 9, 17)],
    # Vlad - evenings + Sat
    [(1, 15, 21), (3, 15, 21), (4, 15, 21), (5, 10, 22)],
    # Ioana - full time Mon-Fri
    [(0, 7, 16), (1, 7, 16), (2, 7, 16), (3, 7, 16), (4, 7, 16)],
    # Andrei - afternoons Mon-Thu + weekend
    [(0, 13, 22), (1, 13, 22), (2, 13, 22), (3, 13, 22), (5, 8, 20), (6, 8, 20)],
    # Sofia - mornings Mon-Wed + Sat
    [(0, 7, 14), (1, 7, 14), (2, 7, 14), (5, 9, 18)],
    # Cristina - full time Mon-Fri
    [(0, 7, 16), (1, 7, 16), (2, 7, 16), (3, 7, 16), (4, 7, 16)],
    # Dan - afternoons + weekends
    [(1, 12, 20), (3, 12, 20), (4, 12, 20), (5, 9, 18), (6, 9, 18)],
    # Maria - mornings Tue-Sat
    [(1, 8, 15), (2, 8, 15), (3, 8, 15), (4, 8, 15), (5, 9, 18)],
]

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
            result = await db.execute(select(Location).order_by(Location.name))
            locations = list(result.scalars().all())
        else:
            locations = []
            for loc_data in LOCATIONS:
                loc = Location(**loc_data)
                db.add(loc)
                locations.append(loc)
            await db.flush()
            print(f"Seeded {len(locations)} locations.")

        # --- Seed products (idempotent) ---
        result = await db.execute(select(Product).limit(1))
        if result.scalar_one_or_none():
            print("Products already exist, skipping.")
        else:
            for prod_data in PRODUCTS:
                prod_data["location_id"] = locations[0].id
                product = Product(**prod_data)
                db.add(product)
            await db.flush()
            print(f"Seeded {len(PRODUCTS)} products.")

        # --- Seed staff accounts (idempotent per email) ---
        hashed_pw = get_password_hash(STAFF_PASSWORD)
        staff_users = []
        created_count = 0
        for full_name, email, loc_idx in STAFF_ACCOUNTS:
            result = await db.execute(select(User).where(User.email == email))
            existing = result.scalar_one_or_none()
            if existing:
                staff_users.append(existing)
                # Ensure location_id is set even for existing staff
                if existing.location_id != locations[loc_idx].id:
                    existing.location_id = locations[loc_idx].id
            else:
                user = User(
                    email=email,
                    hashed_password=hashed_pw,
                    full_name=full_name,
                    role=UserRole.STAFF,
                    location_id=locations[loc_idx].id,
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
        for i, user in enumerate(staff_users):
            pattern = AVAILABILITY_PATTERNS[i]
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


if __name__ == "__main__":
    asyncio.run(seed())
