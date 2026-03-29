from fastapi import APIRouter

from app.api.deps import DbSession

router = APIRouter()


@router.get("/")
async def list_products(db: DbSession, category: str | None = None):
    return {"products": [], "category": category}


@router.get("/{product_id}")
async def get_product(product_id: str, db: DbSession):
    return {"product_id": product_id, "name": "placeholder"}


@router.post("/")
async def create_product(db: DbSession):
    return {"message": "Product created", "product_id": "placeholder"}


@router.put("/{product_id}")
async def update_product(product_id: str, db: DbSession):
    return {"message": "Product updated", "product_id": product_id}


@router.delete("/{product_id}")
async def delete_product(product_id: str, db: DbSession):
    return {"message": "Product deleted", "product_id": product_id}
