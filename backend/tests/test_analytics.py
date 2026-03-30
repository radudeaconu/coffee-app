async def test_revenue_empty_db(staff_client):
    resp = await staff_client.get("/api/v1/analytics/revenue")
    assert resp.status_code == 200
    data = resp.json()
    assert "total_revenue" in data


async def test_revenue_forbidden_for_customer(customer_client):
    resp = await customer_client.get("/api/v1/analytics/revenue")
    assert resp.status_code == 403


async def test_popular_items_empty(staff_client):
    resp = await staff_client.get("/api/v1/analytics/popular-items")
    assert resp.status_code == 200
    assert resp.json() == []


async def test_order_volume_empty(staff_client):
    resp = await staff_client.get("/api/v1/analytics/order-volume")
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_orders"] == 0
