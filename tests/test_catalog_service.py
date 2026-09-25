import pytest

from src.services.catalog import CatalogService, CatalogValidationError
from tests.vinfast_catalog import (
    VF6_PLUS_ID,
    VF8_ECO_ID,
    VF8_ECO_NAME,
    VF8_ID,
    VF8_NAME,
    VINFAST_BRAND,
)


def test_filter_returns_vinfast_vf8_eco_for_long_range_family_needs(seeded_catalog):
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
    assert result.items[0].id == VF8_ID
    assert result.items[0].brand == VINFAST_BRAND
    assert result.items[0].name == VF8_NAME
    assert result.items[0].variants[0].id == VF8_ECO_ID
    assert result.items[0].variants[0].name == VF8_ECO_NAME


def test_compare_vf8_eco_and_vf6_plus_preserves_requested_order(seeded_catalog):
    result = CatalogService(seeded_catalog).compare([VF8_ECO_ID, VF6_PLUS_ID])

    assert [variant.id for variant in result.variants] == [VF8_ECO_ID, VF6_PLUS_ID]
    assert [variant.name for variant in result.variants] == [VF8_ECO_NAME, "VF 6 Plus"]
    price = next(item for item in result.criteria if item.code == "price_vnd")
    assert price.values[VF8_ECO_ID] == 853_100_000
    assert price.differs is True


def test_compare_rejects_duplicate_variants(seeded_catalog):
    with pytest.raises(CatalogValidationError, match="unique"):
        CatalogService(seeded_catalog).compare([VF8_ECO_ID, VF8_ECO_ID])


def test_vf8_eco_experience_falls_back_to_2d_without_assets(seeded_catalog):
    result = CatalogService(seeded_catalog).get_experience(VF8_ECO_ID)

    assert result.fallback_mode == "2d"
    assert result.assets == []
