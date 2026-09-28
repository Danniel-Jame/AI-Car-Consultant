from sqlalchemy import func, select
from sqlalchemy.orm import sessionmaker

from src.models.session import SessionVariant
from src.models.session_schemas import SessionStateInput
from src.services.session import SessionService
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
