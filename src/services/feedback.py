"""Feedback service: persist + summarize user ratings of assistant messages."""
from __future__ import annotations

import uuid
from collections import Counter
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from src.models.feedback import MessageFeedback
from src.models.feedback_schemas import FeedbackCreate, FeedbackRead, FeedbackSummary


class FeedbackService:
    def __init__(self, db: Session) -> None:
        self.db = db

    def create(self, payload: FeedbackCreate, user_id: str | None) -> FeedbackRead:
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
        counter = Counter(r.rating for r in rows)
        total = len(rows)
        up = counter.get("up", 0)
        down = counter.get("down", 0)
        rate = (up / total) if total else 0.0
        return FeedbackSummary(
            total=total,
            up=up,
            down=down,
            satisfaction_rate=round(rate, 3),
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
