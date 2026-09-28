from pathlib import Path

from sqlalchemy import func, select

from scripts.load_leads import load_lead_seed, read_lead_seed
from src.models.lead import Lead, LeadVehicle
from src.models.session import SessionStateRecord
from src.services.catalog_loader import load_catalog_document, read_catalog_document


def test_lead_seed_loader_is_idempotent(db_session):
    load_catalog_document(db_session, read_catalog_document(Path("data/catalog/catalog_normalized.json")))
    document = read_lead_seed(Path("data/leads_seed.json"))
    assert len(document.leads) >= 5

    first = load_lead_seed(db_session, document)
    second = load_lead_seed(db_session, document)

    assert first == {"created": 5, "updated": 0, "total": 5}
    assert second == {"created": 0, "updated": 5, "total": 5}
    assert db_session.scalar(select(func.count()).select_from(Lead)) == 5
    assert db_session.scalar(select(func.count()).select_from(SessionStateRecord)) == 5
    assert db_session.scalar(select(func.count()).select_from(LeadVehicle)) == 8
    assert set(db_session.scalars(select(Lead.status))) == {"new", "contacted", "scheduled"}
