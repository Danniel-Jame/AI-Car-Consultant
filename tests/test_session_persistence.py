from sqlalchemy import func, select
from sqlalchemy.orm import sessionmaker

from src.models.lead import Lead
from src.models.lead_schemas import LeadCreate, LeadStatus
from src.models.session import SessionVariant
from src.models.session_schemas import SessionStateInput
from src.models.user import User, UserRole
from src.services.lead import LeadService
from src.services.session import SessionService
from src.services.staff_notifications import claim_lead
from tests.vinfast_catalog import VF7_PLUS_ID, VF8_ECO_ID


def test_session_survives_service_and_database_session_recreation(seeded_catalog, db_session):
    session_id = "session-persistence-test"
    payload = SessionStateInput(
        customer_profile={"budget_max_vnd": 900_000_000, "usage": "urban"},
        selected_variant_ids=[VF8_ECO_ID],
        recommended_variant_ids=[VF8_ECO_ID, VF7_PLUS_ID],
        compare_variant_ids=[VF8_ECO_ID, VF7_PLUS_ID],
    )
    SessionService(db_session).save(session_id, payload)
    assert db_session.scalar(select(func.count()).select_from(SessionVariant)) == 5

    recreated_factory = sessionmaker(bind=db_session.get_bind(), autoflush=False, expire_on_commit=False)
    with recreated_factory() as recreated_database_session:
        restored = SessionService(recreated_database_session).get(session_id)

    assert restored.session_id == session_id
    assert restored.customer_profile == payload.customer_profile
    assert restored.selected_variant_ids == payload.selected_variant_ids
    assert restored.recommended_variant_ids == payload.recommended_variant_ids
    assert restored.compare_variant_ids == payload.compare_variant_ids


def test_customer_session_and_lead_survive_database_session_recreation(seeded_catalog, db_session):
    customer = User(id="persist-customer", username="persist-customer", password_hash="test",
                    role=UserRole.CUSTOMER)
    consultant = User(id="persist-consultant", username="persist-consultant", password_hash="test",
                      role=UserRole.CONSULTANT)
    db_session.add_all([customer, consultant])
    db_session.commit()
    session_id = "persist-lead-session"
    SessionService(db_session).save(session_id, SessionStateInput(
        customer_profile={"budget_max_vnd": 900_000_000, "daily_distance_km": 40},
        selected_variant_ids=[VF8_ECO_ID]), user_id=customer.id)
    lead = LeadService(db_session).create(LeadCreate(name="Persistence Demo", phone="0900000120",
        session_id=session_id, interested_vehicle_ids=["model-x8"]))
    claim_lead(db_session, lead.lead_id, consultant)
    LeadService(db_session).update_status(lead.lead_id, LeadStatus.CONSULTED, consultant_id=consultant.id,
                                          classification="hot")

    recreated_factory = sessionmaker(bind=db_session.get_bind(), autoflush=False, expire_on_commit=False)
    with recreated_factory() as fresh:
        restored = SessionService(fresh).get(session_id, user_id=customer.id)
        persisted_lead = fresh.get(Lead, lead.lead_id)
        assert restored.customer_profile.daily_distance_km == 40
        assert restored.selected_variant_ids == [VF8_ECO_ID]
        assert persisted_lead.session_id == session_id
        assert persisted_lead.status == "consulted"
        assert persisted_lead.classification == "hot"
        assert persisted_lead.consultant_id == consultant.id
