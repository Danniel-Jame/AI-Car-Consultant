import copy
import json
from pathlib import Path

import pytest

from scripts.data_pipeline.build_serving_catalog import build
from scripts.data_pipeline.normalize_showroom import numeric
from scripts.data_pipeline.validate_showroom import validate
from src.models.catalog_schemas import CatalogDocument
from src.services.catalog import CatalogService
from src.services.catalog_loader import load_catalog_document
from src.services.foundation_loader import load_foundation


def documents():
    root = Path("data/normalized")
    return [json.loads((root / f"{name}.json").read_text(encoding="utf-8"))[name] for name in ("vehicles", "variants", "colors", "assets", "sources")]


def test_asset_mapping_passes_and_rejects_cross_vehicle_color_and_banner():
    docs = documents()
    assert validate(*docs) == []
    bad = copy.deepcopy(docs)
    bad[3][0]["metadata_json"]["vehicle_id"] = "vf3"
    assert any("Wrong vehicle image" in e for e in validate(*bad))
    bad = copy.deepcopy(docs)
    asset = next(a for a in bad[3] if a["vehicle_id"] == "vf3" and a.get("color_code"))
    asset["color_code"] = "vf9_jet_black"
    assert any("Wrong vehicle color image" in e for e in validate(*bad))
    bad = copy.deepcopy(docs)
    bad[3][0]["url"] = "/vehicles/does-not-exist.webp"
    assert any("Broken image path" in e for e in validate(*bad))


def test_latest_prices_seating_unknowns_and_body_type(db_session):
    doc = CatalogDocument.model_validate(build())
    load_catalog_document(db_session, doc, commit=False)
    load_foundation(db_session)
    service = CatalogService(db_session)
    assert service.get_variant("vf3_plus").price_vnd == 304000000
    assert service.get_variant("vf9_plus_6").seat_count == 6
    # The 2026-10-12 official capture resolves the earlier 75.3/75.6 kWh contradiction to 70 kWh.
    assert service.get_variant("vf7_plus").battery_kwh == 70
    assert service.get_variant("vf7_plus").range_km is None
    assert service.get_variant("vf7_plus").spec_groups
    assert set(service.get_filters().body_types) == {"MiniCar", "SUV", "Van", "MPV", "Pickup"}
    comparison = service.compare(["vf7_plus", "vf6_plus"])
    assert next(c for c in comparison.criteria if c.code == "battery_kwh").values["vf7_plus"] == 70.0


def test_color_preview_and_vehicle_specific_assets_reach_api(db_session):
    load_catalog_document(db_session, CatalogDocument.model_validate(build()), commit=False)
    load_foundation(db_session)
    service = CatalogService(db_session)
    variants = service.list_vehicle_variants("vf3")
    assert variants and all(v.colors for v in variants)
    color = next(c for c in variants[0].colors if c.id == "vf3_solar_ruby")
    assert color.hex is None and color.image_url.startswith("/vehicles/crawl/vf3/")
    assert color.source_id == "src_vf3_product_page_2026"
    vf8 = service.get_variant("vf8_eco")
    heroes = [a for a in vf8.assets if a.asset_type == "VEHICLE_DETAIL_HERO"]
    assert heroes and all(a.metadata_json["vehicle_id"] == "vf8" for a in heroes)
    assert all("vf8_all_new" not in a.url for a in vf8.assets)


@pytest.mark.parametrize("value", [None, "TBD", "1 Motor: 75,3<br/>2 Motor: 70", "", 0])
def test_unknown_and_optional_numbers_do_not_become_scalars(value):
    assert numeric(value) is None


def test_catalog_contract_rejects_wrong_vehicle_banner():
    data = build()
    asset = data["vehicles"][0]["variants"][0]["assets"][0]
    asset["metadata_json"]["vehicle_id"] = "unrelated"
    with pytest.raises(ValueError, match="wrong vehicle image"):
        CatalogDocument.model_validate(data)
