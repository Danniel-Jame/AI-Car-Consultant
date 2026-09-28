from langchain_core.tools import tool

from src.database import get_session_factory
from src.models.recommendation_schemas import CustomerProfile
from src.services.catalog import CatalogService
from src.services.part import PartService
from src.services.recommendation import RecommendationService


@tool
def get_vehicle(identifier: str) -> dict:
    """Get basic information about a vehicle (e.g. vf8, vf9) by slug or ID."""
    with get_session_factory()() as session:
        svc = CatalogService(session)
        try:
            return svc.get_vehicle(identifier).model_dump(mode="json")
        except Exception as e:
            return {"error": str(e)}

@tool
def get_variant(identifier: str) -> dict:
    """Get details of a specific vehicle variant."""
    with get_session_factory()() as session:
        svc = CatalogService(session)
        try:
            return svc.get_variant(identifier).model_dump(mode="json")
        except Exception as e:
            return {"error": str(e)}

@tool
def get_fact(variant_id: str, attributes: list[str]) -> dict:
    """Get specific technical specifications or facts for a variant.
    Attributes can be: length_mm, width_mm, range_km, battery_capacity_kwh, etc."""
    with get_session_factory()() as session:
        svc = CatalogService(session)
        try:
            facts = svc.repository.get_variant_facts(variant_id, attributes)
            return {f.attribute: {"value": float(f.value_numeric) if f.value_numeric is not None else f.value_text,
                                  "unit": f.unit, "source_id": f.source_id,
                                  "verification_status": f.verification_status}
                    for f in facts}
        except Exception as e:
            return {"error": str(e)}

@tool
def get_features(variant_id: str) -> dict:
    """Get available features for a variant."""
    with get_session_factory()() as session:
        svc = CatalogService(session)
        try:
            variant = svc.repository.get_variant(variant_id)
            if not variant:
                return {"error": "Variant not found"}
            features = [f.feature.code for f in variant.features if f.available]
            return {"features": features}
        except Exception as e:
            return {"error": str(e)}

@tool
def get_vehicle_part(vehicle_id: str, part_id: str) -> dict:
    """Get details about a specific semantic part (e.g., headlights, wheels) of a vehicle."""
    with get_session_factory()() as session:
        svc = PartService(session)
        try:
            return svc.get_part(vehicle_id, part_id).model_dump(mode="json")
        except Exception as e:
            return {"error": str(e)}

@tool
def recommend_vehicle(profile_json: str) -> dict:
    """Get top vehicle recommendations based on customer profile. profile_json must be a JSON string of CustomerProfile."""
    with get_session_factory()() as session:
        svc = RecommendationService(session)
        try:
            profile = CustomerProfile.model_validate_json(profile_json)
            result = svc.recommend(profile)
            return result.model_dump(mode="json")
        except Exception as e:
            return {"error": str(e)}

@tool
def compare_vehicles(variant_ids: list[str]) -> dict:
    """Compare 2 to 3 vehicle variants."""
    with get_session_factory()() as session:
        svc = CatalogService(session)
        try:
            return svc.compare(variant_ids).model_dump(mode="json")
        except Exception as e:
            return {"error": str(e)}
