from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from src.database import get_db
from src.models.lead import LeadRecommendationReview
from src.models.lead_schemas import (
    LeadCreate,
    LeadResponse,
    LeadStatus,
    LeadStatusUpdate,
    ReviewResponse,
    ReviewUpdate,
    TestDriveCreate,
    TestDriveResponse,
)
from src.models.session import ConversationMessage, SessionStateRecord
from src.models.user import User
from src.services.auth import require_consultant, require_customer
from src.services.lead import (
    LeadNotFoundError,
    LeadReviewError,
    LeadService,
    LeadSessionNotFoundError,
    LeadVehicleNotFoundError,
)
from src.services.profile import ProfileService
from src.services.session import SessionService

lead_router = APIRouter(tags=["leads"])

consultant_router = APIRouter(
    prefix="/consultant/leads", tags=["consultant"], dependencies=[Depends(require_consultant)]
)

def get_lead_service(db: Session = Depends(get_db)) -> LeadService:
    return LeadService(db)

def get_session_service(db: Session = Depends(get_db)) -> SessionService:
    return SessionService(db)

@lead_router.post("/leads", response_model=LeadResponse, status_code=status.HTTP_201_CREATED)
def create_lead(
    payload: LeadCreate,
    service: Annotated[LeadService, Depends(get_lead_service)],
    session_service: Annotated[SessionService, Depends(get_session_service)],
    current_user: User = Depends(require_customer),
) -> LeadResponse:
    try:
        # Verify the session belongs to this customer
        session_service.get(payload.session_id, user_id=current_user.id)
        return LeadResponse.model_validate(service.create(payload))
    except LeadVehicleNotFoundError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except (LeadSessionNotFoundError, LookupError) as exc:
        raise HTTPException(status_code=403, detail="Session not found or not owned by you") from exc


@lead_router.post("/test-drive-requests", response_model=TestDriveResponse, status_code=status.HTTP_201_CREATED)
def create_test_drive_request(
    payload: TestDriveCreate,
    service: Annotated[LeadService, Depends(get_lead_service)],
    session_service: Annotated[SessionService, Depends(get_session_service)],
    current_user: User = Depends(require_customer),
):
    try:
        session_service.get(payload.session_id, user_id=current_user.id)
        request = service.create_test_drive(payload)
        return TestDriveResponse.model_validate(request, from_attributes=True)
    except LeadVehicleNotFoundError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except (LookupError, LeadNotFoundError) as exc:
        raise HTTPException(status_code=404, detail="Session not found") from exc


@consultant_router.get("", response_model=list[LeadResponse])
def list_leads(
    service: Annotated[LeadService, Depends(get_lead_service)],
    current_user: User = Depends(require_consultant),
    lead_status: Annotated[LeadStatus | None, Query(alias="status")] = None,
) -> list[LeadResponse]:
    return [LeadResponse.model_validate(lead) for lead in service.list(lead_status, consultant_id=current_user.id)]


@consultant_router.patch("/{lead_id}", response_model=LeadResponse)
def update_lead_status(
    lead_id: str,
    payload: LeadStatusUpdate,
    service: Annotated[LeadService, Depends(get_lead_service)],
    current_user: User = Depends(require_consultant),
) -> LeadResponse:
    try:
        return LeadResponse.model_validate(service.update_status(lead_id, payload.status, consultant_id=current_user.id))
    except LeadNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@consultant_router.get("/{lead_id}/customer")
def assigned_customer(
    lead_id: str,
    service: Annotated[LeadService, Depends(get_lead_service)],
    db: Session = Depends(get_db),
    current_user: User = Depends(require_consultant),
):
    try:
        lead = service.get_assigned(lead_id, current_user.id)
    except LeadNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Lead not found") from exc
    conversation = db.get(SessionStateRecord, lead.session_id)
    if conversation is None or conversation.user_id is None:
        raise HTTPException(status_code=404, detail="Customer not found")
    review = db.get(LeadRecommendationReview, lead_id)
    turns = list(db.scalars(select(ConversationMessage)
                            .where(ConversationMessage.session_id == lead.session_id)
                            .order_by(ConversationMessage.created_at, ConversationMessage.id)))
    return {"customer_id": conversation.user_id,
            "profile": ProfileService(db).get(conversation.user_id),
            "lead": LeadResponse.model_validate(lead),
            "session": {"session_id": conversation.session_id, "agent_stage": conversation.agent_stage,
                        "recommended_variant_ids": conversation.recommended_variant_ids},
            "conversation": [{"role": turn.role, "content": turn.content, "created_at": turn.created_at}
                             for turn in turns],
            "recommendation_review": ReviewResponse.model_validate(review) if review else None,
            "test_drive_requests": [TestDriveResponse.model_validate(item, from_attributes=True)
                                    for item in service.test_drives_for_lead(lead_id, current_user.id)]}


@consultant_router.get("/{lead_id}", response_model=LeadResponse)
def get_lead(lead_id: str, service: Annotated[LeadService, Depends(get_lead_service)],
             current_user: User = Depends(require_consultant)) -> LeadResponse:
    try:
        return LeadResponse.model_validate(service.get_assigned(lead_id, current_user.id))
    except LeadNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Lead not found") from exc


@consultant_router.get("/{lead_id}/review", response_model=ReviewResponse)
def get_review(lead_id: str, service: Annotated[LeadService, Depends(get_lead_service)],
               current_user: User = Depends(require_consultant)) -> ReviewResponse:
    try:
        return ReviewResponse.model_validate(service.get_review(lead_id, current_user.id))
    except LeadNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Lead not found") from exc


@consultant_router.patch("/{lead_id}/review", response_model=ReviewResponse)
def review_recommendation(lead_id: str, payload: ReviewUpdate,
                          service: Annotated[LeadService, Depends(get_lead_service)],
                          current_user: User = Depends(require_consultant)) -> ReviewResponse:
    try:
        return ReviewResponse.model_validate(service.review(lead_id, current_user.id, payload))
    except LeadNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Lead not found") from exc
    except LeadVehicleNotFoundError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except LeadReviewError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
