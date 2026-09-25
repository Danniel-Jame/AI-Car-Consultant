import pytest


@pytest.mark.asyncio
async def test_list_catalog_with_filters(client, seeded_catalog):
    response = await client.get(
        "/api/v1/catalog/vehicles",
        params={"max_price": 900_000_000, "min_seats": 5, "feature": "camera_360"},
    )

    assert response.status_code == 200
    data = response.json()
    assert data["total"] == 1
    assert data["items"][0]["id"] == "model-x8"


@pytest.mark.asyncio
async def test_variant_detail_returns_verified_source(client, seeded_catalog):
    response = await client.get("/api/v1/catalog/variants/variant-x8-eco")

    assert response.status_code == 200
    data = response.json()
    assert data["price_vnd"] == 853_100_000
    assert data["facts"][0]["source"]["name"] == "Official Product Page"


@pytest.mark.asyncio
async def test_vehicle_not_found(client):
    response = await client.get("/api/v1/catalog/vehicles/not-found")

    assert response.status_code == 404


@pytest.mark.asyncio
async def test_compare_accepts_comma_separated_ids(client, seeded_catalog):
    response = await client.get(
        "/api/v1/catalog/compare", params={"variant_ids": "variant-x8-eco,variant-x6-plus"}
    )

    assert response.status_code == 200
    data = response.json()
    assert [item["id"] for item in data["variants"]] == ["variant-x8-eco", "variant-x6-plus"]
    assert len(data["criteria"]) == 5


@pytest.mark.asyncio
async def test_compare_rejects_more_than_three(client, seeded_catalog):
    response = await client.get(
        "/api/v1/catalog/compare",
        params={
            "variant_ids": "variant-x5-plus,variant-x6-eco,variant-x6-plus,variant-x7-eco"
        },
    )

    assert response.status_code == 422


@pytest.mark.asyncio
async def test_experience_uses_2d_fallback_without_assets(client, seeded_catalog):
    response = await client.get("/api/v1/catalog/variants/variant-x8-eco/experience")

    assert response.status_code == 200
    data = response.json()
    assert data["fallback_mode"] == "2d"
    assert data["assets"] == []
