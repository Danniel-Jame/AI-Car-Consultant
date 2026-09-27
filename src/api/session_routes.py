from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path
from sqlalchemy.orm import Session

from src.database import get_db
from src.models.session_schemas import SessionState, SessionStateInput
from src.services.session import SessionNotFoundError, SessionService, SessionVariantNotFoundError

router = APIRouter(prefix="/sessions", tags=["sessions"])


def get_session_service(db: Session = Depends(get_db)) -> SessionService:
    return SessionService(db)


@router.put("/{session_id}", response_model=SessionState)
def save_session(
    session_id: Annotated[str, Path(min_length=1, max_length=100)],
    state: SessionStateInput,
    service: Annotated[SessionService, Depends(get_session_service)],
) -> SessionState:
    try:
        return service.save(session_id, state)
    except SessionVariantNotFoundError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("/{session_id}", response_model=SessionState)
def get_session(
    session_id: Annotated[str, Path(min_length=1, max_length=100)],
    service: Annotated[SessionService, Depends(get_session_service)],
) -> SessionState:
    try:
        return service.get(session_id)
    except SessionNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
