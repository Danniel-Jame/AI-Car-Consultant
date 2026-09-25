import pytest

from src.services.catalog import CatalogService, CatalogValidationError


def test_filter_by_hard_constraints(seeded_catalog):
    service = CatalogService(seeded_catalog)

    result = service.list_vehicles(
        page=1,
        page_size=20,
        market="VN",
        active=True,
        min_seats=5,
        max_price=900_000_000,
        min_range_km=500,
        feature="camera_360",
        sort="price_asc",
    )

    assert result.total == 1
    assert result.items[0].id == "model-x8"
    assert result.items[0].variants[0].id == "variant-x8-eco"


def test_compare_preserves_requested_order(seeded_catalog):
    result = CatalogService(seeded_catalog).compare(["variant-x8-eco", "variant-x6-plus"])

    assert [variant.id for variant in result.variants] == ["variant-x8-eco", "variant-x6-plus"]
    price = next(item for item in result.criteria if item.code == "price_vnd")
    assert price.values["variant-x8-eco"] == 853_100_000
    assert price.differs is True


def test_compare_rejects_duplicate_variants(seeded_catalog):
    with pytest.raises(CatalogValidationError, match="unique"):
        CatalogService(seeded_catalog).compare(["variant-x8-eco", "variant-x8-eco"])


def test_experience_falls_back_to_2d_without_assets(seeded_catalog):
    result = CatalogService(seeded_catalog).get_experience("variant-x8-eco")

    assert result.fallback_mode == "2d"
    assert result.assets == []
