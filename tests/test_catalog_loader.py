import json
from pathlib import Path

import pytest
from sqlalchemy import func, select

from src.models.catalog import Vehicle, VehicleVariant
from src.models.catalog_schemas import CatalogDocument
from src.services.catalog_loader import load_catalog_document, read_catalog_document


def test_loader_is_idempotent(db_session):
    document = read_catalog_document(Path("data/catalog/vehicles.json"))

    first = load_catalog_document(db_session, document)
    second = load_catalog_document(db_session, document)

    assert first == second
    assert db_session.scalar(select(func.count()).select_from(Vehicle)) == 4
    assert db_session.scalar(select(func.count()).select_from(VehicleVariant)) == 4


def test_loader_dry_run_does_not_write(db_session):
    document = read_catalog_document(Path("data/catalog/vehicles.json"))

    load_catalog_document(db_session, document, dry_run=True)

    assert db_session.scalar(select(func.count()).select_from(Vehicle)) == 0


def test_catalog_document_rejects_unknown_source():
    raw = json.loads(Path("data/catalog/vehicles.json").read_text(encoding="utf-8"))
    raw["vehicles"][0]["variants"][0]["facts"][0]["source_id"] = "missing-source"

    with pytest.raises(ValueError, match="unknown source_id"):
        CatalogDocument.model_validate(raw)


def test_catalog_document_rejects_invalid_price():
    raw = json.loads(Path("data/catalog/vehicles.json").read_text(encoding="utf-8"))
    raw["vehicles"][0]["variants"][0]["price_vnd"] = -1

    with pytest.raises(ValueError):
        CatalogDocument.model_validate(raw)
