from pathlib import Path

import pytest
from sqlalchemy import func, select

from src.models.catalog import Vehicle, VehicleVariant
from src.models.catalog_schemas import CatalogDocument
from src.services.catalog_loader import load_catalog_document, read_catalog_document


def test_loader_is_idempotent(db_session):
    document = read_catalog_document(Path("data/catalog/catalog_seed.json"))

    first = load_catalog_document(db_session, document)
    second = load_catalog_document(db_session, document)

    assert first == second
    assert db_session.scalar(select(func.count()).select_from(Vehicle)) == 5
    assert db_session.scalar(select(func.count()).select_from(VehicleVariant)) == 7


def test_loader_dry_run_does_not_write(db_session):
    document = read_catalog_document(Path("data/catalog/catalog_seed.json"))

    load_catalog_document(db_session, document, dry_run=True)

    assert db_session.scalar(select(func.count()).select_from(Vehicle)) == 0


def test_loader_treats_document_as_complete_snapshot(db_session):
    demo = read_catalog_document(Path("data/catalog/vehicles.json"))
    official = read_catalog_document(Path("data/catalog/catalog_seed.json"))
    load_catalog_document(db_session, demo)

    load_catalog_document(db_session, official)

    assert db_session.get(Vehicle, "vehicle-x8") is None
    assert db_session.get(VehicleVariant, "variant-x8-premium") is None
    assert db_session.scalar(select(func.count()).select_from(Vehicle)) == 5
    assert db_session.scalar(select(func.count()).select_from(VehicleVariant)) == 7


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
