"""Vehicle Intelligence API — product understanding, not conversation.

Namespace ``/vehicle-intelligence`` is separate from the Sales Advisor
``/chat`` flow: no ChatState, no message history, own prompts. Deterministic
fields are always returned; the AI explanation is enrichment that may be
null when the model is unavailable.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from src.database import get_db
from src.models.vehicle_intel_schemas import (
    ComparePartRequest,
    ComparePartResponse,
    ExplainPartRequest,
    ExplainPartResponse,
    QueryPartRequest,
    QueryPartResponse,
)
from src.services.part import PartNotFoundError, PartVehicleNotFoundError
from src.services.vehicle_intelligence import VehicleIntelligenceError, VehicleIntelligenceService

router = APIRouter(prefix="/vehicle-intelligence", tags=["vehicle-intelligence"])


def get_vi_service(db: Session = Depends(get_db)) -> VehicleIntelligenceService:
    return VehicleIntelligenceService(db)


def _lookup_error(exc: LookupError) -> HTTPException:
    return HTTPException(status_code=404, detail=str(exc))


@router.post("/explain-part", response_model=ExplainPartResponse)
async def explain_part(
    payload: ExplainPartRequest,
    service: Annotated[VehicleIntelligenceService, Depends(get_vi_service)],
) -> ExplainPartResponse:
    """Explain the part in vehicle/variant context (deterministic + cached AI)."""
    try:
        return await service.explain_part(payload.vehicle_id, payload.variant_id, payload.part_id)
    except (PartVehicleNotFoundError, PartNotFoundError, VehicleIntelligenceError) as exc:
        raise _lookup_error(exc) from exc


@router.post("/compare-part", response_model=ComparePartResponse)
async def compare_part(
    payload: ComparePartRequest,
    service: Annotated[VehicleIntelligenceService, Depends(get_vi_service)],
) -> ComparePartResponse:
    """Compare the SAME part across two variants (verified data only)."""
    try:
        return await service.compare_part(
            payload.vehicle_id, payload.variant_id, payload.part_id,
            payload.other_vehicle_id, payload.other_variant_id,
        )
    except (PartVehicleNotFoundError, PartNotFoundError, VehicleIntelligenceError) as exc:
        raise _lookup_error(exc) from exc


@router.post("/query", response_model=QueryPartResponse)
async def query_part(
    payload: QueryPartRequest,
    service: Annotated[VehicleIntelligenceService, Depends(get_vi_service)],
) -> QueryPartResponse:
    """Answer a follow-up about the selected part (experience history only)."""
    try:
        return await service.query_part(
            payload.vehicle_id, payload.variant_id, payload.part_id,
            payload.question, [h.model_dump() for h in payload.history],
        )
    except (PartVehicleNotFoundError, PartNotFoundError, VehicleIntelligenceError) as exc:
        raise _lookup_error(exc) from exc
