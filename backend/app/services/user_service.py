from sqlalchemy.ext.asyncio import AsyncSession


class UserService:
    @staticmethod
    async def register(db: AsyncSession, email: str, password: str, full_name: str) -> dict:
        # TODO: Create user with hashed password
        return {"user_id": "placeholder"}

    @staticmethod
    async def authenticate(db: AsyncSession, email: str, password: str) -> dict | None:
        # TODO: Verify credentials, return user or None
        return None

    @staticmethod
    async def get_by_id(db: AsyncSession, user_id: str) -> dict | None:
        # TODO: Fetch user by ID
        return None

    @staticmethod
    async def update_profile(db: AsyncSession, user_id: str, data: dict) -> dict | None:
        # TODO: Update user profile fields
        return None
