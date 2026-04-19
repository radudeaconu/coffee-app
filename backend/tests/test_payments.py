"""Tests for Stripe integration: order creation branching, webhook, refund."""
import json
import uuid
from decimal import Decimal
from unittest.mock import MagicMock

import pytest
from sqlalchemy import select

from app.models.order import Order, OrderStatus, PaymentStatus
from app.models.user import User
from tests.conftest import _auth_headers


async def _post_webhook(client, event: dict, *, valid_sig: bool = True, monkeypatch):
    """Helper that patches Stripe signature verification and POSTs the webhook."""
    from app.services import payment_service as ps

    if valid_sig:
        monkeypatch.setattr(
            ps.PaymentService,
            "construct_event",
            staticmethod(lambda payload, sig_header: event),
        )
    else:
        def _raise(payload, sig_header):
            raise ps.PaymentError("bad signature")
        monkeypatch.setattr(ps.PaymentService, "construct_event", staticmethod(_raise))

    return await client.post(
        "/api/v1/payments/webhook",
        content=json.dumps(event).encode(),
        headers={"stripe-signature": "t=0,v1=fake"},
    )


async def test_create_order_with_zero_credit_requires_payment(
    customer_client, sample_product, sample_location
):
    resp = await customer_client.post("/api/v1/orders/", json={
        "location_id": str(sample_location.id),
        "items": [{"product_id": str(sample_product.id), "quantity": 1}],
    })
    assert resp.status_code == 201
    data = resp.json()
    assert data["payment_required"] is True
    assert data["client_secret"] is not None
    assert data["status"] == "awaiting_payment"
    assert data["payment_status"] == "pending"
    assert float(data["credit_applied"]) == 0.0


