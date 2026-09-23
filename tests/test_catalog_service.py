import pytest

from src.services.catalog import CatalogService, CatalogValidationError


def test_filter_by_hard_constraints(seeded_catalog):
    service = CatalogService(seeded_catalog)

    result = service.list_vehicles(
        page=1,
        page_size=20,
        market="VN",
        active=True,
        min_seats=7,
        max_price=800_000_000,
        min_range_km=500,
        feature="camera-360",
        sort="price_asc",
    )

    assert result.total == 1
    assert result.items[0].slug == "x8-plus"
    assert result.items[0].variants[0].id == "variant-x8-premium"


def test_compare_preserves_requested_order(seeded_catalog):
    result = CatalogService(seeded_catalog).compare(["x8-premium", "x5-luxury"])

    assert [variant.id for variant in result.variants] == ["variant-x8-premium", "variant-x5-luxury"]
    price = next(item for item in result.criteria if item.code == "price_vnd")
    assert price.values["variant-x8-premium"] == 789_000_000
    assert price.differs is True


def test_compare_rejects_duplicate_variants(seeded_catalog):
    with pytest.raises(CatalogValidationError, match="unique"):
        CatalogService(seeded_catalog).compare(["x8-premium", "x8-premium"])


def test_experience_prefers_3d_and_keeps_hotspots(seeded_catalog):
    result = CatalogService(seeded_catalog).get_experience("x8-premium")

    assert result.fallback_mode == "3d"
    model = next(asset for asset in result.assets if asset.asset_type == "model_3d")
    assert {hotspot.code for hotspot in model.hotspots} == {"charging-port", "cargo-space"}


def test_experience_falls_back_to_2d(seeded_catalog):
    result = CatalogService(seeded_catalog).get_experience("x5-luxury")

    assert result.fallback_mode == "2d"
