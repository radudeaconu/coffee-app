async def test_register_success(client):
    resp = await client.post("/api/v1/users/register", json={
        "email": "new@test.com",
        "password": "password123",
        "full_name": "New User",
    })
    assert resp.status_code == 201
    data = resp.json()
    assert data["email"] == "new@test.com"
    assert data["role"] == "customer"
    assert "id" in data


async def test_register_duplicate_email(client):
    payload = {"email": "dup@test.com", "password": "password123", "full_name": "Dup"}
    await client.post("/api/v1/users/register", json=payload)
    resp = await client.post("/api/v1/users/register", json=payload)
    assert resp.status_code == 409


async def test_register_short_password(client):
    resp = await client.post("/api/v1/users/register", json={
        "email": "short@test.com",
        "password": "abc",
        "full_name": "Short",
    })
    assert resp.status_code == 422


async def test_login_success(client):
    await client.post("/api/v1/users/register", json={
        "email": "login@test.com",
        "password": "password123",
        "full_name": "Login User",
    })
    resp = await client.post("/api/v1/users/login", json={
        "email": "login@test.com",
        "password": "password123",
    })
    assert resp.status_code == 200
    assert "access_token" in resp.json()


async def test_login_wrong_password(client):
    await client.post("/api/v1/users/register", json={
        "email": "wrong@test.com",
        "password": "password123",
        "full_name": "Wrong",
    })
    resp = await client.post("/api/v1/users/login", json={
        "email": "wrong@test.com",
        "password": "badpassword",
    })
    assert resp.status_code == 401


async def test_get_me(customer_client, customer_user):
    resp = await customer_client.get("/api/v1/users/me")
    assert resp.status_code == 200
    assert resp.json()["email"] == customer_user.email


async def test_get_me_unauthenticated(client):
    resp = await client.get("/api/v1/users/me")
    assert resp.status_code in (401, 403)


async def test_update_me(customer_client):
    resp = await customer_client.put("/api/v1/users/me", json={"full_name": "Updated Name"})
    assert resp.status_code == 200
    assert resp.json()["full_name"] == "Updated Name"


async def test_list_staff_as_owner(owner_client):
    resp = await owner_client.get("/api/v1/users/staff")
    assert resp.status_code == 200
    assert isinstance(resp.json(), list)


async def test_list_staff_as_customer_forbidden(customer_client):
    resp = await customer_client.get("/api/v1/users/staff")
    assert resp.status_code == 403


async def test_create_staff_as_owner(owner_client):
    resp = await owner_client.post("/api/v1/users/staff", json={
        "email": "newstaff@test.com",
        "password": "password123",
        "full_name": "New Staff",
        "role": "staff",
    })
    assert resp.status_code == 201
    assert resp.json()["role"] == "staff"


async def test_update_role_as_owner(owner_client, staff_user):
    resp = await owner_client.put(f"/api/v1/users/{staff_user.id}/role", json={"role": "owner"})
    assert resp.status_code == 200
    assert resp.json()["role"] == "owner"


async def test_update_own_role_rejected(owner_client, owner_user):
    resp = await owner_client.put(f"/api/v1/users/{owner_user.id}/role", json={"role": "staff"})
    assert resp.status_code == 400
