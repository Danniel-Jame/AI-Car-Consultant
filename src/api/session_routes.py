from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path
from sqlalchemy.orm import Session

from src.database import get_db
from src.models.session import SessionStateRecord
from src.models.session_schemas import SessionState, SessionStateInput
from src.models.user import User
from src.services.auth import require_customer
from src.services.profile import ProfileService
from src.services.session import SessionNotFoundError, SessionService, SessionVariantNotFoundError

router = APIRouter(prefix="/sessions", tags=["sessions"])


def get_session_service(db: Session = Depends(get_db)) -> SessionService:
    return SessionService(db)


@router.put("/{session_id}", response_model=SessionState)
def save_session(
    session_id: Annotated[str, Path(min_length=1, max_length=100)],
    state: SessionStateInput,
    service: Annotated[SessionService, Depends(get_session_service)],
    current_user: User = Depends(require_customer),
    db: Session = Depends(get_db),
) -> SessionState:
    try:
        existing = db.get(SessionStateRecord, session_id)
        if existing is not None and existing.user_id != current_user.id:
            raise SessionNotFoundError("Not permitted to modify this session")
        if state.customer_profile is not None:
            profile = ProfileService(db).update(current_user.id, state.customer_profile.model_dump(exclude_unset=True, mode="json"))
            state = state.model_copy(update={"customer_profile": profile})
        else:
            state = state.model_copy(update={"customer_profile": ProfileService(db).get(current_user.id)})
        return service.save(session_id, state, user_id=current_user.id)
    except SessionVariantNotFoundError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except SessionNotFoundError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc


@router.get("/{session_id}", response_model=SessionState)
def get_session(
    session_id: Annotated[str, Path(min_length=1, max_length=100)],
    service: Annotated[SessionService, Depends(get_session_service)],
    current_user: User = Depends(require_customer),
    db: Session = Depends(get_db),
) -> SessionState:
    try:
        result = service.get(session_id, user_id=current_user.id)
        return result.model_copy(update={"customer_profile": ProfileService(db).get(current_user.id)})
    except SessionNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
