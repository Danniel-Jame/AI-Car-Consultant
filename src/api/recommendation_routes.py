from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from src.database import get_db
from src.models.recommendation_schemas import CustomerProfile, RecommendationResponse
from src.services.recommendation import RecommendationService

router = APIRouter(tags=["recommendations"])


def get_recommendation_service(db: Session = Depends(get_db)) -> RecommendationService:
    return RecommendationService(db)


@router.post("/recommendations", response_model=RecommendationResponse)
def recommend(
    profile: CustomerProfile,
    service: Annotated[RecommendationService, Depends(get_recommendation_service)],
) -> RecommendationResponse:
    return service.recommend(profile)
