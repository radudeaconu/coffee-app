from sqlalchemy.ext.asyncio import AsyncSession


class MenuService:
    @staticmethod
    async def list_products(db: AsyncSession, category: str | None = None) -> list[dict]:
        # TODO: Query products, optionally filtered by category
        return []

    @staticmethod
    async def get_product(db: AsyncSession, product_id: str) -> dict | None:
        # TODO: Fetch single product
        return None

    @staticmethod
    async def create_product(db: AsyncSession, data: dict) -> dict:
        # TODO: Create product record
        return {"product_id": "placeholder"}

    @staticmethod
    async def update_product(db: AsyncSession, product_id: str, data: dict) -> dict | None:
        # TODO: Update product record
        return None

    @staticmethod
    async def delete_product(db: AsyncSession, product_id: str) -> bool:
        # TODO: Soft delete product (set is_available=False)
        return False
