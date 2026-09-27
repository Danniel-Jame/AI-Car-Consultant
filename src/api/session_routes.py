from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path
from sqlalchemy.orm import Session

from src.database import get_db
from src.models.session_schemas import SessionState, SessionStateInput
from src.services.session import SessionNotFoundError, SessionService, SessionVariantNotFoundError
from src.services.auth import get_current_user
from src.models.user import User

router = APIRouter(prefix="/sessions", tags=["sessions"])


def get_session_service(db: Session = Depends(get_db)) -> SessionService:
    return SessionService(db)


@router.put("/{session_id}", response_model=SessionState)
def save_session(
    session_id: Annotated[str, Path(min_length=1, max_length=100)],
    state: SessionStateInput,
    service: Annotated[SessionService, Depends(get_session_service)],
    current_user: User = Depends(get_current_user),
) -> SessionState:
    try:
        # A user can only save to their own session.
        # Consultants can bypass this check if they were directly calling this (though normally they wouldn't).
        user_id = current_user.id if current_user.role == "customer" else None
        return service.save(session_id, state, user_id=user_id)
    except SessionVariantNotFoundError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except SessionNotFoundError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc


@router.get("/{session_id}", response_model=SessionState)
def get_session(
    session_id: Annotated[str, Path(min_length=1, max_length=100)],
    service: Annotated[SessionService, Depends(get_session_service)],
    current_user: User = Depends(get_current_user),
) -> SessionState:
    try:
        # A user can only get their own session. Consultant can get any.
        user_id = current_user.id if current_user.role == "customer" else None
        return service.get(session_id, user_id=user_id)
    except SessionNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
