"""Seed the database with sample locations and products."""

import asyncio

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import async_session_factory
from app.models.location import Location
from app.models.product import Product

LOCATIONS = [
    {
        "name": "Downtown Roastery",
        "address": "123 Main Street, Downtown",
        "latitude": 44.4268,
        "longitude": 26.1025,
        "opening_hours": {"mon-fri": "07:00-21:00", "sat-sun": "08:00-22:00"},
    },
    {
        "name": "University Cafe",
        "address": "45 Campus Drive, University District",
        "latitude": 44.4355,
        "longitude": 26.0995,
        "opening_hours": {"mon-fri": "06:30-22:00", "sat-sun": "08:00-20:00"},
    },
    {
        "name": "Park Side Brew",
        "address": "78 Green Park Avenue",
        "latitude": 44.4190,
        "longitude": 26.0910,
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


async def seed():
    async with async_session_factory() as db:
        # Check if already seeded
        result = await db.execute(select(Product).limit(1))
        if result.scalar_one_or_none():
            print("Database already seeded, skipping.")
            return

        # Seed locations
        locations = []
        for loc_data in LOCATIONS:
            loc = Location(**loc_data)
            db.add(loc)
            locations.append(loc)
        await db.flush()
        print(f"Seeded {len(locations)} locations.")

        # Seed products (assign to first location by default)
        for prod_data in PRODUCTS:
            prod_data["location_id"] = locations[0].id
            product = Product(**prod_data)
            db.add(product)
        await db.commit()
        print(f"Seeded {len(PRODUCTS)} products.")


if __name__ == "__main__":
    asyncio.run(seed())
