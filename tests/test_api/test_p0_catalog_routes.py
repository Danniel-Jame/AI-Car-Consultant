import pytest

from src.main import app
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
async def test_p0_vinfast_vehicle_list_reuses_catalog_contract(client, seeded_catalog):
    params = {"max_price": 900_000_000, "min_range_km": 500, "feature": "camera_360"}

    public_response = await client.get("/api/v1/vehicles", params=params)
    catalog_response = await client.get("/api/v1/catalog/vehicles", params=params)

    assert public_response.status_code == 200
    assert public_response.json() == catalog_response.json()
    vf8 = public_response.json()["items"][0]
    assert (vf8["id"], vf8["brand"], vf8["name"]) == (VF8_ID, VINFAST_BRAND, VF8_NAME)


@pytest.mark.asyncio
async def test_p0_vf8_detail_uses_canonical_catalog_id(client, seeded_catalog):
    response = await client.get(f"/api/v1/vehicles/{VF8_ID}")

    assert response.status_code == 200
    assert response.json()["name"] == VF8_NAME
    assert [variant["name"] for variant in response.json()["variants"]] == [VF8_ECO_NAME]


@pytest.mark.asyncio
async def test_p0_vehicle_detail_returns_404(client):
    response = await client.get("/api/v1/vehicles/not-found")

    assert response.status_code == 404


@pytest.mark.asyncio
async def test_p0_compare_accepts_vf8_eco_and_vf6_plus_ids(client, seeded_catalog):
    response = await client.post(
        "/api/v1/compare",
        json={"variant_ids": [VF8_ECO_ID, VF6_PLUS_ID]},
    )

    assert response.status_code == 200
    data = response.json()
    assert [variant["name"] for variant in data["variants"]] == [VF8_ECO_NAME, "VF 6 Plus"]
    price = next(item for item in data["criteria"] if item["code"] == "price_vnd")
    assert price["values"] == {VF8_ECO_ID: 853_100_000, VF6_PLUS_ID: 664_050_000}


@pytest.mark.asyncio
async def test_p0_compare_returns_404_for_unknown_variant(client, seeded_catalog):
    response = await client.post(
        "/api/v1/compare",
        json={"variant_ids": [VF8_ECO_ID, "variant-not-found"]},
    )

    assert response.status_code == 404
    assert "variant-not-found" in response.json()["detail"]


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "variant_ids",
    [
        [VF8_ECO_ID],
        [VF8_ECO_ID, VF8_ECO_ID],
        [VF5_PLUS_ID, VF6_ECO_ID, VF6_PLUS_ID, VF7_ECO_ID],
        [VF8_ECO_ID, ""],
    ],
)
async def test_p0_compare_validates_variant_ids(client, seeded_catalog, variant_ids):
    response = await client.post("/api/v1/compare", json={"variant_ids": variant_ids})

    assert response.status_code == 422


def test_openapi_registers_p0_catalog_routes():
    schema = app.openapi()

    assert "get" in schema["paths"]["/api/v1/vehicles"]
    assert "get" in schema["paths"]["/api/v1/vehicles/{vehicle_id}"]
    assert "post" in schema["paths"]["/api/v1/compare"]