async def test_create_order_credit_covers_total_skips_payment(
    client, db_session, customer_user, sample_product, sample_location
):
    # Grant credit that covers the 4.50 order.
    customer_user.credit_balance = Decimal("10.00")
    db_session.add(customer_user)
    await db_session.commit()

    resp = await client.post(
        "/api/v1/orders/",
        json={
            "location_id": str(sample_location.id),
            "items": [{"product_id": str(sample_product.id), "quantity": 1}],
        },
        headers=_auth_headers(customer_user),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["payment_required"] is False
    assert data["client_secret"] is None
    assert data["status"] == "pending"
    assert data["payment_status"] == "paid"
    assert float(data["credit_applied"]) == 4.50
    assert float(data["total_amount"]) == 0.00

    # Credit should have been debited.
    await db_session.refresh(customer_user)
    assert customer_user.credit_balance == Decimal("5.50")


async def test_create_order_partial_credit_charges_remainder(
    client, db_session, customer_user, sample_product, sample_location
):
    customer_user.credit_balance = Decimal("2.00")
    db_session.add(customer_user)
    await db_session.commit()

    resp = await client.post(
        "/api/v1/orders/",
        json={
            "location_id": str(sample_location.id),
            "items": [{"product_id": str(sample_product.id), "quantity": 1}],
        },
        headers=_auth_headers(customer_user),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["payment_required"] is True
    assert float(data["credit_applied"]) == 2.00
    assert float(data["total_amount"]) == 2.50  # 4.50 - 2.00
    assert data["status"] == "awaiting_payment"

    await db_session.refresh(customer_user)
    assert customer_user.credit_balance == Decimal("0.00")


async def test_webhook_success_marks_order_paid(
    client, db_session, customer_user, sample_product, sample_location, monkeypatch
):
    create_resp = await client.post(
        "/api/v1/orders/",
        json={
            "location_id": str(sample_location.id),
            "items": [{"product_id": str(sample_product.id), "quantity": 1}],
        },
        headers=_auth_headers(customer_user),
    )
    order_id = create_resp.json()["id"]
    intent_id = create_resp.json()["payment_intent_id"]
    assert intent_id is not None

    event = {
        "type": "payment_intent.succeeded",
        "data": {"object": {"id": intent_id}},
    }
    resp = await _post_webhook(client, event, monkeypatch=monkeypatch)
    assert resp.status_code == 200

    result = await db_session.execute(select(Order).where(Order.id == uuid.UUID(order_id)))
    order = result.scalar_one()
    assert order.status == OrderStatus.PENDING
    assert order.payment_status == PaymentStatus.PAID
    assert order.amount_paid == order.total_amount


async def test_webhook_success_is_idempotent(
    client, db_session, customer_user, sample_product, sample_location, monkeypatch
):
    create_resp = await client.post(
        "/api/v1/orders/",
        json={
            "location_id": str(sample_location.id),
            "items": [{"product_id": str(sample_product.id), "quantity": 1}],
        },
        headers=_auth_headers(customer_user),
    )
    intent_id = create_resp.json()["payment_intent_id"]

    event = {"type": "payment_intent.succeeded", "data": {"object": {"id": intent_id}}}
    # Fire twice.
    r1 = await _post_webhook(client, event, monkeypatch=monkeypatch)
    r2 = await _post_webhook(client, event, monkeypatch=monkeypatch)
    assert r1.status_code == 200
    assert r2.status_code == 200
    assert r2.json().get("idempotent") is True


async def test_webhook_failure_cancels_and_restores_credit(
    client, db_session, customer_user, sample_product, sample_location, monkeypatch
):
    # Give customer some credit so we can verify restoration.
    customer_user.credit_balance = Decimal("2.00")
    db_session.add(customer_user)
    await db_session.commit()

    create_resp = await client.post(
        "/api/v1/orders/",
        json={
            "location_id": str(sample_location.id),
            "items": [{"product_id": str(sample_product.id), "quantity": 1}],
        },
        headers=_auth_headers(customer_user),
    )
    order_id = create_resp.json()["id"]
    intent_id = create_resp.json()["payment_intent_id"]

    # Credit was debited at order creation.
    await db_session.refresh(customer_user)
    assert customer_user.credit_balance == Decimal("0.00")

    event = {
        "type": "payment_intent.payment_failed",
        "data": {"object": {"id": intent_id}},
    }
    resp = await _post_webhook(client, event, monkeypatch=monkeypatch)
    assert resp.status_code == 200

    result = await db_session.execute(select(Order).where(Order.id == uuid.UUID(order_id)))
    order = result.scalar_one()
    assert order.status == OrderStatus.CANCELLED
    assert order.payment_status == PaymentStatus.FAILED

    # Credit restored.
    await db_session.refresh(customer_user)
    assert customer_user.credit_balance == Decimal("2.00")


async def test_webhook_bad_signature_rejected(client, monkeypatch):
    event = {"type": "payment_intent.succeeded", "data": {"object": {"id": "pi_xxx"}}}
    resp = await _post_webhook(client, event, valid_sig=False, monkeypatch=monkeypatch)
    assert resp.status_code == 400


async def test_webhook_unknown_intent_acknowledged(client, monkeypatch):
    event = {
        "type": "payment_intent.succeeded",
        "data": {"object": {"id": "pi_completely_unknown"}},
    }
    resp = await _post_webhook(client, event, monkeypatch=monkeypatch)
    # We ack unknown intents with 200 so Stripe doesn't retry forever.
    assert resp.status_code == 200


async def test_refund_as_owner_restores_credit_and_marks_refunded(
    client, db_session, customer_user, owner_user, sample_product, sample_location, monkeypatch
):
    # Create paid order with some credit applied.
    customer_user.credit_balance = Decimal("2.00")
    db_session.add(customer_user)
    await db_session.commit()

    create_resp = await client.post(
        "/api/v1/orders/",
        json={
            "location_id": str(sample_location.id),
            "items": [{"product_id": str(sample_product.id), "quantity": 1}],
        },
        headers=_auth_headers(customer_user),
    )
    order_id = create_resp.json()["id"]
    intent_id = create_resp.json()["payment_intent_id"]

    # Simulate successful payment.
    event = {"type": "payment_intent.succeeded", "data": {"object": {"id": intent_id}}}
    await _post_webhook(client, event, monkeypatch=monkeypatch)

    # Before refund, credit is 0 (debited at creation).
    await db_session.refresh(customer_user)
    assert customer_user.credit_balance == Decimal("0.00")

    # Owner refunds.
    resp = await client.post(
        f"/api/v1/payments/refund/{order_id}",
        headers=_auth_headers(owner_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["payment_status"] == "refunded"
    assert data["status"] == "cancelled"

    # Credit portion is restored.
    await db_session.refresh(customer_user)
    assert customer_user.credit_balance == Decimal("2.00")


async def test_refund_as_staff_forbidden(
    client, db_session, customer_user, staff_user, sample_product, sample_location, monkeypatch
):
    create_resp = await client.post(
        "/api/v1/orders/",
        json={
            "location_id": str(sample_location.id),
            "items": [{"product_id": str(sample_product.id), "quantity": 1}],
        },
        headers=_auth_headers(customer_user),
    )
    order_id = create_resp.json()["id"]
    intent_id = create_resp.json()["payment_intent_id"]

    event = {"type": "payment_intent.succeeded", "data": {"object": {"id": intent_id}}}
    await _post_webhook(client, event, monkeypatch=monkeypatch)

    resp = await client.post(
        f"/api/v1/payments/refund/{order_id}",
        headers=_auth_headers(staff_user),
    )
    assert resp.status_code == 403


async def test_refund_unpaid_order_conflict(
    client, db_session, customer_user, owner_user, sample_product, sample_location
):
    create_resp = await client.post(
        "/api/v1/orders/",
        json={
            "location_id": str(sample_location.id),
            "items": [{"product_id": str(sample_product.id), "quantity": 1}],
        },
        headers=_auth_headers(customer_user),
    )
    order_id = create_resp.json()["id"]

    # Order is AWAITING_PAYMENT — refund should be rejected.
    resp = await client.post(
        f"/api/v1/payments/refund/{order_id}",
        headers=_auth_headers(owner_user),
    )
    assert resp.status_code == 409
