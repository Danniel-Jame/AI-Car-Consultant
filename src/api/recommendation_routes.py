from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from src.database import get_db
from src.models.recommendation_schemas import CustomerProfile, RecommendationResponse
from src.models.user import User
from src.services.auth import require_customer
from src.services.two_stage_recommender import TwoStageRecommender

router = APIRouter(tags=["recommendations"])


def get_recommendation_service(db: Session = Depends(get_db)) -> TwoStageRecommender:
    return TwoStageRecommender(db)


@router.post("/recommendations", response_model=RecommendationResponse)
def recommend(
    profile: CustomerProfile,
    service: Annotated[TwoStageRecommender, Depends(get_recommendation_service)],
    _customer: User = Depends(require_customer),
) -> RecommendationResponse:
    return service.recommend(profile)
