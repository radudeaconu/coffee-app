import uuid
from decimal import Decimal

from tests.conftest import _auth_headers, _mark_paid


async def test_create_order(customer_client, sample_product, sample_location):
    resp = await customer_client.post("/api/v1/orders/", json={
        "location_id": str(sample_location.id),
        "items": [{"product_id": str(sample_product.id), "quantity": 2}],
    })
    assert resp.status_code == 201
    data = resp.json()
    # Customer has no credit, so a card payment is required and order starts in awaiting_payment.
    assert data["status"] == "awaiting_payment"
    assert data["payment_required"] is True
    assert data["client_secret"] is not None
    assert float(data["total_amount"]) == 9.00  # 4.50 * 2
    assert len(data["items"]) == 1


async def test_create_order_invalid_product(customer_client, sample_location):
    resp = await customer_client.post("/api/v1/orders/", json={
        "location_id": str(sample_location.id),
        "items": [{"product_id": str(uuid.uuid4()), "quantity": 1}],
    })
    assert resp.status_code == 400


async def test_create_order_unauthenticated(client, sample_product, sample_location):
    resp = await client.post("/api/v1/orders/", json={
        "location_id": str(sample_location.id),
        "items": [{"product_id": str(sample_product.id), "quantity": 1}],
    })
    assert resp.status_code in (401, 403)


async def test_list_orders_customer_sees_own(customer_client, sample_product, sample_location):
    await customer_client.post("/api/v1/orders/", json={
        "location_id": str(sample_location.id),
        "items": [{"product_id": str(sample_product.id), "quantity": 1}],
    })
    resp = await customer_client.get("/api/v1/orders/")
    assert resp.status_code == 200
    assert len(resp.json()) == 1


async def test_list_orders_staff_sees_all(client, customer_user, staff_user, sample_product, sample_location):
    from tests.conftest import _auth_headers

    # Customer creates an order
    await client.post(
        "/api/v1/orders/",
        json={
            "location_id": str(sample_location.id),
            "items": [{"product_id": str(sample_product.id), "quantity": 1}],
        },
        headers=_auth_headers(customer_user),
    )
    # Staff should see it
    resp = await client.get("/api/v1/orders/", headers=_auth_headers(staff_user))
    assert resp.status_code == 200
    assert len(resp.json()) >= 1


async def test_get_order_by_id(customer_client, sample_product, sample_location):
    create_resp = await customer_client.post("/api/v1/orders/", json={
        "location_id": str(sample_location.id),
        "items": [{"product_id": str(sample_product.id), "quantity": 1}],
    })
    order_id = create_resp.json()["id"]

    resp = await customer_client.get(f"/api/v1/orders/{order_id}")
    assert resp.status_code == 200
    assert resp.json()["id"] == order_id


async def test_update_order_status_as_staff(client, customer_user, staff_user, sample_product, sample_location):
    from tests.conftest import _auth_headers

    # Create order as customer
    create_resp = await client.post(
        "/api/v1/orders/",
        json={
            "location_id": str(sample_location.id),
            "items": [{"product_id": str(sample_product.id), "quantity": 1}],
        },
        headers=_auth_headers(customer_user),
    )
    order_id = create_resp.json()["id"]

    # Update status as staff
    resp = await client.patch(
        f"/api/v1/orders/{order_id}/status",
        json={"status": "preparing"},
        headers=_auth_headers(staff_user),
    )
    assert resp.status_code == 200
    assert resp.json()["status"] == "preparing"


async def test_update_order_status_as_customer_forbidden(customer_client, sample_product, sample_location):
    create_resp = await customer_client.post("/api/v1/orders/", json={
        "location_id": str(sample_location.id),
        "items": [{"product_id": str(sample_product.id), "quantity": 1}],
    })
    order_id = create_resp.json()["id"]

    resp = await customer_client.patch(f"/api/v1/orders/{order_id}/status", json={"status": "preparing"})
    assert resp.status_code == 403


async def test_update_order_items_and_pickup(customer_client, db_session, sample_product, sample_location):
    """Modify items and pickup_time of a pending order."""
    from app.models.product import Product

    # Create a second product
    product2 = Product(name="Espresso", price=Decimal("3.00"), category="coffee", is_available=True)
    db_session.add(product2)
    await db_session.commit()
    await db_session.refresh(product2)

    # Create order with original product
    create_resp = await customer_client.post("/api/v1/orders/", json={
        "location_id": str(sample_location.id),
        "items": [{"product_id": str(sample_product.id), "quantity": 2}],
    })
    assert create_resp.status_code == 201
    order_id = create_resp.json()["id"]
    assert float(create_resp.json()["total_amount"]) == 9.00
    await _mark_paid(db_session, order_id)

    # Update order items to the cheaper product
    resp = await customer_client.put(f"/api/v1/orders/{order_id}", json={
        "items": [{"product_id": str(product2.id), "quantity": 2}],
        "pickup_time": "2026-04-01T10:00:00Z",
    })
    assert resp.status_code == 200
    data = resp.json()
    assert float(data["total_amount"]) == 6.00
    assert data["pickup_time"] is not None


