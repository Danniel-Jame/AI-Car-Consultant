from datetime import date, timedelta
from pathlib import Path

from sqlalchemy import func, select

from scripts.load_leads import load_lead_seed, read_lead_seed
from src.models.lead import Lead, LeadVehicle, TestDriveRequest
from src.models.session import ConversationMessage, SessionStateRecord
from src.models.user import CustomerProfileRecord, User
from src.services.catalog_loader import load_catalog_document, read_catalog_document


def test_lead_seed_loader_is_idempotent(db_session):
    load_catalog_document(db_session, read_catalog_document(Path("data/catalog/catalog_normalized.json")))
    document = read_lead_seed(Path("data/leads_seed.json"))
    assert len(document.leads) == 30

    first = load_lead_seed(db_session, document)
    second = load_lead_seed(db_session, document)

    assert first == {"created": 30, "updated": 0, "total": 30}
    assert second == {"created": 0, "updated": 30, "total": 30}
    assert db_session.scalar(select(func.count()).select_from(Lead)) == 30
    assert db_session.scalar(select(func.count()).select_from(SessionStateRecord)) == 30
    assert db_session.scalar(select(func.count()).select_from(LeadVehicle)) == 39
    assert set(db_session.scalars(select(Lead.status))) == {
        "new", "contacted", "scheduled", "qualified", "converted", "lost"}
    # Test drives are idempotent and dated relative to the load day.
    assert db_session.scalar(select(func.count()).select_from(TestDriveRequest)) == 13
    drive = db_session.get(TestDriveRequest, "td-lead-demo-012")
    assert drive.status == "requested"
    assert drive.requested_date == date.today() + timedelta(days=2)
    assert set(db_session.scalars(select(TestDriveRequest.status))) == {
        "requested", "scheduled", "completed", "cancelled"}
    # Every synthetic lead belongs to its own customer, as real leads do, so the
    # consultant lead view can open it; the seed customers cannot sign in.
    lead = db_session.get(Lead, "lead-demo-001")
    owner = db_session.get(User, lead.customer_id)
    assert owner is not None and owner.role == "customer"
    assert db_session.get(SessionStateRecord, lead.session_id).user_id == owner.id
    assert db_session.get(CustomerProfileRecord, owner.id).data["budget_max_vnd"] > 0
    assert db_session.scalar(select(func.count()).select_from(ConversationMessage)) == 90
    assert db_session.scalar(select(func.count()).select_from(User)) == 30
