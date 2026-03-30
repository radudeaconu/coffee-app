import uuid


async def test_create_order(customer_client, sample_product, sample_location):
    resp = await customer_client.post("/api/v1/orders/", json={
        "location_id": str(sample_location.id),
        "items": [{"product_id": str(sample_product.id), "quantity": 2}],
    })
    assert resp.status_code == 201
    data = resp.json()
    assert data["status"] == "pending"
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
