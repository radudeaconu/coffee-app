import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_password_hash, verify_password
from app.models.user import User
from app.schemas.user import UserCreate, StaffCreate, UserUpdate


class UserService:
    @staticmethod
    async def register(db: AsyncSession, data: UserCreate) -> User | None:
        result = await db.execute(select(User).where(User.email == data.email))
        if result.scalar_one_or_none():
            return None  # email already exists

        user = User(
            email=data.email,
            hashed_password=get_password_hash(data.password),
            full_name=data.full_name,
        )
        db.add(user)
        await db.commit()
        await db.refresh(user)
        return user

    @staticmethod
    async def authenticate(db: AsyncSession, email: str, password: str) -> User | None:
        result = await db.execute(select(User).where(User.email == email))
        user = result.scalar_one_or_none()
        if not user or not verify_password(password, user.hashed_password):
            return None
        return user

    @staticmethod
    async def get_by_id(db: AsyncSession, user_id: uuid.UUID) -> User | None:
        result = await db.execute(select(User).where(User.id == user_id))
        return result.scalar_one_or_none()

    @staticmethod
    async def update_profile(db: AsyncSession, user_id: uuid.UUID, data: UserUpdate) -> User | None:
        user = await UserService.get_by_id(db, user_id)
        if not user:
            return None
        for field, value in data.model_dump(exclude_unset=True).items():
            setattr(user, field, value)
        await db.commit()
        await db.refresh(user)
        return user

    @staticmethod
    async def list_staff(db: AsyncSession) -> list[User]:
        result = await db.execute(
            select(User).where(User.role.in_(["staff", "owner"])).order_by(User.full_name)
        )
        return list(result.scalars().all())

    @staticmethod
    async def create_staff(db: AsyncSession, data: StaffCreate) -> User | None:
        result = await db.execute(select(User).where(User.email == data.email))
        if result.scalar_one_or_none():
            return None
        user = User(
            email=data.email,
            hashed_password=get_password_hash(data.password),
            full_name=data.full_name,
            role=data.role,
        )
        db.add(user)
        await db.commit()
        await db.refresh(user)
        return user

    @staticmethod
    async def assign_location(db: AsyncSession, user_id: uuid.UUID, location_id: uuid.UUID) -> User | None:
        user = await UserService.get_by_id(db, user_id)
        if not user:
            return None
        user.location_id = location_id
        await db.commit()
        await db.refresh(user)
        return user

    @staticmethod
    async def update_role(db: AsyncSession, user_id: uuid.UUID, role: str) -> User | None:
        user = await UserService.get_by_id(db, user_id)
        if not user:
            return None
        user.role = role
        await db.commit()
        await db.refresh(user)
        return user
