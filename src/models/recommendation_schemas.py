from decimal import Decimal
from enum import StrEnum
from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints, model_validator


class UsageType(StrEnum):
    FAMILY = "family"
    CITY = "city"
    URBAN = "urban"
    LONG_DISTANCE = "long_distance"
    MIXED = "mixed"
    WEEKEND_TRIP = "weekend_trip"


FeatureCode = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


class CustomerProfile(BaseModel):
    budget_max_vnd: int | None = Field(default=None, gt=0)
    seat_count: int | None = Field(default=None, gt=0)
    daily_distance_km: float | None = Field(default=None, gt=0)
    required_features: list[FeatureCode] = Field(default_factory=list)
    usage: UsageType | None = None
    usage_modes: list[UsageType] | None = None

    @model_validator(mode="after")
    def require_unique_features(self):
        if len(self.required_features) != len(set(self.required_features)):
            raise ValueError("required_features must be unique")
        return self


class RecommendationCandidate(BaseModel):
    vehicle_id: str
    variant_id: str
    score: float
    price_vnd: int
    seat_count: int
    range_km: float | None
    battery_kwh: Decimal | None
    features: list[str]
    match_reasons: list[str]
    trade_offs: list[str]


class RecommendationConflict(BaseModel):
    constraint: str
    message: str


class RecommendationResponse(BaseModel):
    candidates: list[RecommendationCandidate]
    conflicts: list[RecommendationConflict] = Field(default_factory=list)
