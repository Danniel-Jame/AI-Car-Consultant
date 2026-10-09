"""Business tools backed by the database. Write tools require a verified customer context."""

import re
import unicodedata
from datetime import date

from langchain_core.tools import tool
from sqlalchemy import func, select

from src.database import get_session_factory
from src.models.catalog import CatalogFact, VehicleVariant
from src.models.foundation import DocumentChunk
from src.models.lead_schemas import LeadCreate, LeadResponse, TestDriveCreate, TestDriveResponse
from src.models.session import SessionStateRecord
from src.services.feedback import FeedbackService
from src.services.lead import LeadService


def _fold(value: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", value.lower()) if unicodedata.category(c) != "Mn")


@tool
def search_knowledge(query: str) -> dict:
    """Find relevant catalog knowledge with its source URL. Never synthesize missing facts."""
    terms = set(re.findall(r"[a-z0-9]{3,}", _fold(query)))
    if not terms:
        return {"results": []}
    with get_session_factory()() as db:
        chunks = list(db.scalars(select(DocumentChunk)))
    ranked = sorted(chunks, key=lambda chunk: len(terms & set(re.findall(
        r"[a-z0-9]{3,}", _fold(f"{chunk.topic} {chunk.section} {chunk.content}")))), reverse=True)
    return {"results": [{"content": chunk.content, "source_url": chunk.source_url,
                         "section": chunk.section, "document_id": chunk.document_id}
                        for chunk in ranked[:3] if terms & set(re.findall(
                            r"[a-z0-9]{3,}", _fold(f"{chunk.topic} {chunk.section} {chunk.content}")))]}


@tool
def get_feedback_summary(limit: int = 50) -> dict:
    """Return aggregate thumbs-up/down satisfaction rate and recent feedback items.

    Use this when the customer asks how other users rate the assistant, asks
    about satisfaction with the consultation, or wants to know if the agent
    is well-regarded. Read-only: never mutates state.
    """
    if limit < 1 or limit > 500:
        return {"error": "limit must be between 1 and 500"}
    with get_session_factory()() as db:
        summary = FeedbackService(db).summary(limit=limit).model_dump(mode="json")
    return {
        "total": summary["total"],
        "up": summary["up"],
        "down": summary["down"],
        "satisfaction_rate": summary["satisfaction_rate"],
        "scope": "All customers, last N feedback items",
    }


@tool
def calculate_tco(variant_id: str, daily_distance_km: float, electricity_price_vnd: float,
                  assumed_kwh_per_100km: float | None = None, ownership_years: int = 5,
                  annual_insurance_vnd: int | None = None, annual_maintenance_vnd: int | None = None,
                  resale_value_vnd: int | None = None) -> dict:
    """Calculate ownership cost with explicit assumptions, or return charging cost only."""
    if daily_distance_km <= 0 or electricity_price_vnd <= 0 or ownership_years <= 0:
        return {"error": "Distance, electricity price and ownership years must be positive"}
    if any(value is not None and value < 0 for value in
           (annual_insurance_vnd, annual_maintenance_vnd, resale_value_vnd)):
        return {"error": "Cost assumptions cannot be negative"}
    with get_session_factory()() as db:
        variant = db.get(VehicleVariant, variant_id)
        if variant is None:
            return {"error": "Variant not found"}
        fact = db.scalar(select(CatalogFact).where(
            CatalogFact.vehicle_variant_id == variant_id,
            CatalogFact.attribute == "energy_consumption_kwh_per_100km",
            func.lower(CatalogFact.verification_status) == "verified",
        ).order_by(CatalogFact.effective_from.desc()))
        verified_fact = fact if fact and fact.value_numeric is not None else None
        consumption = float(verified_fact.value_numeric) if verified_fact else assumed_kwh_per_100km
        if (consumption is None or consumption <= 0) and variant.battery_kwh and variant.range_km and variant.range_km > 0:
            consumption = round((float(variant.battery_kwh) / float(variant.range_km)) * 100, 2)
        if consumption is None or consumption <= 0:
            return {"error": "Consumption unavailable; provide assumed_kwh_per_100km"}
        if resale_value_vnd is not None and resale_value_vnd > variant.price_vnd:
            return {"error": "Resale value cannot exceed catalog purchase price"}
        price_fact = db.scalar(select(CatalogFact).where(
            CatalogFact.vehicle_variant_id == variant_id,
            CatalogFact.attribute == "list_price_vnd",
            func.lower(CatalogFact.verification_status) == "verified",
        ).order_by(CatalogFact.effective_from.desc()))
        verified_price = bool(price_fact and price_fact.value_numeric == variant.price_vnd)
        monthly_km = daily_distance_km * 30
        result = {"variant_id": variant_id, "purchase_price_vnd": variant.price_vnd,
                "purchase_price_basis": "verified_catalog_fact" if verified_price else "catalog_variant_unverified",
                "purchase_price_source_id": price_fact.source_id if verified_price else None,
                "estimate": True,
                "assumptions": {"daily_distance_km": daily_distance_km,
                                "electricity_price_vnd": electricity_price_vnd,
                                "ownership_years": ownership_years,
                                "monthly_days": 30, "annual_days": 365,
                                "annual_insurance_vnd": annual_insurance_vnd,
                                "annual_maintenance_vnd": annual_maintenance_vnd,
                                "resale_value_vnd": resale_value_vnd,
                                "assumed_kwh_per_100km": assumed_kwh_per_100km},
                "monthly_distance_km": monthly_km,
                "consumption_kwh_per_100km": consumption,
                "consumption_source": verified_fact.source_id if verified_fact else "user_assumption",
                "monthly_charging_cost_vnd": round(monthly_km * consumption / 100 * electricity_price_vnd),
                "scope": "Charging only; insurance, maintenance and depreciation are not included"}
        missing = [name for name, value in (("annual_insurance_vnd", annual_insurance_vnd),
                   ("annual_maintenance_vnd", annual_maintenance_vnd),
                   ("resale_value_vnd", resale_value_vnd)) if value is None]
        if missing:
            result["missing_inputs_for_full_tco"] = missing
        else:
            annual_charging = daily_distance_km * 365 * consumption / 100 * electricity_price_vnd
            total = (variant.price_vnd + ownership_years *
                     (annual_charging + annual_insurance_vnd + annual_maintenance_vnd) - resale_value_vnd)
            result.update({"ownership_years": ownership_years,
                           "total_ownership_cost_vnd": round(total),
                           "average_monthly_tco_vnd": round(total / (ownership_years * 12)),
                           "scope": "Purchase, charging, insurance, maintenance and estimated resale"})
        return result


def _owned_session(db, session_id: str, customer_id: str) -> bool:
    session = db.get(SessionStateRecord, session_id)
    return session is not None and session.user_id == customer_id


@tool
def create_lead(customer_id: str, session_id: str, name: str, phone: str,
                interested_vehicle_ids: list[str]) -> dict:
    """Create a lead only after explicit customer consent and ownership verification."""
    with get_session_factory()() as db:
        if not _owned_session(db, session_id, customer_id):
            return {"error": "Session not found"}
        try:
            lead = LeadService(db).create(LeadCreate(session_id=session_id, name=name, phone=phone,
                interested_vehicle_ids=interested_vehicle_ids))
            return LeadResponse.model_validate(lead).model_dump(mode="json")
        except (LookupError, ValueError) as exc:
            return {"error": str(exc)}


@tool
def create_test_drive_request(customer_id: str, session_id: str, name: str, phone: str,
                              variant_id: str, requested_date: date) -> dict:
    """Create a dated test drive request for a variant after explicit customer consent."""
    with get_session_factory()() as db:
        if not _owned_session(db, session_id, customer_id):
            return {"error": "Session not found"}
        try:
            request = LeadService(db).create_test_drive(TestDriveCreate(session_id=session_id,
                name=name, phone=phone, variant_id=variant_id, requested_date=requested_date))
            return TestDriveResponse.model_validate(request, from_attributes=True).model_dump(mode="json")
        except (LookupError, ValueError) as exc:
            return {"error": str(exc)}
