"""Thin wrapper around the Stripe SDK.

Keeps Stripe-specific details out of order_service and the API layer so that:
  - test code can monkeypatch a single module
  - if we ever swap providers (Netopia, Adyen), only this file changes

All amounts here are in *bani* (1 RON = 100 bani), matching Stripe's smallest-unit
integer contract.
"""
from __future__ import annotations

from decimal import Decimal
from typing import Any

import stripe

from app.core.config import settings


class PaymentError(Exception):
    """Internal exception wrapping stripe.StripeError."""


def _api_key() -> str:
    if not settings.STRIPE_SECRET_KEY:
        raise PaymentError("STRIPE_SECRET_KEY is not configured")
    return settings.STRIPE_SECRET_KEY


def to_bani(amount: Decimal) -> int:
    """Convert a Decimal RON amount to integer bani (Stripe's smallest unit)."""
    return int((amount * 100).quantize(Decimal("1")))


class PaymentService:
    @staticmethod
    def create_payment_intent(amount: Decimal, metadata: dict[str, str]) -> dict[str, Any]:
        """Create a Stripe PaymentIntent. Returns {'id', 'client_secret'}."""
        try:
            intent = stripe.PaymentIntent.create(
                api_key=_api_key(),
                amount=to_bani(amount),
                currency=settings.STRIPE_CURRENCY,
                automatic_payment_methods={"enabled": True},
                metadata=metadata,
            )
        except stripe.StripeError as exc:
            raise PaymentError(f"Stripe PaymentIntent creation failed: {exc}") from exc
        return {"id": intent.id, "client_secret": intent.client_secret}

    @staticmethod
    def construct_event(payload: bytes, sig_header: str) -> stripe.Event:
        """Verify the Stripe-Signature header and return the typed event."""
        if not settings.STRIPE_WEBHOOK_SECRET:
            raise PaymentError("STRIPE_WEBHOOK_SECRET is not configured")
        try:
            return stripe.Webhook.construct_event(
                payload=payload,
                sig_header=sig_header,
                secret=settings.STRIPE_WEBHOOK_SECRET,
            )
        except (ValueError, stripe.SignatureVerificationError) as exc:
            raise PaymentError(f"Webhook signature verification failed: {exc}") from exc

    @staticmethod
    def refund(payment_intent_id: str, amount: Decimal | None = None) -> dict[str, Any]:
        """Issue a refund. If amount is None, refunds the full charge."""
        kwargs: dict[str, Any] = {
            "api_key": _api_key(),
            "payment_intent": payment_intent_id,
        }
        if amount is not None:
            kwargs["amount"] = to_bani(amount)
        try:
            refund = stripe.Refund.create(**kwargs)
        except stripe.StripeError as exc:
            raise PaymentError(f"Stripe refund failed: {exc}") from exc
        return {"id": refund.id, "status": refund.status}
