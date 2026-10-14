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


class ChargingAvailability(StrEnum):
    HOME = "home"
    WORKPLACE = "workplace"
    PUBLIC_ONLY = "public_only"
    HOME_AND_WORKPLACE = "home_and_workplace"


class PriorityFactor(StrEnum):
    RANGE = "range"
    BUDGET = "budget"
    COMFORT = "comfort"
    SAFETY = "safety"
    PERFORMANCE = "performance"
    CARGO = "cargo"
    TECHNOLOGY = "technology"


FeatureCode = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


class CustomerProfile(BaseModel):
    budget_max_vnd: int | None = Field(default=None, gt=0)
    family_size: int | None = Field(default=None, gt=0)
    seat_count: int | None = Field(default=None, gt=0)
    daily_distance_km: float | None = Field(default=None, gt=0)
    range_min_km: float | None = Field(default=None, gt=0)
    required_features: list[FeatureCode] = Field(default_factory=list)
    usage: UsageType | None = None
    usage_modes: list[UsageType] | None = None
    charging_availability: ChargingAvailability | None = None
    priorities: list[PriorityFactor] = Field(default_factory=list, max_length=5)
    full_name: str | None = None
    phone: str | None = None
    email: str | None = None
    city: str | None = None

    @property
    def required_seats(self) -> int | None:
        if self.seat_count is not None:
            return self.seat_count
        return self.family_size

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
