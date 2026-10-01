"""Aggregate sales funnel, without customer contact details."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from src.database import get_db
from src.models.user import User
from src.services.analytics import conversion_metrics
from src.services.auth import require_consultant

router = APIRouter(prefix="/consultant/analytics", tags=["consultant"])


@router.get("/conversion")
def conversion(db: Session = Depends(get_db), actor: User = Depends(require_consultant)) -> dict:
    return conversion_metrics(db, consultant_id=actor.id)
