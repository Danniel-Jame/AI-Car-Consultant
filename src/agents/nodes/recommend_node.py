"""Recommendation node - gọi TwoStageRecommender (heuristic recall + LTR rerank).

Architecture:
  Stage 1 (Recall): `RecommendationService.hard_filter` - hard constraints
                    filtering (budget, seats, required features).
  Stage 2 (Rerank): LightGBM LambdaRank model scores each candidate using
                    28 hand-crafted features and re-orders them.

The LTR model is trained on synthetic data generated from the catalog +
heuristic teacher (see `src/services/ltr/dataset.py`). It learns trade-offs
the heuristic cannot capture (e.g., 7-seat with lower range vs. 5-seat with
higher range for family + long_distance usage).
"""

from src.agents.state import AgentState, Constraints, CustomerProfile
from src.database import get_session_factory
from src.models.recommendation_schemas import UsageType
from src.services.two_stage_recommender import TwoStageRecommender


def _build_constraints(extracted_profile: dict | None, current_profile: CustomerProfile | None) -> Constraints:
    """Build constraints dict from extracted and current profile."""
    constraints: Constraints = {}

    # Get budget from extracted or current
    if extracted_profile and extracted_profile.get("budget_max_vnd"):
        constraints["budget_max_vnd"] = extracted_profile["budget_max_vnd"]
    elif current_profile:
        if isinstance(current_profile, dict) and current_profile.get("budget_max_vnd"):
            constraints["budget_max_vnd"] = current_profile["budget_max_vnd"]
        elif hasattr(current_profile, "budget_max_vnd") and current_profile.budget_max_vnd:
            constraints["budget_max_vnd"] = current_profile.budget_max_vnd

    # Get seats from extracted or current
    if extracted_profile and extracted_profile.get("seat_count"):
        constraints["seats_min"] = extracted_profile["seat_count"]
    elif current_profile:
        if isinstance(current_profile, dict) and current_profile.get("seat_count"):
            constraints["seats_min"] = current_profile["seat_count"]
        elif hasattr(current_profile, "seat_count") and current_profile.seat_count:
            constraints["seats_min"] = current_profile.seat_count

    # Get range_min_km from extracted or current
    if extracted_profile and extracted_profile.get("range_min_km"):
        constraints["range_min_km"] = extracted_profile["range_min_km"]
    elif current_profile:
        if isinstance(current_profile, dict) and current_profile.get("range_min_km"):
            constraints["range_min_km"] = current_profile["range_min_km"]
        elif hasattr(current_profile, "range_min_km") and current_profile.range_min_km:
            constraints["range_min_km"] = current_profile.range_min_km

    # Get required features
    if extracted_profile and extracted_profile.get("required_features"):
        constraints["required_features"] = extracted_profile["required_features"]
    elif current_profile:
        if isinstance(current_profile, dict) and current_profile.get("required_features"):
            constraints["required_features"] = current_profile["required_features"]
        elif hasattr(current_profile, "required_features") and current_profile.required_features:
            constraints["required_features"] = current_profile.required_features

    return constraints


