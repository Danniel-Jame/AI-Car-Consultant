from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from src.database import get_session_factory
from src.models.catalog import VehicleVariant
from src.models.session import SessionStateRecord, SessionVariant
from src.models.session_schemas import SessionState, SessionStateInput


class SessionNotFoundError(LookupError):
    pass


class SessionVariantNotFoundError(ValueError):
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
            agent_stage=record.agent_stage,
            selected_variant_ids=record.selected_variant_ids,
            recommended_variant_ids=record.recommended_variant_ids,
            compare_variant_ids=record.compare_variant_ids,
            updated_at=record.updated_at,
        )

    def save(self, session_id: str, state: SessionStateInput, user_id: str | None = None) -> SessionState:
        now = datetime.now(UTC)
        values = state.model_dump(mode="json")
        with self._database_session() as session:
            roles = {"selected": values["selected_variant_ids"],
                     "recommended": values["recommended_variant_ids"],
                     "compare": values["compare_variant_ids"]}
            requested = {variant_id for ids in roles.values() for variant_id in ids}
            known = set(session.scalars(select(VehicleVariant.id).where(VehicleVariant.id.in_(requested))))
            if requested - known:
                raise SessionVariantNotFoundError(f"unknown variants: {', '.join(sorted(requested - known))}")
            record = session.get(SessionStateRecord, session_id)
            if record is None:
                record = SessionStateRecord(session_id=session_id, user_id=user_id, created_at=now, **values)
                session.add(record)
            else:
                if user_id and record.user_id != user_id:
                    raise SessionNotFoundError("Not permitted to modify this session")
                for key, value in values.items():
                    setattr(record, key, value)
            record.updated_at = now
            session.flush()
            session.execute(delete(SessionVariant).where(SessionVariant.session_id == session_id))
            for role, ids in roles.items():
                for variant_id in set(ids):
                    session.add(SessionVariant(session_id=session_id, variant_id=variant_id, role=role))
            session.commit()
            session.refresh(record)
            return self._to_state(record)

    def get(self, session_id: str, user_id: str | None = None) -> SessionState:
        with self._database_session() as session:
            record = session.get(SessionStateRecord, session_id)
            if record is None:
                raise SessionNotFoundError(f"session '{session_id}' was not found")
            if user_id and record.user_id != user_id:
                raise SessionNotFoundError("Not permitted to access this session")
            return self._to_state(record)

    def set_stage(self, session_id: str, user_id: str, stage: str) -> None:
        with self._database_session() as session:
            record = session.get(SessionStateRecord, session_id)
            if record is None or record.user_id != user_id:
                raise SessionNotFoundError("Session not found")
            record.agent_stage = stage
            record.updated_at = datetime.now(UTC)
            session.commit()


session_service = SessionService()
