from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from src.database import get_db
from src.models.lead_schemas import LeadCreate, LeadResponse, LeadStatus, LeadStatusUpdate
from src.services.lead import (
    LeadNotFoundError,
    LeadService,
    LeadSessionNotFoundError,
    LeadVehicleNotFoundError,
)

lead_router = APIRouter(tags=["leads"])
consultant_router = APIRouter(prefix="/consultant/leads", tags=["consultant"])


def get_lead_service(db: Session = Depends(get_db)) -> LeadService:
    return LeadService(db)


@lead_router.post("/leads", response_model=LeadResponse, status_code=status.HTTP_201_CREATED)
def create_lead(
    payload: LeadCreate,
    service: Annotated[LeadService, Depends(get_lead_service)],
) -> LeadResponse:
    try:
        return LeadResponse.model_validate(service.create(payload))
    except LeadSessionNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except LeadVehicleNotFoundError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@consultant_router.get("", response_model=list[LeadResponse])
def list_leads(
    service: Annotated[LeadService, Depends(get_lead_service)],
    lead_status: Annotated[LeadStatus | None, Query(alias="status")] = None,
) -> list[LeadResponse]:
    return [LeadResponse.model_validate(lead) for lead in service.list(lead_status)]


@consultant_router.patch("/{lead_id}", response_model=LeadResponse)
def update_lead_status(
    lead_id: str,
    payload: LeadStatusUpdate,
    service: Annotated[LeadService, Depends(get_lead_service)],
) -> LeadResponse:
    try:
        return LeadResponse.model_validate(service.update_status(lead_id, payload.status))
    except LeadNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