async def test_update_order_credit_on_lower_total(client, db_session, customer_user, sample_product, sample_location):
    """When total decreases, user receives credit."""
    from app.models.product import Product

    product_cheap = Product(name="Water", price=Decimal("2.00"), category="other", is_available=True)
    db_session.add(product_cheap)
    await db_session.commit()
    await db_session.refresh(product_cheap)

    # Create order: 2x Latte = 9.00
    create_resp = await client.post(
        "/api/v1/orders/",
        json={
            "location_id": str(sample_location.id),
            "items": [{"product_id": str(sample_product.id), "quantity": 2}],
        },
        headers=_auth_headers(customer_user),
    )
    order_id = create_resp.json()["id"]
    await _mark_paid(db_session, order_id)

    # Update to cheaper items: 1x Water = 2.00, diff = -7.00
    resp = await client.put(
        f"/api/v1/orders/{order_id}",
        json={"items": [{"product_id": str(product_cheap.id), "quantity": 1}]},
        headers=_auth_headers(customer_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert float(data["total_amount"]) == 2.00
    assert float(data["credit_added"]) == 7.00

    # Check user's credit_balance via /users/me
    me_resp = await client.get("/api/v1/users/me", headers=_auth_headers(customer_user))
    assert float(me_resp.json()["credit_balance"]) == 7.00


async def test_update_order_not_pending_fails(client, customer_user, staff_user, sample_product, sample_location):
    """Cannot modify an order that is not pending."""
    # Create order
    create_resp = await client.post(
        "/api/v1/orders/",
        json={
            "location_id": str(sample_location.id),
            "items": [{"product_id": str(sample_product.id), "quantity": 1}],
        },
        headers=_auth_headers(customer_user),
    )
    order_id = create_resp.json()["id"]

    # Staff moves to preparing
    await client.patch(
        f"/api/v1/orders/{order_id}/status",
        json={"status": "preparing"},
        headers=_auth_headers(staff_user),
    )

    # Customer tries to modify — should get 409
    resp = await client.put(
        f"/api/v1/orders/{order_id}",
        json={"items": [{"product_id": str(sample_product.id), "quantity": 3}]},
        headers=_auth_headers(customer_user),
    )
    assert resp.status_code == 409


async def test_update_order_not_owner_fails(client, customer_user, db_session, sample_product, sample_location):
    """Another customer cannot modify someone else's order."""
    from app.models.user import User, UserRole
    from app.core.security import get_password_hash

    # Create order as customer
    create_resp = await client.post(
        "/api/v1/orders/",
        json={
            "location_id": str(sample_location.id),
            "items": [{"product_id": str(sample_product.id), "quantity": 1}],
        },
        headers=_auth_headers(customer_user),
    )
    order_id = create_resp.json()["id"]

    # Create another customer
    other_user = User(
        email="other@test.com",
        hashed_password=get_password_hash("testpass123"),
        full_name="Other User",
        role=UserRole.CUSTOMER,
    )
    db_session.add(other_user)
    await db_session.commit()
    await db_session.refresh(other_user)

    # Other customer tries to modify — should get 403
    resp = await client.put(
        f"/api/v1/orders/{order_id}",
        json={"items": [{"product_id": str(sample_product.id), "quantity": 5}]},
        headers=_auth_headers(other_user),
    )
    assert resp.status_code == 403


async def test_notifications_on_all_status_changes(client, customer_user, staff_user, sample_product, sample_location, monkeypatch):
    """Verify notifications are sent on each status change."""
    from unittest.mock import AsyncMock

    mock_notify = AsyncMock(return_value=True)
    monkeypatch.setattr("app.api.v1.orders.NotificationService.notify_user", mock_notify)

    # Create order
    create_resp = await client.post(
        "/api/v1/orders/",
        json={
            "location_id": str(sample_location.id),
            "items": [{"product_id": str(sample_product.id), "quantity": 1}],
        },
        headers=_auth_headers(customer_user),
    )
    order_id = create_resp.json()["id"]

    # Move through statuses
    for status in ["preparing", "ready", "completed"]:
        await client.patch(
            f"/api/v1/orders/{order_id}/status",
            json={"status": status},
            headers=_auth_headers(staff_user),
        )

    assert mock_notify.call_count == 3
