from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path

from src.models.session_schemas import SessionState, SessionStateInput
from src.services.session import SessionNotFoundError, SessionService, session_service

router = APIRouter(prefix="/sessions", tags=["sessions"])


def get_session_service() -> SessionService:
    return session_service


@router.put("/{session_id}", response_model=SessionState)
def save_session(
    session_id: Annotated[str, Path(min_length=1, max_length=100)],
    state: SessionStateInput,
    service: Annotated[SessionService, Depends(get_session_service)],
) -> SessionState:
    return service.save(session_id, state)


@router.get("/{session_id}", response_model=SessionState)
def get_session(
    session_id: Annotated[str, Path(min_length=1, max_length=100)],
    service: Annotated[SessionService, Depends(get_session_service)],
) -> SessionState:
    try:
        return service.get(session_id)
    except SessionNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
