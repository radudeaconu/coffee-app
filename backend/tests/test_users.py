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


async def test_get_my_profile_returns_204_when_no_profile(customer_client):
    resp = await customer_client.get("/api/v1/users/me/profile")
    assert resp.status_code == 204


async def test_get_my_profile_returns_profile_after_compute(
    customer_client, customer_user, sample_location, sample_product, db_session
):
    from datetime import datetime, timedelta, timezone

    from app.agents.customer_intelligence import CustomerIntelligenceAgent
    from app.models.order import Order, OrderItem, OrderStatus

    base = datetime.now(timezone.utc) - timedelta(days=10)
    for i in range(3):
        order = Order(
            user_id=customer_user.id,
            location_id=sample_location.id,
            status=OrderStatus.COMPLETED,
            total_amount=sample_product.price,
            created_at=base + timedelta(days=i * 2, hours=8),
        )
        order.items = [
            OrderItem(product_id=sample_product.id, quantity=1, unit_price=sample_product.price)
        ]
        db_session.add(order)
    await db_session.commit()

    await CustomerIntelligenceAgent().compute_profile(db_session, customer_user.id)

    resp = await customer_client.get("/api/v1/users/me/profile")
    assert resp.status_code == 200
    body = resp.json()
    assert body["total_orders"] == 3
    assert body["segment_label"] is not None
    assert len(body["favorite_products"]) >= 1
    assert body["favorite_products"][0]["name"] == sample_product.name


async def test_list_my_offers_empty(customer_client):
    resp = await customer_client.get("/api/v1/users/me/offers")
    assert resp.status_code == 200
    assert resp.json() == []


async def test_list_my_offers_filters_expired_and_redeemed(
    customer_client, customer_user, db_session
):
    from datetime import datetime, timedelta, timezone

    from app.models.customer_profile import OfferType
    from app.models.sent_offer import SentOffer

    now = datetime.now(timezone.utc)
    active = SentOffer(
        user_id=customer_user.id,
        offer_type=OfferType.WELCOME_BACK,
        message_text="Ne-e dor de tine!",
        discount_percent=20,
        sent_at=now - timedelta(days=1),
        expires_at=now + timedelta(days=3),
    )
    expired = SentOffer(
        user_id=customer_user.id,
        offer_type=OfferType.LOYALTY_REWARD,
        message_text="Veche",
        sent_at=now - timedelta(days=10),
        expires_at=now - timedelta(days=1),
    )
    redeemed = SentOffer(
        user_id=customer_user.id,
        offer_type=OfferType.UPSELL,
        message_text="Folosita",
        sent_at=now - timedelta(days=5),
        expires_at=now + timedelta(days=5),
        redeemed_at=now - timedelta(days=2),
    )
    db_session.add_all([active, expired, redeemed])
    await db_session.commit()

    resp = await customer_client.get("/api/v1/users/me/offers")
    assert resp.status_code == 200
    body = resp.json()
    assert len(body) == 1
    assert body[0]["offer_type"] == "welcome_back"
    assert body[0]["discount_percent"] == 20


async def test_list_my_offers_type_filter(customer_client, customer_user, db_session):
    from datetime import datetime, timedelta, timezone

    from app.models.customer_profile import OfferType
    from app.models.sent_offer import SentOffer

    now = datetime.now(timezone.utc)
    welcome = SentOffer(
        user_id=customer_user.id,
        offer_type=OfferType.WELCOME_BACK,
        message_text="Reactivare",
        sent_at=now,
        expires_at=now + timedelta(days=3),
    )
    loyalty = SentOffer(
        user_id=customer_user.id,
        offer_type=OfferType.LOYALTY_REWARD,
        message_text="Loial",
        sent_at=now,
        expires_at=now + timedelta(days=3),
    )
    db_session.add_all([welcome, loyalty])
    await db_session.commit()

    resp = await customer_client.get(
        "/api/v1/users/me/offers", params={"offer_type": "welcome_back"}
    )
    assert resp.status_code == 200
    body = resp.json()
    assert len(body) == 1
    assert body[0]["offer_type"] == "welcome_back"
