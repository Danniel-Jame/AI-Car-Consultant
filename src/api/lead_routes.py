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
    customer_lead_source,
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
    LeadShowroomNotFoundError,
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
        # Only the chat assistant marks a lead as AI-made; a customer's form is never "chat".
        payload = payload.model_copy(update={"source": customer_lead_source(payload.source)})
        return LeadResponse.model_validate(service.create(payload, customer_id=current_user.id))
    except (LeadVehicleNotFoundError, LeadShowroomNotFoundError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except (LeadSessionNotFoundError, LookupError) as exc:
        raise HTTPException(status_code=403, detail="Session not found or not owned by you") from exc


def _next_action(lead_status: str, drive_status: str | None) -> str:
    normalized = normalize_lead_status(lead_status)
    if normalized == "new":
        return "Yêu cầu đang chờ tư vấn viên tiếp nhận."
    if normalized == "claimed":
        return "Tư vấn viên đã tiếp nhận và sẽ gọi cho bạn."
    if normalized == "consulted":
        if drive_status in ("requested", "scheduled"):
            return "Đã tư vấn. Lịch lái thử đang chờ xác nhận." if drive_status == "requested" else "Đã tư vấn. Lịch lái thử đã được xác nhận."
        return "Đã tư vấn. Tư vấn viên sẽ hỗ trợ thêm khi bạn cần."
    if normalized == "completed":
        return "Hồ sơ tư vấn đã hoàn tất."
    if normalized == "lost":
        return "Chưa liên hệ được với bạn. Gửi yêu cầu mới nếu vẫn cần tư vấn."
    return "Theo dõi trạng thái yêu cầu."


@lead_router.get("/leads/mine", response_model=list[CustomerLeadItem])
def my_leads(
    service: Annotated[LeadService, Depends(get_lead_service)],
    db: Session = Depends(get_db),
    current_user: User = Depends(require_customer),
) -> list[CustomerLeadItem]:
    from src.models.catalog import Vehicle
    from src.models.lead import TestDriveRequest
    from src.models.showroom import Showroom

    items: list[CustomerLeadItem] = []
    for lead in service.list_mine(current_user.id):
        names = list(db.scalars(select(Vehicle.name).where(Vehicle.id.in_(lead.interested_vehicle_ids)))) \
            if lead.interested_vehicle_ids else []
        drives = list(db.scalars(select(TestDriveRequest).where(TestDriveRequest.lead_id == lead.lead_id)
                                 .order_by(TestDriveRequest.created_at.desc())))
        drive = drives[0] if drives else None
        drive_status = drive.status if drive else None
        showroom_id = (drive.showroom_id if drive else None) or lead.showroom_id
        showroom = db.get(Showroom, showroom_id) if showroom_id else None
        consultant = db.get(User, lead.consultant_id) if lead.consultant_id else None
        items.append(CustomerLeadItem(
            lead_id=lead.lead_id, created_at=lead.created_at,
            vehicle_ids=list(lead.interested_vehicle_ids or []), vehicle_names=names,
            handoff_status="submitted", lead_status=normalize_lead_status(lead.status),
            test_drive_status=drive_status,
            next_action=_next_action(lead.status, drive_status),
            showroom_name=showroom.name if showroom else None,
            consultant_name=(consultant.full_name or consultant.username) if consultant else None,
            test_drive_date=drive.requested_date if drive else None,
            test_drive_time=(drive.preferences or {}).get("preferred_time") if drive else None,
            source=lead.source,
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
    except (LeadVehicleNotFoundError, LeadShowroomNotFoundError) as exc:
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
        return LeadResponse.model_validate(service.update_status(
            lead_id, payload.status, consultant_id=current_user.id, classification=payload.classification,
            consultation_note=payload.consultation_note, test_drive_confirmed=payload.test_drive_confirmed))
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


def build_lead_context(db: Session, service: LeadService, lead_id: str, consultant_id: str | None) -> dict:
    """Everything a staff member needs on one lead. ``consultant_id=None`` is admin scope."""
    from src.models.catalog import Vehicle, VehicleVariant
    from src.models.showroom import Showroom

    try:
        lead = service.get_assigned(lead_id, consultant_id)
    except LeadNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Lead not found") from exc
    conversation = db.get(SessionStateRecord, lead.session_id)
    if conversation is None:
        raise HTTPException(status_code=404, detail="Customer not found")
    customer_id = lead.customer_id or conversation.user_id
    customer = db.get(User, customer_id) if customer_id else None
    review = db.get(LeadRecommendationReview, lead_id)
    turns = list(db.scalars(select(ConversationMessage)
                            .where(ConversationMessage.session_id == lead.session_id)
                            .order_by(ConversationMessage.created_at, ConversationMessage.id)))
    history = service.lead_history(lead_id, consultant_id)
    drives = service.test_drives_for_lead(lead_id, consultant_id)
    showroom = db.get(Showroom, lead.showroom_id) if lead.showroom_id else None
    consultant = db.get(User, lead.consultant_id) if lead.consultant_id else None
    actor_ids = {item.actor_id for item in history if item.actor_id}
    actor_users = {user.id: user for user in db.scalars(select(User).where(User.id.in_(actor_ids)))} if actor_ids else {}
    actors = {uid: (user.full_name or user.username) for uid, user in actor_users.items()}
    roles = {uid: getattr(user.role, "value", user.role) for uid, user in actor_users.items()}
    variant_ids = {d.variant_id for d in drives}
    variant_names = {row.id: row.name if row.name.startswith(row.vehicle_name) else f"{row.vehicle_name} {row.name}"
                     for row in db.execute(
        select(VehicleVariant.id, VehicleVariant.name, Vehicle.name.label("vehicle_name"))
        .join(Vehicle, Vehicle.id == VehicleVariant.vehicle_id)
        .where(VehicleVariant.id.in_(variant_ids)))} if variant_ids else {}
    drive_showrooms = {item.id: item.name for item in db.scalars(select(Showroom).where(
        Showroom.id.in_({d.showroom_id for d in drives if d.showroom_id})))}
    return {"customer_id": customer_id,
            "customer": {"full_name": customer.full_name, "phone": customer.phone, "email": customer.email,
                         "city": customer.city, "username": customer.username} if customer else None,
            "profile": ProfileService(db).get(customer_id) if customer_id else {},
            "lead": LeadResponse.model_validate(lead),
            "showroom": {"id": showroom.id, "name": showroom.name, "address": showroom.address,
                         "city": showroom.city} if showroom else None,
            "consultant": {"id": consultant.id, "name": consultant.full_name or consultant.username,
                           "showroom_id": consultant.showroom_id} if consultant else None,
            "session": {"session_id": conversation.session_id, "agent_stage": conversation.agent_stage,
                        "recommended_variant_ids": conversation.recommended_variant_ids,
                        "compare_variant_ids": conversation.compare_variant_ids,
                        "tco_context": conversation.tco_context},
            "handoff_context": lead.handoff_context,
            "conversation": [{"role": turn.role, "content": turn.content, "created_at": turn.created_at}
                             for turn in turns],
            "recommendation_review": ReviewResponse.model_validate(review) if review else None,
            "test_drive_requests": [{**TestDriveResponse.model_validate(item, from_attributes=True).model_dump(),
                                     "variant_name": variant_names.get(item.variant_id),
                                     "showroom_name": drive_showrooms.get(item.showroom_id or "")}
                                    for item in drives],
            "history": [{"from_status": item.from_status, "to_status": item.to_status,
                         "actor_id": item.actor_id, "actor_name": actors.get(item.actor_id or ""),
                         "actor_role": roles.get(item.actor_id or ""),
                         "created_at": item.created_at} for item in history]}


@consultant_router.get("/{lead_id}/customer")
def assigned_customer(
    lead_id: str,
    service: Annotated[LeadService, Depends(get_lead_service)],
    db: Session = Depends(get_db),
    current_user: User = Depends(require_consultant),
):
    return build_lead_context(db, service, lead_id, current_user.id)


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
