import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.product import Product
from app.schemas.product import ProductCreate, ProductUpdate


class MenuService:
    @staticmethod
    async def list_products(
        db: AsyncSession,
        category: str | None = None,
        include_unavailable: bool = False,
    ) -> list[Product]:
        stmt = select(Product)
        if not include_unavailable:
            stmt = stmt.where(Product.is_available == True)
        if category:
            stmt = stmt.where(Product.category == category)
        stmt = stmt.order_by(Product.name)
        result = await db.execute(stmt)
        return list(result.scalars().all())

    @staticmethod
    async def get_product(db: AsyncSession, product_id: uuid.UUID) -> Product | None:
        result = await db.execute(select(Product).where(Product.id == product_id))
        return result.scalar_one_or_none()

    @staticmethod
    async def create_product(db: AsyncSession, data: ProductCreate) -> Product:
        product = Product(**data.model_dump())
        db.add(product)
        await db.commit()
        await db.refresh(product)
        return product

    @staticmethod
    async def update_product(db: AsyncSession, product_id: uuid.UUID, data: ProductUpdate) -> Product | None:
        product = await MenuService.get_product(db, product_id)
        if not product:
            return None
        for field, value in data.model_dump(exclude_unset=True).items():
            setattr(product, field, value)
        await db.commit()
        await db.refresh(product)
        return product

    @staticmethod
    async def delete_product(db: AsyncSession, product_id: uuid.UUID) -> bool:
        product = await MenuService.get_product(db, product_id)
        if not product:
            return False
        product.is_available = False
        await db.commit()
        return True
