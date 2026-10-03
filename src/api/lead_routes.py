from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from src.database import get_db
from src.models.lead import LeadRecommendationReview
from src.models.lead_schemas import (
    CustomerLeadItem,
    LeadCreate,
    LeadResponse,
    LeadStatus,
    LeadStatusUpdate,
    ReviewResponse,
    ReviewUpdate,
    TestDriveCreate,
    TestDriveQueueItem,
    TestDriveResponse,
    TestDriveStatus,
    TestDriveStatusUpdate,
    normalize_lead_status,
)
from src.models.session import ConversationMessage, SessionStateRecord
from src.models.user import User
from src.services.auth import require_consultant, require_customer
from src.services.lead import (
    LeadNotFoundError,
    LeadReviewError,
    LeadService,
    LeadSessionNotFoundError,
    LeadTransitionError,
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
        return LeadResponse.model_validate(service.create(payload, customer_id=current_user.id))
    except LeadVehicleNotFoundError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except (LeadSessionNotFoundError, LookupError) as exc:
        raise HTTPException(status_code=403, detail="Session not found or not owned by you") from exc


def _next_action(lead_status: str, drive_status: str | None) -> str:
    normalized = normalize_lead_status(lead_status)
    if normalized == "new":
        return "Tư vấn viên sẽ liên hệ xác nhận nhu cầu."
    if normalized == "contacted":
        return "Chờ xác nhận lịch lái thử hoặc tư vấn chi tiết."
    if normalized == "qualified":
        return "Lịch lái thử đã được ghi nhận. Chờ tư vấn viên xác nhận." if drive_status else "Hồ sơ đã đủ điều kiện. Chờ lịch lái thử."
    if normalized == "converted":
        return "Hồ sơ đã hoàn tất."
    if normalized == "lost":
        return "Yêu cầu đã kết thúc. Tạo yêu cầu mới nếu vẫn cần tư vấn."
    return "Theo dõi trạng thái yêu cầu."


@lead_router.get("/leads/mine", response_model=list[CustomerLeadItem])
def my_leads(
    service: Annotated[LeadService, Depends(get_lead_service)],
    db: Session = Depends(get_db),
    current_user: User = Depends(require_customer),
) -> list[CustomerLeadItem]:
    from src.models.catalog import Vehicle
    from src.models.lead import TestDriveRequest

    items: list[CustomerLeadItem] = []
    for lead in service.list_mine(current_user.id):
        names = list(db.scalars(select(Vehicle.name).where(Vehicle.id.in_(lead.interested_vehicle_ids)))) \
            if lead.interested_vehicle_ids else []
        drives = list(db.scalars(select(TestDriveRequest).where(TestDriveRequest.lead_id == lead.lead_id)))
        drive_status = drives[0].status if drives else None
        items.append(CustomerLeadItem(
            lead_id=lead.lead_id, created_at=lead.created_at,
            vehicle_ids=list(lead.interested_vehicle_ids or []), vehicle_names=names,
            handoff_status="submitted", lead_status=normalize_lead_status(lead.status),
            test_drive_status=drive_status,
            next_action=_next_action(lead.status, drive_status),
        ))
    return items


@lead_router.post("/test-drive-requests", response_model=TestDriveResponse, status_code=status.HTTP_201_CREATED)
def create_test_drive_request(
    payload: TestDriveCreate,
    service: Annotated[LeadService, Depends(get_lead_service)],
    session_service: Annotated[SessionService, Depends(get_session_service)],
    current_user: User = Depends(require_customer),
):
    try:
        session_service.get(payload.session_id, user_id=current_user.id)
        request = service.create_test_drive(payload, customer_id=current_user.id)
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
    except LeadTransitionError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@consultant_router.get("/{lead_id}/history")
def lead_history(
    lead_id: str,
    service: Annotated[LeadService, Depends(get_lead_service)],
    current_user: User = Depends(require_consultant),
):
    try:
        history = service.lead_history(lead_id, current_user.id)
    except LeadNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Lead not found") from exc
    return [{"from_status": item.from_status, "to_status": item.to_status,
             "actor_id": item.actor_id, "created_at": item.created_at} for item in history]


@consultant_router.get("/test-drives", response_model=list[TestDriveQueueItem])
def list_test_drives(
    service: Annotated[LeadService, Depends(get_lead_service)],
    current_user: User = Depends(require_consultant),
    drive_status: Annotated[TestDriveStatus | None, Query(alias="status")] = None,
) -> list[TestDriveQueueItem]:
    """Actionable test-drive queue (defaults to REQUESTED awaiting confirmation)."""
    statuses = [drive_status.value] if drive_status else None
    return [TestDriveQueueItem.model_validate(item) for item in service.pending_test_drives(current_user.id, statuses)]


@consultant_router.patch("/test-drives/{drive_id}", response_model=TestDriveResponse)
def update_test_drive(
    drive_id: str,
    payload: TestDriveStatusUpdate,
    service: Annotated[LeadService, Depends(get_lead_service)],
    current_user: User = Depends(require_consultant),
):
    try:
        drive = service.update_test_drive_status(drive_id, payload.status, current_user.id)
        return TestDriveResponse.model_validate(drive, from_attributes=True)
    except LeadNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except LeadTransitionError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@consultant_router.post("/test-drives/{drive_id}/schedule", response_model=TestDriveResponse)
def schedule_test_drive(
    drive_id: str,
    service: Annotated[LeadService, Depends(get_lead_service)],
    current_user: User = Depends(require_consultant),
):
    try:
        drive = service.schedule_test_drive(drive_id, current_user.id)
        return TestDriveResponse.model_validate(drive, from_attributes=True)
    except LeadNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except LeadTransitionError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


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
    history = service.lead_history(lead_id, current_user.id)
    return {"customer_id": conversation.user_id,
            "profile": ProfileService(db).get(conversation.user_id),
            "lead": LeadResponse.model_validate(lead),
            "session": {"session_id": conversation.session_id, "agent_stage": conversation.agent_stage,
                        "recommended_variant_ids": conversation.recommended_variant_ids,
                        "compare_variant_ids": conversation.compare_variant_ids,
                        "tco_context": conversation.tco_context},
            "handoff_context": lead.handoff_context,
            "conversation": [{"role": turn.role, "content": turn.content, "created_at": turn.created_at}
                             for turn in turns],
            "recommendation_review": ReviewResponse.model_validate(review) if review else None,
            "test_drive_requests": [TestDriveResponse.model_validate(item, from_attributes=True)
                                    for item in service.test_drives_for_lead(lead_id, current_user.id)],
            "history": [{"from_status": item.from_status, "to_status": item.to_status,
                         "actor_id": item.actor_id, "created_at": item.created_at} for item in history]}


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
