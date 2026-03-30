import uuid


async def test_list_locations_empty(client):
    resp = await client.get("/api/v1/locations/")
    assert resp.status_code == 200
    assert resp.json() == []


async def test_create_location_as_staff(staff_client):
    resp = await staff_client.post("/api/v1/locations/", json={
        "name": "Downtown",
        "address": "456 Oak Ave",
    })
    assert resp.status_code == 201
    assert resp.json()["name"] == "Downtown"


async def test_create_location_as_customer_forbidden(customer_client):
    resp = await customer_client.post("/api/v1/locations/", json={
        "name": "Uptown",
        "address": "789 Elm St",
    })
    assert resp.status_code == 403


async def test_update_location(staff_client):
    create_resp = await staff_client.post("/api/v1/locations/", json={
        "name": "Old Name",
        "address": "123 Main",
    })
    location_id = create_resp.json()["id"]

    resp = await staff_client.put(f"/api/v1/locations/{location_id}", json={"name": "New Name"})
    assert resp.status_code == 200
    assert resp.json()["name"] == "New Name"


async def test_get_location_not_found(client):
    resp = await client.get(f"/api/v1/locations/{uuid.uuid4()}")
    assert resp.status_code == 404