def _build_customer_profile(
    extracted_profile: dict | None,
    current_profile: CustomerProfile | None
) -> CustomerProfile:
    """Build CustomerProfile for RecommendationService."""
    budget = None
    seats = None
    usage = None
    required_features: list[str] = []

    # Get current_profile as dict for easier access
    current_dict = None
    if current_profile:
        if isinstance(current_profile, dict):
            current_dict = current_profile
        elif hasattr(current_profile, "model_dump"):
            current_dict = current_profile.model_dump()
        elif hasattr(current_profile, "dict"):
            current_dict = current_profile.dict()

    # Priority: extracted > existing extracted (state) > current
    # For profile correction (GC-12), current budget should be preserved

    # Budget
    if extracted_profile and extracted_profile.get("budget_max_vnd"):
        budget = extracted_profile["budget_max_vnd"]
    elif current_dict and current_dict.get("budget_max_vnd"):
        budget = current_dict["budget_max_vnd"]

    # Seats
    if extracted_profile and extracted_profile.get("seat_count"):
        seats = extracted_profile["seat_count"]
    elif current_dict and current_dict.get("seat_count"):
        seats = current_dict["seat_count"]

    # Usage
    if extracted_profile and extracted_profile.get("usage"):
        usage_val = extracted_profile.get("usage")
        usage = UsageType(usage_val) if isinstance(usage_val, str) else usage_val
    elif current_dict and current_dict.get("usage"):
        usage_val = current_dict.get("usage")
        usage = UsageType(usage_val) if isinstance(usage_val, str) else usage_val

    # Required features
    if extracted_profile and extracted_profile.get("required_features"):
        required_features = extracted_profile["required_features"]
    elif current_dict and current_dict.get("required_features"):
        required_features = current_dict["required_features"]

    return CustomerProfile(
        budget_max_vnd=budget,
        family_size=(extracted_profile or {}).get("family_size") or (current_dict or {}).get("family_size"),
        seat_count=seats,
        usage=usage,
        required_features=required_features,
        daily_distance_km=(extracted_profile or {}).get("daily_distance_km") or (current_dict or {}).get("daily_distance_km"),
        range_min_km=(extracted_profile or {}).get("range_min_km") or (current_dict or {}).get("range_min_km"),
        charging_availability=(extracted_profile or {}).get("charging_availability") or (current_dict or {}).get("charging_availability"),
        priorities=(extracted_profile or {}).get("priorities") or (current_dict or {}).get("priorities", []),
    )


async def recommend_node(state: AgentState) -> dict:
    """Gọi RecommendationService để lấy gợi ý xe.

    Args:
        state: Current agent state

    Returns:
        Dict với 'recommendations', 'conflicts', 'constraints'
    """
    intent = state.get("intent")

    # Only run recommendation for these intents
    if intent not in ["recommendation", "profile_update"]:
        return {
            "recommendations": None,
            "conflicts": None,
            "constraints": None,
        }

    extracted_profile = state.get("extracted_profile")
    current_profile = state.get("current_profile")

    # Convert Pydantic model to dict if needed
    if hasattr(current_profile, "model_dump"):
        current_dict = current_profile.model_dump()
    elif hasattr(current_profile, "dict"):
        current_dict = current_profile.dict()
    else:
        current_dict = current_profile  # Already a dict or None

    try:
        from contextlib import nullcontext

        from src.agents.parser import normalize_text
        with (nullcontext(state["db_session"]) if state.get("db_session") is not None else get_session_factory()()) as db_session:
            # Build profile for recommendation - use current_dict
            profile = _build_customer_profile(extracted_profile, current_dict)

            # Check if user requests other / alternative cars
            query = state.get("query", "")
            metadata = state.get("metadata") or {}
            wants_alternatives = metadata.get("wants_alternatives") or any(
                k in normalize_text(query) for k in (
                    "xe khac", "mau khac", "doi xe", "doi mau", "con khac", "khong thich",
                    "lua chon khac", "option khac", "xem xe khac", "xem mau khac", "mau nao khac"
                )
            )
            exclude_ids = set()
            if wants_alternatives:
                prev_ids = (state.get("ui_context") or {}).get("previous_recommended_variant_ids") or []
                exclude_ids.update(prev_ids)

            # Call TwoStageRecommender (heuristic recall + LTR rerank)
            service = TwoStageRecommender(db_session)
            result = service.recommend(profile, exclude_variant_ids=exclude_ids if exclude_ids else None)

            return {
                "recommendations": result.candidates,
                "conflicts": result.conflicts,
                "constraints": _build_constraints(extracted_profile, current_profile),
                "customer_profile": profile,
            }


    except Exception as e:
        return {
            "recommendations": None,
            "conflicts": None,
            "constraints": None,
            "error": f"Lỗi khi gọi RecommendationService: {str(e)}",
        }
