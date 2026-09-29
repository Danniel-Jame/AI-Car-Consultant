"""POST /feedback + GET /feedback/summary for the chat response feedback loop."""
from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from src.database import get_db
from src.models.feedback_schemas import FeedbackCreate, FeedbackRead, FeedbackSummary
from src.models.user import User
from src.services.auth import require_consultant, require_customer
from src.services.feedback import FeedbackService

router = APIRouter(prefix="/feedback", tags=["feedback"])


@router.post("", response_model=FeedbackRead, status_code=201)
def submit_feedback(
    payload: FeedbackCreate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(require_customer)],
) -> FeedbackRead:
    """Customer submits a thumbs up/down (and optional comment) for an assistant message."""
    try:
        return FeedbackService(db).create(payload, user_id=current_user.id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail="Session not found") from exc


@router.get("/summary", response_model=FeedbackSummary)
def feedback_summary(
    db: Annotated[Session, Depends(get_db)],
    limit: int = Query(default=50, ge=1, le=500),
    _consultant: User = Depends(require_consultant),
) -> FeedbackSummary:
    """Aggregate ratings without exposing other customers' comments."""
    summary = FeedbackService(db).summary(limit=limit)
    return summary.model_copy(update={"recent": []})
