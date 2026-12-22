"""Public TCO (Total Cost of Ownership) calculator — no auth required.

Wraps the internal ``business_tools.calculate_tco`` tool so end-users can
estimate ownership cost for any VinFast variant directly from the FE.
"""
from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, HTTPException, Query

from src.agents.tools.business_tools import calculate_tco

router = APIRouter(prefix="/tco", tags=["tco"])


@router.get("/calculate")
def calculate(
    variant_id: Annotated[str, Query(min_length=1, max_length=100, description="Variant ID, e.g. variant-x5-plus")],
    daily_distance_km: Annotated[float, Query(ge=1, le=500)],
    electricity_price_vnd: Annotated[float, Query(ge=500, le=10000)],
    ownership_years: Annotated[int, Query(ge=1, le=15)] = 5,
    assumed_kwh_per_100km: Annotated[float | None, Query(ge=5, le=40)] = None,
    annual_insurance_vnd: Annotated[int | None, Query(ge=0)] = None,
    annual_maintenance_vnd: Annotated[int | None, Query(ge=0)] = None,
    resale_value_vnd: Annotated[int | None, Query(ge=0)] = None,
) -> dict:
    """Return charging-only or full TCO depending on which optional inputs were provided."""
    # Use .invoke() (not .func) so any future ToolValidation hook or metrics
    # wrapper added to the @tool decorator is honoured — previously we reached
    # into .func to dodge the decorator, which silently bypassed contract logic.
    result = calculate_tco.invoke({
        "variant_id": variant_id,
        "daily_distance_km": daily_distance_km,
        "electricity_price_vnd": electricity_price_vnd,
        "assumed_kwh_per_100km": assumed_kwh_per_100km,
        "ownership_years": ownership_years,
        "annual_insurance_vnd": annual_insurance_vnd,
        "annual_maintenance_vnd": annual_maintenance_vnd,
        "resale_value_vnd": resale_value_vnd,
    })
    if result.get("error") == "Variant not found":
        raise HTTPException(status_code=404, detail=result["error"])
    if "error" in result:
        raise HTTPException(status_code=422, detail=result["error"])
    return result
