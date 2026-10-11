"""Behavior event ingest (public, optional auth) + consultant insights."""

from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from src.database import get_db
from src.models.user import User
from src.services.auth import optional_customer, require_consultant
from src.services.behavior import (
    BehaviorValidationError,
    feature_vector,
    overview,
    record_event,
    summarize_session,
)

router = APIRouter(tags=["behavior"])


class BehaviorEventIn(BaseModel):
    event: str = Field(min_length=1, max_length=60)
    session_id: str | None = Field(default=None, max_length=100)
    vehicle_id: str | None = Field(default=None, max_length=100)
    variant_id: str | None = Field(default=None, max_length=100)
    part_id: str | None = Field(default=None, max_length=100)
    experience_mode: str | None = Field(default=None, max_length=20)
    metadata: dict[str, Any] = Field(default_factory=dict)


@router.post("/behavior/events", status_code=202)
def ingest_event(
    payload: BehaviorEventIn,
    user: User | None = Depends(optional_customer),
    db: Session = Depends(get_db),
) -> dict:
    """Accept one semantic behavior event. Validates vocabulary, strips PII."""
    try:
        record_event(
            db,
            user_id=user.id if user else None,
            session_id=payload.session_id,
            vehicle_id=payload.vehicle_id,
            variant_id=payload.variant_id,
            event_type=payload.event,
            part_id=payload.part_id,
            experience_mode=payload.experience_mode,
            metadata=payload.metadata,
        )
        db.commit()
    except BehaviorValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {"accepted": True}


consultant_router = APIRouter(prefix="/consultant/behavior", tags=["consultant"])


@consultant_router.get("/sessions/{session_id}/summary")
def session_summary(
    session_id: str,
    db: Session = Depends(get_db),
    _actor: User = Depends(require_consultant),
) -> dict:
    """Rule-based behavior profile for one session (consultant only)."""
    return summarize_session(db, session_id)


@consultant_router.get("/sessions/{session_id}/features")
def session_features(
    session_id: str,
    db: Session = Depends(get_db),
    _actor: User = Depends(require_consultant),
) -> dict:
    """Raw feature counters for future labeled modeling (no probability)."""
    return feature_vector(db, session_id)


@consultant_router.get("/overview")
def behavior_overview(
    days: int = 7,
    db: Session = Depends(get_db),
    _actor: User = Depends(require_consultant),
) -> dict:
    """Aggregate counts for the consultant dashboard (counts only)."""
    return overview(db, days=min(max(days, 1), 30))
