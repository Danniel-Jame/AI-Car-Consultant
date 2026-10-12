from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from src.database import get_db
from src.models.catalog_schemas import CompareRequest, CompareResponse
from src.models.session import ConversationMessage, SessionStateRecord, SessionVariant
from src.models.session_schemas import SessionState, SessionStateInput
from src.models.user import User
from src.services.auth import require_customer
from src.services.catalog import CatalogNotFoundError, CatalogService, CatalogValidationError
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


@router.get("", response_model=list[dict])
def list_sessions(
    current_user: User = Depends(require_customer),
    db: Session = Depends(get_db),
) -> list[dict]:
    sessions = list(db.scalars(
        select(SessionStateRecord)
        .where(SessionStateRecord.user_id == current_user.id)
        .order_by(SessionStateRecord.updated_at.desc())
        .limit(30)
    ).all())
    result = []
    for s in sessions:
        first_msg = db.scalar(
            select(ConversationMessage.content)
            .where(ConversationMessage.session_id == s.session_id, ConversationMessage.role == "user")
            .order_by(ConversationMessage.created_at.asc())
            .limit(1)
        )
        msg_count = db.scalar(
            select(func.count(ConversationMessage.id))
            .where(ConversationMessage.session_id == s.session_id)
        ) or 0
        if msg_count > 0:
            title = (first_msg[:60] + "...") if first_msg and len(first_msg) > 60 else (first_msg or "Cuộc trò chuyện mới")
            result.append({
                "session_id": s.session_id,
                "title": title,
                "created_at": s.created_at.isoformat() if s.created_at else None,
                "updated_at": s.updated_at.isoformat() if s.updated_at else None,
                "message_count": msg_count,
            })
    return result


@router.get("/{session_id}/messages", response_model=list[dict])
def get_session_messages(
    session_id: Annotated[str, Path(min_length=1, max_length=100)],
    current_user: User = Depends(require_customer),
    db: Session = Depends(get_db),
) -> list[dict]:
    session = db.get(SessionStateRecord, session_id)
    if session is None or session.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Session not found")
    messages = list(db.scalars(
        select(ConversationMessage)
        .where(ConversationMessage.session_id == session_id)
        .order_by(ConversationMessage.created_at.asc())
    ).all())
    return [
        {
            "id": m.id,
            "role": m.role,
            "content": m.content,
            "timestamp": m.created_at.isoformat() if m.created_at else None,
        }
        for m in messages
    ]


@router.delete("/{session_id}")
def delete_session(
    session_id: Annotated[str, Path(min_length=1, max_length=100)],
    current_user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    session = db.get(SessionStateRecord, session_id)
    if session is None or session.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Session not found")
    db.execute(delete(ConversationMessage).where(ConversationMessage.session_id == session_id))
    db.execute(delete(SessionVariant).where(SessionVariant.session_id == session_id))
    db.delete(session)
    db.commit()
    return {"ok": True, "deleted_session_id": session_id}


@router.post("/{session_id}/compare", response_model=CompareResponse)
def compare_for_session(session_id: str, request: CompareRequest,
                        user: User = Depends(require_customer), db: Session = Depends(get_db)) -> CompareResponse:
    try:
        SessionService(db).get(session_id, user_id=user.id)
        return CatalogService(db).compare(request.variant_ids, ProfileService(db).get(user.id))
    except SessionNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Session not found") from exc
    except CatalogNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except CatalogValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

