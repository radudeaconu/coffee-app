import uuid
from typing import Any, Optional, Union

from pydantic import BaseModel, Field, field_validator


class ProductInfo(BaseModel):
    id: str
    name: str
    price: Union[str, float, int]
    category: str
    image_url: Optional[str] = None


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1)
    user_latitude: float | None = None
    user_longitude: float | None = None


class PaymentRequired(BaseModel):
    """Sent when a chatbot-placed order needs a Stripe charge.

    The mobile chatbot uses ``client_secret`` to launch the PaymentSheet
    inline — the user pays without leaving the conversation.
    """

    order_id: str
    client_secret: str
    amount: str


class ChatResponse(BaseModel):
    conversation_id: str
    message: str
    suggested_replies: Optional[list[str]] = None
    products: Optional[list[ProductInfo]] = None
    order_created: Optional[dict] = None
    payment_required: Optional[PaymentRequired] = None

    @field_validator("conversation_id", mode="before")
    @classmethod
    def coerce_conversation_id(cls, v: Any) -> str:
        return str(v)
