from datetime import UTC

import pytest

from src.services.catalog import CatalogService, CatalogValidationError
from tests.vinfast_catalog import (
    VF5_ID,
    VF6_ID,
    VF6_PLUS_ID,
    VF7_ID,
    VF8_ECO_ID,
    VF8_ECO_NAME,
    VF8_ID,
    VF8_NAME,
    VF9_ID,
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


def test_compare_range_with_mixed_standards_keeps_clean_label_and_provenance(seeded_catalog):
    from datetime import datetime

    from src.models.catalog import CatalogFact, Source

    source = seeded_catalog.query(Source).first()
    seeded_catalog.query(CatalogFact).filter(
        CatalogFact.vehicle_variant_id.in_([VF8_ECO_ID, VF6_PLUS_ID]),
        CatalogFact.attribute == "range_km",
    ).delete(synchronize_session=False)
    for variant_id, standard, distance in [(VF8_ECO_ID, "WLTP", 500), (VF6_PLUS_ID, "NEDC", 510)]:
        seeded_catalog.add(CatalogFact(
            id=f"range-standard-{variant_id}", vehicle_variant_id=variant_id,
            attribute="range_km", value_numeric=distance, value_text=None, unit="km",
            source_id=source.id, effective_from=datetime(2026, 1, 1, tzinfo=UTC),
            last_verified_at=datetime(2026, 1, 1, tzinfo=UTC),
            verification_status="verified", measurement_standard=standard,
        ))
    seeded_catalog.flush()

    result = CatalogService(seeded_catalog).compare([VF8_ECO_ID, VF6_PLUS_ID])
    rows = [item for item in result.criteria if item.code == "range_km"]
    assert all(row.label == "Quãng đường di chuyển" for row in rows), [row.label for row in rows]
    row = rows[-1]
    assert row.differs is True
    assert {row.sources[v]["measurement_standard"] for v in (VF8_ECO_ID, VF6_PLUS_ID)} == {"WLTP", "NEDC"}


def test_compare_rejects_duplicate_variants(seeded_catalog):
    with pytest.raises(CatalogValidationError, match="unique"):
        CatalogService(seeded_catalog).compare([VF8_ECO_ID, VF8_ECO_ID])


def base_list(**over):
    params = dict(page=1, page_size=20, market="VN", active=True, min_seats=None,
                  max_price=None, min_range_km=None, feature=None, sort="name_asc",
                  seat_count=None, features=None)
    params.update(over)
    return params


def test_seat_count_filter_is_exact(seeded_catalog):
    service = CatalogService(seeded_catalog)

    seven = service.list_vehicles(**base_list(seat_count=7))
    assert [v.id for v in seven.items] == [VF9_ID]

    five = service.list_vehicles(**base_list(seat_count=5))
    assert {v.id for v in five.items} == {VF5_ID, VF6_ID, VF7_ID, VF8_ID}

    assert service.list_vehicles(**base_list(seat_count=2)).items == []


def test_features_filter_requires_every_selected_feature(seeded_catalog):
    from src.models.catalog import Feature

    seeded_catalog.query(Feature).filter(Feature.code == "blind_spot_warning").update({"category": "adas"})
    seeded_catalog.query(Feature).filter(Feature.code == "adas_highway_assist").update({"category": "adas"})
    seeded_catalog.query(Feature).filter(Feature.code == "camera_360").update({"category": "safety"})
    seeded_catalog.commit()
    service = CatalogService(seeded_catalog)

    def ids(*codes):
        return {v.id for v in service.list_vehicles(**base_list(features=list(codes))).items}

    blind, highway, camera = ids("blind_spot_warning"), ids("adas_highway_assist"), ids("camera_360")
    # Same category: AND, so adding a filter never widens the result.
    assert ids("blind_spot_warning", "adas_highway_assist") == blind & highway
    assert ids("blind_spot_warning", "adas_highway_assist") <= blind
    # Across categories: AND as well.
    assert ids("blind_spot_warning", "camera_360") == blind & camera == {VF8_ID}

    assert service.list_vehicles(**base_list(features=["no_such_feature"])).items == []
    assert service.list_vehicles(**base_list(features=["camera_360", "no_such_feature"])).items == []
    with pytest.raises(CatalogValidationError, match="unique"):
        CatalogService(seeded_catalog).compare([VF8_ECO_ID, VF8_ECO_ID])


def test_body_type_filter_accepts_a_comma_separated_list(seeded_catalog):
    from src.models.catalog import Vehicle

    service = CatalogService(seeded_catalog)
    vehicles = seeded_catalog.query(Vehicle).filter(Vehicle.active.is_(True)).all()
    types = sorted({v.body_type for v in vehicles if v.body_type})
    assert types, "fixture catalog needs body types"

    def ids(body_type):
        return {v.id for v in service.list_vehicles(**base_list(body_type=body_type)).items}

    single = {t: ids(t) for t in types}
    assert ids(",".join(types)) == set().union(*single.values())
    assert ids(f" {types[0]} ,") == single[types[0]]
    assert ids("NoSuchBody") == set()


def test_compare_emits_full_canonical_schema_even_when_values_missing(seeded_catalog):
    service = CatalogService(seeded_catalog)
    result = service.compare([VF8_ECO_ID, VF6_PLUS_ID])
    codes = {item.code for item in result.criteria}

    for attr in CatalogService.COMPARE_FACT_ATTRS:
        assert attr in codes, f"canonical row {attr} must render even when missing"
    assert {"body_type", "generation", "price_vnd", "seat_count"} <= codes
    assert "features_common" in codes


def test_compare_feature_tristate_distinguishes_absent_from_unknown(seeded_catalog):
    from src.models.catalog import Feature, VariantFeature

    feature = Feature(id="feature-sunroof", code="sunroof", name="Cửa sổ trời", category="exterior")
    seeded_catalog.add(feature)
    seeded_catalog.add(VariantFeature(variant_id=VF8_ECO_ID, feature_id=feature.id,
                                      available=True, verification_status="VERIFIED"))
    seeded_catalog.add(VariantFeature(variant_id=VF6_PLUS_ID, feature_id=feature.id,
                                      available=False, verification_status="VERIFIED"))
    seeded_catalog.flush()

    result = CatalogService(seeded_catalog).compare([VF8_ECO_ID, VF6_PLUS_ID])
    row = next(item for item in result.criteria if item.code == "feature:sunroof")
    assert row.values == {VF8_ECO_ID: True, VF6_PLUS_ID: False}
    assert row.differs is True
    assert row.sources[VF8_ECO_ID]["verification_status"] == "VERIFIED"

    missing = next(item for item in result.criteria if item.code.startswith("feature:") and item.code != "feature:sunroof")
    assert all(value is None for value in missing.values.values())
    assert missing.differs is False
    with pytest.raises(CatalogValidationError, match="unique"):
        CatalogService(seeded_catalog).compare([VF8_ECO_ID, VF8_ECO_ID])


def test_vf8_eco_experience_falls_back_to_2d_without_assets(seeded_catalog):
    result = CatalogService(seeded_catalog).get_experience(VF8_ECO_ID)

    assert result.fallback_mode == "2d"
    assert result.assets == []
