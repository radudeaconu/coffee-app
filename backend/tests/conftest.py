from collections.abc import AsyncGenerator
from decimal import Decimal

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.security import create_access_token, get_password_hash
from app.db.base import Base
from app.models import *  # noqa: F401,F403 — register all models on Base.metadata
from app.models.location import Location
from app.models.product import Product
from app.models.user import User, UserRole

TEST_DATABASE_URL = "sqlite+aiosqlite:///./test.db"

engine_test = create_async_engine(TEST_DATABASE_URL, echo=False)
async_session_test = async_sessionmaker(engine_test, class_=AsyncSession, expire_on_commit=False)


@pytest.fixture(autouse=True)
async def clean_tables():
    async with engine_test.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield
    async with engine_test.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)


@pytest.fixture
async def db_session() -> AsyncGenerator[AsyncSession, None]:
    async with async_session_test() as session:
        yield session


@pytest.fixture
async def client(db_session: AsyncSession) -> AsyncGenerator[AsyncClient, None]:
    from app.db.session import get_db
    from app.main import app

    async def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac
    app.dependency_overrides.clear()


# --- User creation helpers ---

async def _create_user(session: AsyncSession, email: str, role: UserRole, name: str = "Test User") -> User:
    user = User(
        email=email,
        hashed_password=get_password_hash("testpass123"),
        full_name=name,
        role=role,
    )
    session.add(user)
    await session.commit()
    await session.refresh(user)
    return user


def _auth_headers(user: User) -> dict:
    token = create_access_token(data={"sub": str(user.id)})
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
async def customer_user(db_session: AsyncSession) -> User:
    return await _create_user(db_session, "customer@test.com", UserRole.CUSTOMER, "Test Customer")


@pytest.fixture
async def staff_user(db_session: AsyncSession) -> User:
    return await _create_user(db_session, "staff@test.com", UserRole.STAFF, "Test Staff")


@pytest.fixture
async def owner_user(db_session: AsyncSession) -> User:
    return await _create_user(db_session, "owner@test.com", UserRole.OWNER, "Test Owner")


@pytest.fixture
async def customer_client(client: AsyncClient, customer_user: User) -> AsyncClient:
    client.headers.update(_auth_headers(customer_user))
    return client


@pytest.fixture
async def staff_client(client: AsyncClient, staff_user: User) -> AsyncClient:
    client.headers.update(_auth_headers(staff_user))
    return client


@pytest.fixture
async def owner_client(client: AsyncClient, owner_user: User) -> AsyncClient:
    client.headers.update(_auth_headers(owner_user))
    return client


# --- Seed data helpers ---

@pytest.fixture
async def sample_product(db_session: AsyncSession) -> Product:
    product = Product(name="Latte", price=Decimal("4.50"), category="coffee", is_available=True)
    db_session.add(product)
    await db_session.commit()
    await db_session.refresh(product)
    return product


@pytest.fixture
async def sample_location(db_session: AsyncSession) -> Location:
    location = Location(name="Main Street", address="123 Main St", latitude=0.0, longitude=0.0)
    db_session.add(location)
    await db_session.commit()
    await db_session.refresh(location)
    return location
