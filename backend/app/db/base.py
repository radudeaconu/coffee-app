from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    pass


# Import all models so Alembic autogenerate can detect them
from app.models.location import Location  # noqa: E402, F401
from app.models.order import Order, OrderItem  # noqa: E402, F401
from app.models.product import Product  # noqa: E402, F401
from app.models.user import User  # noqa: E402, F401
