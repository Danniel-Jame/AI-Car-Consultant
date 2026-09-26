from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime

from sqlalchemy.orm import Session

from src.database import get_session_factory
from src.models.session import SessionStateRecord
from src.models.session_schemas import SessionState, SessionStateInput


class SessionNotFoundError(LookupError):
    pass


class SessionService:
    """Persist recommendation context without exposing storage details to callers."""

    def __init__(self, session: Session | None = None):
        self._session = session

    @contextmanager
    def _database_session(self) -> Iterator[Session]:
        if self._session is not None:
            yield self._session
            return
        with get_session_factory()() as session:
            yield session

    @staticmethod
    def _to_state(record: SessionStateRecord) -> SessionState:
        return SessionState(
            session_id=record.session_id,
            customer_profile=record.customer_profile,
            selected_variant_ids=record.selected_variant_ids,
            recommended_variant_ids=record.recommended_variant_ids,
            compare_variant_ids=record.compare_variant_ids,
            updated_at=record.updated_at,
        )

    def save(self, session_id: str, state: SessionStateInput) -> SessionState:
        now = datetime.now(UTC)
        values = state.model_dump(mode="json")
        with self._database_session() as session:
            record = session.get(SessionStateRecord, session_id)
            if record is None:
                record = SessionStateRecord(session_id=session_id, created_at=now, **values)
                session.add(record)
            else:
                for key, value in values.items():
                    setattr(record, key, value)
            record.updated_at = now
            session.commit()
            session.refresh(record)
            return self._to_state(record)

    def get(self, session_id: str) -> SessionState:
        with self._database_session() as session:
            record = session.get(SessionStateRecord, session_id)
            if record is None:
                raise SessionNotFoundError(f"session '{session_id}' was not found")
            return self._to_state(record)


session_service = SessionService()
