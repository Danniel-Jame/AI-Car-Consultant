from pathlib import Path

from sqlalchemy import func, select

from scripts.load_leads import load_lead_seed, read_lead_seed
from src.models.lead import Lead
from src.models.session import SessionStateRecord


def test_lead_seed_loader_is_idempotent(seeded_catalog):
    document = read_lead_seed(Path("data/leads_seed.json"))

    first = load_lead_seed(seeded_catalog, document)
    second = load_lead_seed(seeded_catalog, document)

    assert first == {"created": 4, "updated": 0, "total": 4}
    assert second == {"created": 0, "updated": 4, "total": 4}
    assert seeded_catalog.scalar(select(func.count()).select_from(Lead)) == 4
    assert seeded_catalog.scalar(select(func.count()).select_from(SessionStateRecord)) == 4
    assert set(seeded_catalog.scalars(select(Lead.status))) == {"new", "contacted", "scheduled"}
