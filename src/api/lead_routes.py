from secrets import compare_digest
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy.orm import Session

from src.config import get_settings
from src.database import get_db
from src.models.lead_schemas import LeadCreate, LeadResponse, LeadStatus, LeadStatusUpdate
from src.services.lead import (
    LeadNotFoundError,
    LeadService,
    LeadSessionNotFoundError,
    LeadVehicleNotFoundError,
)

lead_router = APIRouter(tags=["leads"])

def require_consultant_key(x_consultant_api_key: str | None = Header(default=None)) -> None:
    settings = get_settings()
    if settings.app_env != "production":
        return
    if not settings.consultant_api_key:
        raise HTTPException(status_code=503, detail="Consultant API is not configured")
    if not x_consultant_api_key or not compare_digest(x_consultant_api_key, settings.consultant_api_key):
        raise HTTPException(status_code=401, detail="Invalid consultant API key")


consultant_router = APIRouter(
    prefix="/consultant/leads", tags=["consultant"], dependencies=[Depends(require_consultant_key)]
)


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
