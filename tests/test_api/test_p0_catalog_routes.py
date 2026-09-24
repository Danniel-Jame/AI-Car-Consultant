import pytest

from src.main import app


@pytest.mark.asyncio
async def test_p0_vehicle_list_reuses_catalog_contract(client, seeded_catalog):
    params = {"max_price": 900_000_000, "min_range_km": 500, "feature": "camera_360"}

    public_response = await client.get("/api/v1/vehicles", params=params)
    catalog_response = await client.get("/api/v1/catalog/vehicles", params=params)

    assert public_response.status_code == 200
    assert public_response.json() == catalog_response.json()
    assert public_response.json()["items"][0]["id"] == "model-x8"


@pytest.mark.asyncio
async def test_p0_vehicle_detail_uses_canonical_catalog_id(client, seeded_catalog):
    response = await client.get("/api/v1/vehicles/model-x8")

    assert response.status_code == 200
    assert response.json()["id"] == "model-x8"
    assert [variant["id"] for variant in response.json()["variants"]] == ["variant-x8-eco"]


@pytest.mark.asyncio
async def test_p0_vehicle_detail_returns_404(client):
    response = await client.get("/api/v1/vehicles/not-found")

    assert response.status_code == 404


@pytest.mark.asyncio
async def test_p0_compare_accepts_variant_ids_body(client, seeded_catalog):
    response = await client.post(
        "/api/v1/compare",
        json={"variant_ids": ["variant-x8-eco", "variant-x6-plus"]},
    )

    assert response.status_code == 200
    data = response.json()
    assert [variant["id"] for variant in data["variants"]] == ["variant-x8-eco", "variant-x6-plus"]
    price = next(item for item in data["criteria"] if item["code"] == "price_vnd")
    assert price["values"] == {"variant-x8-eco": 853_100_000, "variant-x6-plus": 664_050_000}


@pytest.mark.asyncio
async def test_p0_compare_returns_404_for_unknown_variant(client, seeded_catalog):
    response = await client.post(
        "/api/v1/compare",
        json={"variant_ids": ["variant-x8-eco", "variant-not-found"]},
    )

    assert response.status_code == 404
    assert "variant-not-found" in response.json()["detail"]


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "variant_ids",
    [
        ["variant-x8-eco"],
        ["variant-x8-eco", "variant-x8-eco"],
        ["variant-x5-plus", "variant-x6-eco", "variant-x6-plus", "variant-x7-eco"],
        ["variant-x8-eco", ""],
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
