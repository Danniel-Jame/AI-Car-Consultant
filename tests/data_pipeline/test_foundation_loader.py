from pathlib import Path

from sqlalchemy import func, select

from src.models.catalog import Feature, VariantFeature, Vehicle
from src.models.foundation import Color, DocumentChunk, PartFeature, Price, Warranty
from src.services.catalog_loader import load_catalog_document, read_catalog_document
from src.services.foundation_loader import load_foundation


def test_normalized_loader_is_idempotent(db_session):
    catalog = read_catalog_document(Path("data/catalog/catalog_normalized.json"))
    snapshots = []
    for _ in range(2):
        load_catalog_document(db_session, catalog, commit=False)
        load_foundation(db_session)
        snapshots.append(tuple(db_session.scalar(select(func.count()).select_from(model)) for model in
                               (Vehicle, Feature, VariantFeature, PartFeature, Color, Price, Warranty, DocumentChunk)))
    assert snapshots[0] == snapshots[1]
    assert snapshots[0][0] == 20
    assert snapshots[0][4] == 106
    assert snapshots[0][5] == 30
    assert db_session.scalar(select(func.count()).select_from(VariantFeature)
                             .where(VariantFeature.available.is_(None))) > 0
