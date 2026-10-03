from pathlib import Path

import pytest
from sqlalchemy import func, select

from src.models.catalog import Vehicle, VehicleVariant
from src.models.catalog_schemas import CatalogDocument
from src.services.catalog_loader import load_catalog_document, read_catalog_document
from tests.vinfast_catalog import (
    VF5_NAME,
    VF6_NAME,
    VF7_NAME,
    VF8_ID,
    VF8_NAME,
    VF9_NAME,
    VINFAST_BRAND,
)


def test_loader_is_idempotent(db_session):
    document = read_catalog_document(Path("data/catalog/catalog_seed.json"))

    first = load_catalog_document(db_session, document)
    second = load_catalog_document(db_session, document)

    assert first == second
    assert db_session.scalar(select(func.count()).select_from(Vehicle)) == 5
    assert db_session.scalar(select(func.count()).select_from(VehicleVariant)) == 7
    assert set(db_session.scalars(select(Vehicle.brand))) == {VINFAST_BRAND}
    vf8 = db_session.get(Vehicle, VF8_ID)
    assert vf8 is not None
    assert (vf8.brand, vf8.name) == (VINFAST_BRAND, VF8_NAME)


def test_loader_dry_run_does_not_write(db_session):
    document = read_catalog_document(Path("data/catalog/catalog_seed.json"))

    load_catalog_document(db_session, document, dry_run=True)

    assert db_session.scalar(select(func.count()).select_from(Vehicle)) == 0


def test_loader_treats_document_as_complete_snapshot(db_session):
    official = read_catalog_document(Path("data/catalog/catalog_seed.json"))
    previous_vinfast_snapshot = official.model_copy(deep=True)
    retired_vf3 = previous_vinfast_snapshot.vehicles[0]
    retired_vf3.id = "model-vf3-retired"
    retired_vf3.slug = "vinfast-vf3-retired"
    retired_vf3.name = "VF 3"
    retired_vf3.variants[0].id = "variant-vf3-retired"
    retired_vf3.variants[0].slug = "vinfast-vf3-retired"
    retired_vf3.variants[0].name = "VF 3"
    for fact in retired_vf3.variants[0].facts:
        fact.id = fact.id.replace("variant-x5-plus", "variant-vf3-retired")
    load_catalog_document(db_session, previous_vinfast_snapshot)

    load_catalog_document(db_session, official)

    assert db_session.get(Vehicle, "model-vf3-retired") is None
    assert db_session.get(VehicleVariant, "variant-vf3-retired") is None
    assert db_session.scalar(select(func.count()).select_from(Vehicle)) == 5
    assert db_session.scalar(select(func.count()).select_from(VehicleVariant)) == 7
    assert {vehicle.name for vehicle in db_session.scalars(select(Vehicle))} == {
        VF5_NAME,
        VF6_NAME,
        VF7_NAME,
        VF8_NAME,
        VF9_NAME,
    }


def test_loader_purges_superseded_facts_for_served_variants(db_session):
    from datetime import UTC, datetime

    from src.models.catalog import CatalogFact

    document = read_catalog_document(Path("data/catalog/catalog_seed.json"))
    load_catalog_document(db_session, document)
    variant_id = document.vehicles[0].variants[0].id
    fact = document.vehicles[0].variants[0].facts[0]
    legacy = CatalogFact(
        id="legacy-unprefixed-fact",
        vehicle_variant_id=variant_id,
        attribute=fact.attribute,
        value_numeric=1,
        unit=fact.unit,
        source_id=fact.source_id,
        effective_from=datetime.now(UTC),
        last_verified_at=datetime.now(UTC),
        verification_status="verified",
    )
    db_session.add(legacy)
    db_session.flush()

    load_catalog_document(db_session, document)

    assert db_session.get(CatalogFact, "legacy-unprefixed-fact") is None
    assert db_session.get(CatalogFact, fact.id) is not None


def test_catalog_document_rejects_unknown_source():
    raw = read_catalog_document(Path("data/catalog/catalog_seed.json")).model_dump(mode="json")
    raw["vehicles"][0]["variants"][0]["facts"][0]["source_id"] = "missing-source"

    with pytest.raises(ValueError, match="unknown source_id"):
        CatalogDocument.model_validate(raw)


def test_catalog_document_rejects_invalid_price():
    raw = read_catalog_document(Path("data/catalog/catalog_seed.json")).model_dump(mode="json")
    raw["vehicles"][0]["variants"][0]["price_vnd"] = -1

    with pytest.raises(ValueError):
        CatalogDocument.model_validate(raw)
