import pytest


@pytest.mark.asyncio
async def test_list_catalog_with_filters(client, seeded_catalog):
    response = await client.get(
        "/api/v1/catalog/vehicles",
        params={"max_price": 800_000_000, "min_seats": 7, "feature": "camera-360"},
    )

    assert response.status_code == 200
    data = response.json()
    assert data["total"] == 1
    assert data["items"][0]["slug"] == "x8-plus"


@pytest.mark.asyncio
async def test_variant_detail_returns_verified_source(client, seeded_catalog):
    response = await client.get("/api/v1/catalog/variants/x8-premium")

    assert response.status_code == 200
    data = response.json()
    assert data["price_vnd"] == 789_000_000
    assert data["facts"][0]["source"]["name"] == "Xe X Demo Catalog"


@pytest.mark.asyncio
async def test_vehicle_not_found(client):
    response = await client.get("/api/v1/catalog/vehicles/not-found")

    assert response.status_code == 404


@pytest.mark.asyncio
async def test_compare_accepts_comma_separated_ids(client, seeded_catalog):
    response = await client.get("/api/v1/catalog/compare", params={"variant_ids": "x8-premium,x5-luxury"})

    assert response.status_code == 200
    data = response.json()
    assert [item["id"] for item in data["variants"]] == ["variant-x8-premium", "variant-x5-luxury"]
    assert len(data["criteria"]) == 4


@pytest.mark.asyncio
async def test_compare_rejects_more_than_three(client, seeded_catalog):
    response = await client.get(
        "/api/v1/catalog/compare",
        params={"variant_ids": "x3-standard,x5-luxury,x8-premium,x9-flagship"},
    )

    assert response.status_code == 422


@pytest.mark.asyncio
async def test_experience_returns_hotspots(client, seeded_catalog):
    response = await client.get("/api/v1/catalog/variants/x8-premium/experience")

    assert response.status_code == 200
    data = response.json()
    assert data["fallback_mode"] == "3d"
    assert sum(len(asset["hotspots"]) for asset in data["assets"]) == 2
