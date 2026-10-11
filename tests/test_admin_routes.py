import uuid
import pytest
from httpx import ASGITransport, AsyncClient

from src.main import app
from src.models.catalog import Vehicle, VehicleVariant, VehicleAsset, CatalogFact
from src.models.foundation import Color
from src.models.lead import Lead
from src.models.user import User, UserRole
from src.services.auth import create_access_token, get_password_hash


@pytest.fixture
def auth_headers(seeded_catalog):
    session = seeded_catalog
    # Create an admin user
    admin = User(
        id="test-admin-id",
        username="admin_test",
        password_hash=get_password_hash("password123"),
        role=UserRole.ADMIN,
        active=True,
    )
    # Create a consultant user
    consultant = User(
        id="test-consultant-id",
        username="consultant_test",
        password_hash=get_password_hash("password123"),
        role=UserRole.CONSULTANT,
        active=True,
    )
    # Create a customer user
    customer = User(
        id="test-customer-id",
        username="customer_test",
        password_hash=get_password_hash("password123"),
        role=UserRole.CUSTOMER,
        active=True,
    )
    session.add_all([admin, consultant, customer])
    session.commit()

    admin_token = create_access_token({"sub": admin.username, "role": admin.role})
    consultant_token = create_access_token({"sub": consultant.username, "role": consultant.role})
    customer_token = create_access_token({"sub": customer.username, "role": customer.role})

    from src.database import get_db

    def override_get_db():
        yield session

    app.dependency_overrides[get_db] = override_get_db

    yield {
        "admin": {"Authorization": f"Bearer {admin_token}"},
        "consultant": {"Authorization": f"Bearer {consultant_token}"},
        "customer": {"Authorization": f"Bearer {customer_token}"},
        "admin_user": admin,
        "consultant_user": consultant,
    }

    app.dependency_overrides.pop(get_db, None)


@pytest.mark.asyncio
async def test_admin_rbac_protection(auth_headers):
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Unauthenticated
        res = await client.get("/api/v1/admin/stats")
        assert res.status_code == 401

        # Customer role -> 403 Forbidden
        res = await client.get("/api/v1/admin/stats", headers=auth_headers["customer"])
        assert res.status_code == 403

        # Consultant role -> 403 Forbidden
        res = await client.get("/api/v1/admin/stats", headers=auth_headers["consultant"])
        assert res.status_code == 403

        # Admin role -> 200 OK
        res = await client.get("/api/v1/admin/stats", headers=auth_headers["admin"])
        assert res.status_code == 200
        data = res.json()
        assert "total_vehicles" in data
        assert "total_variants" in data
        assert "leads_by_status" in data


@pytest.mark.asyncio
async def test_admin_catalog_vehicle_and_variant_update(auth_headers, seeded_catalog):
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # List vehicles
        res = await client.get("/api/v1/admin/catalog/vehicles", headers=auth_headers["admin"])
        assert res.status_code == 200
        vehicles = res.json()
        assert len(vehicles) > 0
        v_id = vehicles[0]["id"]

        # Update vehicle
        res = await client.patch(
            f"/api/v1/admin/catalog/vehicles/{v_id}",
            json={"description": "Updated by admin test"},
            headers=auth_headers["admin"],
        )
        assert res.status_code == 200
        assert res.json()["description"] == "Updated by admin test"

        # List variants
        res = await client.get(
            f"/api/v1/admin/catalog/vehicles/{v_id}/variants", headers=auth_headers["admin"]
        )
        assert res.status_code == 200
        variants = res.json()
        assert len(variants) > 0
        var_id = variants[0]["id"]

        # Update variant price and range
        res = await client.patch(
            f"/api/v1/admin/catalog/variants/{var_id}",
            json={"price_vnd": 999999999, "range_km": 450.5},
            headers=auth_headers["admin"],
        )
        assert res.status_code == 200
        assert res.json()["price_vnd"] == 999999999
        assert res.json()["range_km"] == 450.5


@pytest.mark.asyncio
async def test_admin_facts_and_media_crud(auth_headers, seeded_catalog):
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Get a variant
        res = await client.get("/api/v1/admin/catalog/vehicles", headers=auth_headers["admin"])
        v_id = res.json()[0]["id"]
        res = await client.get(f"/api/v1/admin/catalog/vehicles/{v_id}/variants", headers=auth_headers["admin"])
        var_id = res.json()[0]["id"]

        # Add/update fact
        res = await client.post(
            f"/api/v1/admin/catalog/variants/{var_id}/facts",
            json={"attribute": "test_top_speed", "value_numeric": 200.0, "unit": "km/h"},
            headers=auth_headers["admin"],
        )
        assert res.status_code == 200
        fact_id = res.json()["id"]
        assert res.json()["attribute"] == "test_top_speed"

        # Delete fact
        res = await client.delete(f"/api/v1/admin/catalog/facts/{fact_id}", headers=auth_headers["admin"])
        assert res.status_code == 204

        # Add visual asset
        res = await client.post(
            f"/api/v1/admin/catalog/variants/{var_id}/assets",
            json={
                "asset_type": "VEHICLE_EXTERIOR",
                "url": "/images/test_exterior.webp",
                "color_code": "crimson_red",
                "is_primary": False,
                "metadata_json": {"is_ai": False},
            },
            headers=auth_headers["admin"],
        )
        assert res.status_code == 200
        asset_id = res.json()["id"]
        assert res.json()["color_code"] == "crimson_red"

        # Update asset
        res = await client.patch(
            f"/api/v1/admin/catalog/assets/{asset_id}",
            json={"color_code": "jet_black", "is_primary": True},
            headers=auth_headers["admin"],
        )
        assert res.status_code == 200
        assert res.json()["color_code"] == "jet_black"
        assert res.json()["is_primary"] is True

        # Delete asset
        res = await client.delete(f"/api/v1/admin/catalog/assets/{asset_id}", headers=auth_headers["admin"])
        assert res.status_code == 204


@pytest.mark.asyncio
async def test_admin_lead_reassignment(auth_headers, seeded_catalog):
    session = seeded_catalog
    # Create a test lead
    lead = Lead(
        lead_id="test-lead-for-assign",
        name="Nguyễn Văn A",
        phone="0912345678",
        email="vana@example.com",
        session_id="dummy-session",
        interested_vehicle_ids=["vf8"],
        status="new",
    )
    session.add(lead)
    session.commit()

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # List leads
        res = await client.get("/api/v1/admin/leads", headers=auth_headers["admin"])
        assert res.status_code == 200
        leads = res.json()
        assert any(l["lead_id"] == "test-lead-for-assign" for l in leads)

        # Reassign to consultant
        consultant_id = auth_headers["consultant_user"].id
        res = await client.patch(
            "/api/v1/admin/leads/test-lead-for-assign/assign",
            json={"consultant_id": consultant_id},
            headers=auth_headers["admin"],
        )
        assert res.status_code == 200
        assert res.json()["consultant_id"] == consultant_id
        assert res.json()["consultant_name"] == auth_headers["consultant_user"].username
