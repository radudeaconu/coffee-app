import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User


class NotificationService:
    EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"

    @staticmethod
    async def send_push(token: str, title: str, body: str) -> bool:
        try:
            async with httpx.AsyncClient() as client:
                resp = await client.post(
                    NotificationService.EXPO_PUSH_URL,
                    json={
                        "to": token,
                        "title": title,
                        "body": body,
                        "sound": "default",
                    },
                )
                return resp.status_code == 200
        except Exception:
            return False

    @staticmethod
    async def notify_user(db: AsyncSession, user_id, title: str, body: str) -> bool:
        result = await db.execute(select(User).where(User.id == user_id))
        user = result.scalar_one_or_none()
        if not user or not user.push_token:
            return False
        return await NotificationService.send_push(user.push_token, title, body)
