"""Feedback service: persist + summarize user ratings of assistant messages."""
from __future__ import annotations

import uuid
from collections import Counter

from sqlalchemy import select
from sqlalchemy.orm import Session

from src.models.feedback import MessageFeedback
from src.models.feedback_schemas import FeedbackCreate, FeedbackRead, FeedbackSummary
from src.models.session import SessionStateRecord

# Valid rating values — keep in sync with FeedbackCreate.rating (Literal["up","down"])
_VALID_RATINGS: frozenset[str] = frozenset({"up", "down"})


def _compute_rate(rows: list[MessageFeedback]) -> tuple[int, int, int, float]:
    """Aggregate (up_count, down_count, total, satisfaction_rate) over feedback rows.

    Single source of truth — used by both ``summary()`` (global) and any future
    per-session aggregation. Invalid rating values (anything outside ``up`` /
    ``down``) are silently dropped from the rate numerator/denominator is NOT
    incremented for them, so a polluted row can't drag satisfaction_rate down.
    """
    counter = Counter(r.rating for r in rows if r.rating in _VALID_RATINGS)
    total_valid = sum(counter.values())
    up = counter.get("up", 0)
    down = counter.get("down", 0)
    rate = (up / total_valid) if total_valid else 0.0
    return up, down, total_valid, round(rate, 3)


class FeedbackService:
    def __init__(self, db: Session) -> None:
        self.db = db

    def create(self, payload: FeedbackCreate, user_id: str | None) -> FeedbackRead:
        session = self.db.get(SessionStateRecord, payload.session_id)
        if session is None or session.user_id != user_id:
            raise LookupError("Session not found")
        record = MessageFeedback(
            id=f"fb_{uuid.uuid4().hex[:16]}",
            session_id=payload.session_id,
            user_id=user_id,
            message_id=payload.message_id,
            rating=payload.rating,
            comment=payload.comment,
        )
        self.db.add(record)
        self.db.commit()
        self.db.refresh(record)
        return FeedbackRead.model_validate(record)

    def summary(self, limit: int = 50) -> FeedbackSummary:
        rows = self.db.execute(
            select(MessageFeedback).order_by(MessageFeedback.created_at.desc()).limit(limit)
        ).scalars().all()
        up, down, total, rate = _compute_rate(list(rows))
        return FeedbackSummary(
            total=total,
            up=up,
            down=down,
            satisfaction_rate=rate,
            recent=[FeedbackRead.model_validate(r) for r in rows],
        )

    def for_session(self, session_id: str, limit: int = 100) -> list[FeedbackRead]:
        rows = self.db.execute(
            select(MessageFeedback)
            .where(MessageFeedback.session_id == session_id)
            .order_by(MessageFeedback.created_at.desc())
            .limit(limit)
        ).scalars().all()
        return [FeedbackRead.model_validate(r) for r in rows]

    def session_rate(self, session_id: str, limit: int = 100) -> tuple[int, int, int, float]:
        """Per-session satisfaction summary. Same shape as the global summary
        but without materializing FeedbackRead objects — handy for aggregation
        callers that only need counts/rate. Demonstrates the shared helper."""
        rows = self.db.execute(
            select(MessageFeedback)
            .where(MessageFeedback.session_id == session_id)
            .order_by(MessageFeedback.created_at.desc())
            .limit(limit)
        ).scalars().all()
        return _compute_rate(list(rows))
