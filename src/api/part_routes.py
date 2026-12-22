"""Part API routes for 3D showroom integration."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from src.database import get_db
from src.models.part_schemas import PartListResponse, PartResponse
from src.services.part import PartNotFoundError, PartService, PartVehicleNotFoundError

router = APIRouter(prefix="/catalog", tags=["parts"])


def get_part_service(db: Session = Depends(get_db)) -> PartService:
    return PartService(db)


@router.get("/vehicles/{vehicle_id}/parts", response_model=PartListResponse)
def list_vehicle_parts(
    vehicle_id: str,
    service: Annotated[PartService, Depends(get_part_service)],
    variant_id: str | None = Query(
        default=None,
        description="Optional variant for feature availability context; defaults to cheapest active variant",
    ),
) -> PartListResponse:
    """List all semantic parts for a vehicle with feature availability and specs."""
    try:
        return service.list_parts(vehicle_id, variant_id=variant_id)
    except PartVehicleNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/vehicles/{vehicle_id}/parts/{part_id}", response_model=PartResponse)
def get_vehicle_part(
    vehicle_id: str,
    part_id: str,
    service: Annotated[PartService, Depends(get_part_service)],
    variant_id: str | None = Query(
        default=None,
        description="Optional variant for feature availability context",
    ),
) -> PartResponse:
    """Get a single part with its features and specs for a specific vehicle."""
    try:
        return service.get_part(vehicle_id, part_id, variant_id=variant_id)
    except PartVehicleNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except PartNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
