import uuid


async def test_list_products_empty(client):
    resp = await client.get("/api/v1/menu/")
    assert resp.status_code == 200
    assert resp.json() == []


async def test_create_and_list_product(client):
    create_resp = await client.post("/api/v1/menu/", json={
        "name": "Espresso",
        "price": 3.00,
        "category": "coffee",
    })
    assert create_resp.status_code == 201

    list_resp = await client.get("/api/v1/menu/")
    assert len(list_resp.json()) == 1
    assert list_resp.json()[0]["name"] == "Espresso"


async def test_get_product_by_id(client):
    create_resp = await client.post("/api/v1/menu/", json={
        "name": "Mocha",
        "price": 5.00,
        "category": "coffee",
    })
    product_id = create_resp.json()["id"]

    resp = await client.get(f"/api/v1/menu/{product_id}")
    assert resp.status_code == 200
    assert resp.json()["name"] == "Mocha"


async def test_get_product_not_found(client):
    resp = await client.get(f"/api/v1/menu/{uuid.uuid4()}")
    assert resp.status_code == 404


async def test_update_product(client):
    create_resp = await client.post("/api/v1/menu/", json={
        "name": "Latte",
        "price": 4.50,
        "category": "coffee",
    })
    product_id = create_resp.json()["id"]

    resp = await client.put(f"/api/v1/menu/{product_id}", json={"price": 5.00})
    assert resp.status_code == 200
    assert float(resp.json()["price"]) == 5.00


async def test_delete_product_soft_deletes(client):
    create_resp = await client.post("/api/v1/menu/", json={
        "name": "Chai",
        "price": 4.00,
        "category": "tea",
    })
    product_id = create_resp.json()["id"]

    del_resp = await client.delete(f"/api/v1/menu/{product_id}")
    assert del_resp.status_code == 204

    # Soft-deleted: still accessible by ID but hidden from default list
    list_resp = await client.get("/api/v1/menu/")
    assert all(p["id"] != product_id for p in list_resp.json())


async def test_filter_by_category(client):
    await client.post("/api/v1/menu/", json={"name": "Espresso", "price": 3.00, "category": "coffee"})
    await client.post("/api/v1/menu/", json={"name": "Green Tea", "price": 3.50, "category": "tea"})

    resp = await client.get("/api/v1/menu/?category=coffee")
    assert resp.status_code == 200
    products = resp.json()
    assert len(products) == 1
    assert products[0]["category"] == "coffee"
