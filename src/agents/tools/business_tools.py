from langchain_core.tools import tool
from src.database import get_session_factory
from src.services.lead import LeadService
from src.models.lead_schemas import LeadCreate

@tool
def calculate_tco(variant_id: str, daily_distance_km: float, electricity_price_vnd: float = 3858) -> dict:
    """Calculate Total Cost of Ownership (TCO) for an EV variant. Returns monthly estimated cost."""
    # Simplified TCO: just electricity for charging
    # Avg consumption 18 kWh / 100km
    monthly_km = daily_distance_km * 30
    monthly_kwh = (monthly_km / 100) * 18
    charging_cost = monthly_kwh * electricity_price_vnd
    return {
        "variant_id": variant_id,
        "monthly_distance_km": monthly_km,
        "monthly_charging_cost_vnd": round(charging_cost),
        "notes": "Cost calculated based on average 18kWh/100km consumption."
    }

@tool
def create_lead(session_id: str, name: str, phone: str, interested_vehicle_ids: list[str]) -> dict:
    """Create a sales lead when the customer wants to buy."""
    with get_session_factory()() as session:
        svc = LeadService(session)
        try:
            payload = LeadCreate(
                session_id=session_id,
                name=name,
                phone=phone,
                interested_vehicle_ids=interested_vehicle_ids
            )
            lead = svc.create(payload)
            return lead.model_dump(mode="json")
        except Exception as e:
            return {"error": str(e)}

@tool
def create_test_drive_request(session_id: str, name: str, phone: str, variant_id: str, date: str) -> dict:
    """Schedule a test drive."""
    # Mocking test drive as a lead for now
    with get_session_factory()() as session:
        svc = LeadService(session)
        try:
            payload = LeadCreate(
                session_id=session_id,
                name=f"{name} (Test Drive {date})",
                phone=phone,
                interested_vehicle_ids=[variant_id]
            )
            lead = svc.create(payload)
            return lead.model_dump(mode="json")
        except Exception as e:
            return {"error": str(e)}

@tool
def search_knowledge(query: str) -> str:
    """Search vector knowledge base for general questions about VinFast policies, warranty, and company info."""
    # Mock implementation of RAG search
    return "This is a placeholder for vector search results. VinFast offers 10 years warranty."
