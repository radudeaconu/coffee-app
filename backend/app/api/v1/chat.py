"""Chat endpoint — conversational barista AI."""

from fastapi import APIRouter

from app.agents.chatbot_agent import ChatbotAgent
from app.api.deps import CurrentUser, DbSession
from app.schemas.chat import ChatRequest, ChatResponse

router = APIRouter()


@router.post("/", response_model=ChatResponse)
async def chat(data: ChatRequest, current_user: CurrentUser, db: DbSession):
    agent = ChatbotAgent(db=db, user_name=current_user.full_name)
    return await agent.chat(
        user_id=current_user.id,
        message=data.message,
        user_latitude=data.user_latitude,
        user_longitude=data.user_longitude,
    )
