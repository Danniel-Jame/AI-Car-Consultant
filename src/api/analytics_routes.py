"""Aggregate sales funnel, without customer contact details."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from src.database import get_db
from src.models.user import User
from src.services.analytics import conversion_metrics, daily_trend
from src.services.auth import require_consultant

router = APIRouter(prefix="/consultant/analytics", tags=["consultant"])


@router.get("/conversion")
def conversion(db: Session = Depends(get_db), actor: User = Depends(require_consultant)) -> dict:
    return conversion_metrics(db, consultant_id=actor.id)


@router.get("/trend")
def trend(days: int = Query(30, ge=7, le=90), db: Session = Depends(get_db),
          actor: User = Depends(require_consultant)) -> list[dict]:
    """Per-day new leads and test-drive requests for the signed-in consultant."""
    return daily_trend(db, consultant_id=actor.id, days=days)
