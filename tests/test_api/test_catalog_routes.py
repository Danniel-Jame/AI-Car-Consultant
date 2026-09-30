import pytest

from tests.vinfast_catalog import (
    VF5_PLUS_ID,
    VF6_ECO_ID,
    VF6_PLUS_ID,
    VF7_ECO_ID,
    VF8_ECO_ID,
    VF8_ECO_NAME,
    VF8_ID,
    VF8_NAME,
    VINFAST_BRAND,
)


@pytest.mark.asyncio
async def test_list_catalog_filters_to_vinfast_vf8(client, seeded_catalog):
    response = await client.get(
        "/api/v1/catalog/vehicles",
        params={"max_price": 900_000_000, "min_seats": 5, "feature": "camera_360"},
    )

    assert response.status_code == 200
    data = response.json()
    assert data["total"] == 1
    vf8 = data["items"][0]
    assert vf8["id"] == VF8_ID
    assert vf8["brand"] == VINFAST_BRAND
    assert vf8["name"] == VF8_NAME


@pytest.mark.asyncio
async def test_vf8_eco_detail_returns_verified_vinfast_source(client, seeded_catalog):
    response = await client.get(f"/api/v1/catalog/variants/{VF8_ECO_ID}")

    assert response.status_code == 200
    data = response.json()
    assert data["name"] == VF8_ECO_NAME
    assert data["price_vnd"] == 853_100_000
    assert data["facts"][0]["source"]["name"] == "Official Product Page"


@pytest.mark.asyncio
async def test_vehicle_not_found(client):
    response = await client.get("/api/v1/catalog/vehicles/not-found")

    assert response.status_code == 404


@pytest.mark.asyncio
async def test_list_catalog_sorts_return_ordered_unique_vehicles(client, seeded_catalog):
    """Regression: price/range sorts must not 500 (DISTINCT + aggregate
    ORDER BY is rejected by PostgreSQL) and must not duplicate vehicles."""
    first_prices: dict[str, int] = {}
    for sort in ("name_asc", "price_asc", "price_desc", "range_desc"):
        response = await client.get("/api/v1/catalog/vehicles", params={"sort": sort, "page_size": 50})
        assert response.status_code == 200, sort
        data = response.json()
        ids = [item["id"] for item in data["items"]]
        assert len(ids) == len(set(ids)) == data["total"], sort
        first_prices[sort] = min(v["price_vnd"] for v in data["items"][0]["variants"])
    assert first_prices["price_asc"] <= first_prices["price_desc"]


@pytest.mark.asyncio
async def test_compare_vf8_eco_and_vf6_plus_accepts_comma_separated_ids(client, seeded_catalog):
    response = await client.get("/api/v1/catalog/compare", params={"variant_ids": f"{VF8_ECO_ID},{VF6_PLUS_ID}"})

    assert response.status_code == 200
    data = response.json()
    assert [item["name"] for item in data["variants"]] == [VF8_ECO_NAME, "VF 6 Plus"]
    assert {"price_vnd", "seat_count", "range_km", "battery_kwh"}.issubset(
        {item["code"] for item in data["criteria"]})


@pytest.mark.asyncio
async def test_compare_rejects_more_than_three(client, seeded_catalog):
    response = await client.get(
        "/api/v1/catalog/compare",
        params={"variant_ids": f"{VF5_PLUS_ID},{VF6_ECO_ID},{VF6_PLUS_ID},{VF7_ECO_ID}"},
    )

    assert response.status_code == 422


@pytest.mark.asyncio
async def test_vf8_eco_experience_uses_2d_fallback_without_assets(client, seeded_catalog):
    response = await client.get(f"/api/v1/catalog/variants/{VF8_ECO_ID}/experience")

    assert response.status_code == 200
    data = response.json()
    assert data["fallback_mode"] == "2d"
    assert data["assets"] == []
