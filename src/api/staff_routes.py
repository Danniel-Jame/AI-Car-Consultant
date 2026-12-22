"""Staff portal notifications: list, mark read, live stream (SSE), claim a lead."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from src.database import get_db
from src.models.lead_schemas import LeadResponse
from src.models.user import User, UserRole
from src.services.auth import require_consultant, require_staff
from src.services.realtime import broker, event_stream
from src.services.staff_notifications import (
    LeadAlreadyClaimedError,
    LeadNotOfferedError,
    claim_lead,
    list_for,
    mark_read,
    open_pool_for,
    publish_lead,
)

router = APIRouter(prefix="/staff", tags=["staff"])


class MarkReadRequest(BaseModel):
    # Omitted: mark every notification read.
    ids: Annotated[list[str] | None, Field(max_length=200)] = None


@router.get("/notifications")
def list_notifications(db: Session = Depends(get_db), user: User = Depends(require_staff)) -> dict:
    return list_for(db, user.id, is_admin=user.role == UserRole.ADMIN)


@router.post("/notifications/read")
def read_notifications(payload: MarkReadRequest, db: Session = Depends(get_db),
                       user: User = Depends(require_staff)) -> dict:
    return {"unread": mark_read(db, user.id, payload.ids)}


@router.get("/notifications/stream")
async def notification_stream(request: Request, db: Session = Depends(get_db),
                              user: User = Depends(require_staff)) -> StreamingResponse:
    """Server-sent events for this staff member. The client reloads the list on (re)connect."""
    user_id = user.id
    # The stream may stay open for hours: hand the DB connection back now.
    db.close()
    sub = broker.subscribe(user_id)
    return StreamingResponse(
        event_stream(sub, request.is_disconnected),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no"},
    )


@router.get("/leads/pool")
def lead_pool(db: Session = Depends(get_db), user: User = Depends(require_staff)) -> dict:
    """Leads waiting for an owner: a consultant's open offers, an admin's leads to assign."""
    return open_pool_for(db, user.id, is_admin=user.role == UserRole.ADMIN)


@router.post("/leads/{lead_id}/claim", response_model=LeadResponse)
def claim(lead_id: str, db: Session = Depends(get_db), user: User = Depends(require_consultant)) -> LeadResponse:
    """First consultant of the lead's pool to call this becomes its owner."""
    try:
        lead = claim_lead(db, lead_id, user)
    except LeadNotOfferedError as exc:
        raise HTTPException(status_code=404, detail="Lead không có trong danh sách được giao cho bạn.") from exc
    except LeadAlreadyClaimedError as exc:
        publish_lead(db, lead_id)
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    publish_lead(db, lead_id)
    return LeadResponse.model_validate(lead)
