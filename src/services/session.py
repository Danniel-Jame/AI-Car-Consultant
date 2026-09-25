from datetime import UTC, datetime
from threading import RLock

from src.models.session_schemas import SessionState, SessionStateInput


class SessionNotFoundError(LookupError):
    pass


class SessionService:
    """Process-local session storage for recommendation context."""

    def __init__(self):
        self._states: dict[str, SessionState] = {}
        self._lock = RLock()

    def save(self, session_id: str, state: SessionStateInput) -> SessionState:
        stored = SessionState(
            session_id=session_id,
            updated_at=datetime.now(UTC),
            **state.model_dump(),
        )
        with self._lock:
            self._states[session_id] = stored
        return stored.model_copy(deep=True)

    def get(self, session_id: str) -> SessionState:
        with self._lock:
            state = self._states.get(session_id)
        if state is None:
            raise SessionNotFoundError(f"session '{session_id}' was not found")
        return state.model_copy(deep=True)


session_service = SessionService()
