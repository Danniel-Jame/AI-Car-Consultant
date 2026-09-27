"""The data passed between the consultation graph's nodes."""

from typing import Any, Literal, TypedDict

from src.models.recommendation_schemas import CustomerProfile, RecommendationCandidate, RecommendationConflict

AgentStage = Literal[
    "START", "NEED_DISCOVERY", "NEED_CONFIRMATION", "RETRIEVAL",
    "RECOMMENDATION", "EXPLANATION", "COMPARE", "TCO", "NEXT_ACTION",
    "LEAD", "TEST_DRIVE",
]

class ExtractedProfile(TypedDict, total=False):
    budget_max_vnd: int | None
    family_size: int | None
    seat_count: int | None
    usage: str | None
    usage_modes: list[str]
    daily_distance_km: float | None
    charging_availability: str | None
    priorities: list[str]
    required_features: list[str]
    range_min_km: float | None

class Constraints(TypedDict, total=False):
    budget_max_vnd: int
    seats_min: int
    range_min_km: float
    required_features: list[str]

class AgentState(TypedDict, total=False):
    query: str
    session_id: str
    current_profile: CustomerProfile | dict | None
    customer_profile: CustomerProfile | dict | None
    extracted_profile: ExtractedProfile | None
    ui_context: dict[str, Any]
    intent: str
    current_state: AgentStage
    missing_fields: list[str]
    needs_clarification: bool
    clarification_question: str | None
    recommendations: list[RecommendationCandidate] | None
    conflicts: list[RecommendationConflict] | None
    constraints: Constraints | None
    response: str
    error: str | None
    guardrail_blocked: bool
    metadata: dict[str, Any]
    db_session: Any
