import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.schemas.reward import RewardProduct


class SentOfferResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    offer_type: str
    message_text: str
    discount_percent: int | None = None
    product: RewardProduct | None = None
    sent_at: datetime
    expires_at: datetime | None = None
