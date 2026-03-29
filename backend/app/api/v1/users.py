from fastapi import APIRouter

from app.api.deps import DbSession

router = APIRouter()


@router.post("/register")
async def register(db: DbSession):
    return {"message": "User registered", "user_id": "placeholder"}


@router.post("/login")
async def login(db: DbSession):
    return {"access_token": "placeholder", "token_type": "bearer"}


@router.get("/me")
async def get_me(db: DbSession):
    return {"user_id": "placeholder", "email": "user@example.com"}


@router.put("/me")
async def update_me(db: DbSession):
    return {"message": "Profile updated"}
