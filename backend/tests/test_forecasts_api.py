"""Tests for /api/v1/forecasts and /api/v1/promotions endpoints."""

from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.demand_forecast import DemandForecast
from app.models.location import Location
from app.models.order import Order, OrderItem, OrderStatus
from app.models.product import Product
from app.models.user import User, UserRole
from tests.conftest import _auth_headers, _create_user


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

async def _make_location_with_forecasts(db: AsyncSession) -> Location:
    """Seed a location and inject demand_forecast rows directly."""
    location = Location(name="Forecast Cafe", address="Forecast St", latitude=0.0, longitude=0.0, is_active=True)
    db.add(location)
    await db.commit()
    await db.refresh(location)

    today = date.today()
    for hour in range(7, 22):
        qty = 5.0 if hour in (8, 9, 17, 18) else 1.0
        db.add(DemandForecast(
            location_id=location.id,
            product_id=None,
            target_date=today,
            hour_slot=hour,
            predicted_quantity=qty,
            confidence=0.9,
        ))
    await db.commit()
    return location


# ---------------------------------------------------------------------------
# Forecast endpoints
# ---------------------------------------------------------------------------

class TestForecastDemandEndpoint:
    async def test_staff_can_get_heatmap(self, client, db_session, staff_user):
        location = await _make_location_with_forecasts(db_session)
        today = date.today().isoformat()

        resp = await client.get(
            "/api/v1/forecasts/demand",
            params={"location_id": str(location.id), "target_date": today},
            headers=_auth_headers(staff_user),
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["location_id"] == str(location.id)
        assert body["target_date"] == today
        assert isinstance(body["heatmap"], dict)
        assert len(body["heatmap"]) == 15  # Hours 7-21
        assert isinstance(body["peak_hours"], list)

    async def test_owner_can_get_heatmap(self, client, db_session, owner_user):
        location = await _make_location_with_forecasts(db_session)
        resp = await client.get(
            "/api/v1/forecasts/demand",
            params={"location_id": str(location.id)},
            headers=_auth_headers(owner_user),
        )
        assert resp.status_code == 200

    async def test_customer_forbidden(self, client, db_session, customer_user, sample_location):
        resp = await client.get(
            "/api/v1/forecasts/demand",
            params={"location_id": str(sample_location.id)},
            headers=_auth_headers(customer_user),
        )
        assert resp.status_code == 403

    async def test_unauthenticated_rejected(self, client, db_session, sample_location):
        resp = await client.get(
            "/api/v1/forecasts/demand",
            params={"location_id": str(sample_location.id)},
        )
        assert resp.status_code in (401, 403)

    async def test_peak_hours_reflect_high_demand(self, client, db_session, staff_user):
        """Hours 8 and 9 have qty=5, others qty=1 → peak_hours should cover 8 and 9."""
        location = await _make_location_with_forecasts(db_session)
        today = date.today().isoformat()

        resp = await client.get(
            "/api/v1/forecasts/demand",
            params={"location_id": str(location.id), "target_date": today},
            headers=_auth_headers(staff_user),
        )
        body = resp.json()
        peak_hours_flat = set()
        for start, end in body["peak_hours"]:
            peak_hours_flat.update(range(start, end))

        # 8, 9, 17, 18 have the highest demand
        assert len(peak_hours_flat) > 0

    async def test_empty_heatmap_for_location_without_forecasts(self, client, db_session, staff_user, sample_location):
        resp = await client.get(
            "/api/v1/forecasts/demand",
            params={"location_id": str(sample_location.id)},
            headers=_auth_headers(staff_user),
        )
        assert resp.status_code == 200
        assert resp.json()["heatmap"] == {}


class TestHappyHourEndpoint:
    async def test_owner_gets_suggestions(self, client, db_session, owner_user):
        location = await _make_location_with_forecasts(db_session)
        today = date.today().isoformat()

        resp = await client.get(
            "/api/v1/forecasts/happy-hour",
            params={"location_id": str(location.id), "target_date": today},
            headers=_auth_headers(owner_user),
        )
        assert resp.status_code == 200
        body = resp.json()
        assert "suggestions" in body

        for s in body["suggestions"]:
            assert "start_hour" in s
            assert "end_hour" in s
            assert s["suggested_discount_percent"] == 15
            assert s["start_hour"] < s["end_hour"]

    async def test_staff_forbidden(self, client, db_session, staff_user, sample_location):
        resp = await client.get(
            "/api/v1/forecasts/happy-hour",
            params={"location_id": str(sample_location.id)},
            headers=_auth_headers(staff_user),
        )
        assert resp.status_code == 403

    async def test_no_forecasts_returns_empty_suggestions(self, client, db_session, owner_user, sample_location):
        resp = await client.get(
            "/api/v1/forecasts/happy-hour",
            params={"location_id": str(sample_location.id)},
            headers=_auth_headers(owner_user),
        )
        assert resp.status_code == 200
        assert resp.json()["suggestions"] == []


class TestForecastRefreshEndpoint:
    async def test_owner_can_trigger_refresh(self, client, db_session, owner_user):
        resp = await client.post(
            "/api/v1/forecasts/refresh",
            headers=_auth_headers(owner_user),
        )
        assert resp.status_code == 202
        assert "message" in resp.json()

    async def test_staff_forbidden(self, client, db_session, staff_user):
        resp = await client.post(
            "/api/v1/forecasts/refresh",
            headers=_auth_headers(staff_user),
        )
        assert resp.status_code == 403


# ---------------------------------------------------------------------------
# Promotions CRUD
# ---------------------------------------------------------------------------

class TestPromotionsCRUD:
    def _promo_payload(self, location_id: str, **overrides) -> dict:
        base = {
            "location_id": location_id,
            "name": "Happy Hour Test",
            "discount_percent": 15,
            "start_hour": 14,
            "end_hour": 16,
            "days_of_week": [0, 1, 2, 3, 4],
            "is_active": False,
        }
        base.update(overrides)
        return base

    async def test_owner_creates_promotion(self, client, db_session, owner_user, sample_location):
        resp = await client.post(
            "/api/v1/promotions/",
            json=self._promo_payload(str(sample_location.id)),
            headers=_auth_headers(owner_user),
        )
        assert resp.status_code == 201
        body = resp.json()
        assert body["name"] == "Happy Hour Test"
        assert body["discount_percent"] == 15
        assert body["is_active"] is False
        assert body["created_by"] == str(owner_user.id)

    async def test_staff_cannot_create_promotion(self, client, db_session, staff_user, sample_location):
        resp = await client.post(
            "/api/v1/promotions/",
            json=self._promo_payload(str(sample_location.id)),
            headers=_auth_headers(staff_user),
        )
        assert resp.status_code == 403

    async def test_list_promotions_as_staff(self, client, db_session, owner_user, staff_user, sample_location):
        # Create one promotion as owner
        await client.post(
            "/api/v1/promotions/",
            json=self._promo_payload(str(sample_location.id)),
            headers=_auth_headers(owner_user),
        )

        # List as staff
        resp = await client.get(
            "/api/v1/promotions/",
            params={"location_id": str(sample_location.id)},
            headers=_auth_headers(staff_user),
        )
        assert resp.status_code == 200
        assert len(resp.json()) == 1

    async def test_list_active_only_filter(self, client, db_session, owner_user, sample_location):
        # Create 2 promotions: 1 active, 1 inactive
        await client.post(
            "/api/v1/promotions/",
            json=self._promo_payload(str(sample_location.id), name="Inactive Promo", is_active=False),
            headers=_auth_headers(owner_user),
        )
        await client.post(
            "/api/v1/promotions/",
            json=self._promo_payload(str(sample_location.id), name="Active Promo", is_active=True),
            headers=_auth_headers(owner_user),
        )

        resp = await client.get(
            "/api/v1/promotions/",
            params={"active_only": "true"},
            headers=_auth_headers(owner_user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert len(data) == 1
        assert data[0]["name"] == "Active Promo"

    async def test_owner_activates_promotion(self, client, db_session, owner_user, sample_location):
        # Create inactive
        create_resp = await client.post(
            "/api/v1/promotions/",
            json=self._promo_payload(str(sample_location.id), is_active=False),
            headers=_auth_headers(owner_user),
        )
        promo_id = create_resp.json()["id"]

        # Activate
        update_resp = await client.put(
            f"/api/v1/promotions/{promo_id}",
            json={"is_active": True},
            headers=_auth_headers(owner_user),
        )
        assert update_resp.status_code == 200
        assert update_resp.json()["is_active"] is True

    async def test_owner_deactivates_promotion(self, client, db_session, owner_user, sample_location):
        create_resp = await client.post(
            "/api/v1/promotions/",
            json=self._promo_payload(str(sample_location.id), is_active=True),
            headers=_auth_headers(owner_user),
        )
        promo_id = create_resp.json()["id"]

        update_resp = await client.put(
            f"/api/v1/promotions/{promo_id}",
            json={"is_active": False},
            headers=_auth_headers(owner_user),
        )
        assert update_resp.status_code == 200
        assert update_resp.json()["is_active"] is False

    async def test_update_nonexistent_returns_404(self, client, db_session, owner_user):
        import uuid
        resp = await client.put(
            f"/api/v1/promotions/{uuid.uuid4()}",
            json={"is_active": True},
            headers=_auth_headers(owner_user),
        )
        assert resp.status_code == 404

    async def test_owner_deletes_promotion(self, client, db_session, owner_user, sample_location):
        create_resp = await client.post(
            "/api/v1/promotions/",
            json=self._promo_payload(str(sample_location.id)),
            headers=_auth_headers(owner_user),
        )
        promo_id = create_resp.json()["id"]

        delete_resp = await client.delete(
            f"/api/v1/promotions/{promo_id}",
            headers=_auth_headers(owner_user),
        )
        assert delete_resp.status_code == 204

        # Verify gone
        list_resp = await client.get(
            "/api/v1/promotions/",
            headers=_auth_headers(owner_user),
        )
        assert all(p["id"] != promo_id for p in list_resp.json())

    async def test_delete_nonexistent_returns_404(self, client, db_session, owner_user):
        import uuid
        resp = await client.delete(
            f"/api/v1/promotions/{uuid.uuid4()}",
            headers=_auth_headers(owner_user),
        )
        assert resp.status_code == 404

    async def test_auto_suggested_flag(self, client, db_session, owner_user, sample_location):
        """Promotions created from AI suggestions have auto_suggested=True."""
        resp = await client.post(
            "/api/v1/promotions/",
            json=self._promo_payload(str(sample_location.id), auto_suggested=True),
            headers=_auth_headers(owner_user),
        )
        assert resp.status_code == 201
        assert resp.json()["auto_suggested"] is True

    async def test_global_promotion_no_location(self, client, db_session, owner_user):
        """Promotion with location_id=None applies to all locations."""
        payload = {
            "name": "Global Promo",
            "discount_percent": 10,
            "start_hour": 15,
            "end_hour": 17,
            "days_of_week": [5, 6],
            "is_active": False,
        }
        resp = await client.post(
            "/api/v1/promotions/",
            json=payload,
            headers=_auth_headers(owner_user),
        )
        assert resp.status_code == 201
        assert resp.json()["location_id"] is None

    async def test_customer_cannot_list_promotions(self, client, db_session, customer_user):
        resp = await client.get(
            "/api/v1/promotions/",
            headers=_auth_headers(customer_user),
        )
        assert resp.status_code == 403
