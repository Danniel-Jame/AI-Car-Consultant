"""Pydantic schemas for /feedback endpoints."""
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class FeedbackCreate(BaseModel):
    """Payload submitted by the frontend after each assistant message."""

    session_id: str = Field(min_length=1, max_length=100)
    message_id: str = Field(min_length=1, max_length=50)
    rating: Literal["up", "down"]
    comment: str | None = Field(default=None, max_length=1000)


class FeedbackRead(BaseModel):
    id: str
    session_id: str
    user_id: str | None
    message_id: str
    rating: str
    comment: str | None
    created_at: datetime

    model_config = {"from_attributes": True}


class FeedbackSummary(BaseModel):
    total: int
    up: int
    down: int
    satisfaction_rate: float
    recent: list[FeedbackRead]
