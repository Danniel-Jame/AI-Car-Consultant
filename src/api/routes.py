"""Authenticated conversation and customer profile endpoints."""

import unicodedata
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from src.agents.graph import get_agent
from src.agents.nodes.extractor_node import _rule_based_extraction
from src.agents.timing import stage
from src.database import get_db
from src.models.recommendation_schemas import CustomerProfile
from src.models.schemas import ChatRequest, ChatResponse
from src.models.session import ConversationMessage, SessionStateRecord
from src.models.session_schemas import SessionStateInput
from src.models.user import User
from src.services.auth import require_customer
from src.services.profile import ProfileService
from src.services.session import SessionNotFoundError, SessionService

router = APIRouter()


@router.get("/profile", response_model=CustomerProfile)
def get_profile(user: User = Depends(require_customer), db: Session = Depends(get_db)):
    return ProfileService(db).get(user.id)


@router.patch("/profile", response_model=CustomerProfile)
def update_profile(changes: CustomerProfile, user: User = Depends(require_customer), db: Session = Depends(get_db)):
    return ProfileService(db).update(user.id, changes.model_dump(exclude_unset=True, mode="json"))


@router.post("/chat", response_model=ChatResponse)
async def chat(request: ChatRequest, user: User = Depends(require_customer), db: Session = Depends(get_db)):
    session_id = request.session_id or f"session-{uuid4()}"
    sessions = SessionService(db)
    profiles = ProfileService(db)
    with stage("profile_load"):
        profile = profiles.get(user.id)
    if request.session_id:
        try:
            with stage("session_load"):
                sessions.get(session_id, user_id=user.id)
        except SessionNotFoundError as exc:
            raise HTTPException(status_code=404, detail="Session not found") from exc
    else:
        with stage("session_create"):
            sessions.save(session_id, SessionStateInput(customer_profile=profile), user_id=user.id)

    record = db.get(SessionStateRecord, session_id)
    message_folded = "".join(c for c in unicodedata.normalize("NFD", request.message.lower())
                             if unicodedata.category(c) != "Mn").replace("đ", "d").strip()
    message = request.message
    if record.pending_profile:
        if message_folded in {"dung", "dung roi", "xac nhan", "dong y", "ok", "yes"}:
            profile = profiles.update(user.id, record.pending_profile)
            record.pending_profile = None
            db.commit()
            message = "Tư vấn xe phù hợp"
        elif message_folded in {"khong", "khong dung", "huy", "no"}:
            record.pending_profile = None
            db.commit()
            sessions.set_stage(session_id, user.id, "NEED_DISCOVERY")
            return ChatResponse(response="Bạn có thể cho biết thông tin đúng để mình cập nhật?",
                session_id=session_id, customer_profile=profile, current_state="NEED_DISCOVERY")
        else:
            return ChatResponse(response="Bạn xác nhận cập nhật thông tin vừa sửa chứ? Trả lời 'đúng' hoặc 'không'.",
                session_id=session_id, customer_profile=profile, current_state="NEED_CONFIRMATION",
                needs_clarification=True)

    if request.current_profile:
        profile = profiles.update(user.id, request.current_profile.model_dump(exclude_unset=True))

    history = [
        {"role": item.role, "content": item.content}
        for item in db.scalars(
            select(ConversationMessage)
            .where(ConversationMessage.session_id == session_id)
            .order_by(ConversationMessage.created_at, ConversationMessage.id)
        )
    ][-12:]

    try:
        with stage("agent_total"):
            result = await get_agent().ainvoke({
                "query": message,
                "history": history,
                "session_id": session_id,
                "current_profile": profile,
                "ui_context": request.ui_context or {},
                "db_session": db,
                "current_state": "START",
            })
        extracted = result.get("extracted_profile") or {}
        if result.get("current_state") == "NEED_CONFIRMATION":
            record.pending_profile = result.get("extracted_profile")
            db.commit()
        elif not result.get("guardrail_blocked"):
            extracted = extracted or _rule_based_extraction(request.message)
            changes = {key: value for key, value in extracted.items()
                       if value is not None and value != []}
            if changes:
                profile = profiles.update(user.id, changes)
        with stage("persistence"):
            previous = sessions.get(session_id, user_id=user.id)
            sessions.save(session_id, SessionStateInput(
                customer_profile=profile,
                selected_variant_ids=previous.selected_variant_ids,
                compare_variant_ids=previous.compare_variant_ids,
                recommended_variant_ids=([candidate.variant_id for candidate in result["recommendations"]]
                                         if result.get("recommendations") is not None
                                         else previous.recommended_variant_ids),
            ), user_id=user.id)
            sessions.set_stage(session_id, user.id, result.get("current_state", "START"))
            if result.get("recommendations") is not None:
                record.recommendation_snapshot = [
                    candidate.model_dump(mode="json") for candidate in result.get("recommendations") or []
                ]
            db.add(ConversationMessage(id=f"msg-{uuid4()}", session_id=session_id,
                                       role="user", content=request.message))
            message_id = f"msg-{uuid4()}"
            db.add(ConversationMessage(id=message_id, session_id=session_id,
                                       role="assistant", content=result.get("response", "")))
            db.commit()
        return ChatResponse(
            response=result.get("response", ""),
            intent=result.get("intent"),
            extracted_profile=extracted if not result.get("guardrail_blocked") else None,
            recommendations=result.get("recommendations"),
            conflicts=result.get("conflicts"),
            needs_clarification=result.get("needs_clarification", False),
            guardrail_blocked=result.get("guardrail_blocked", False),
            session_id=session_id,
            message_id=message_id,
            customer_profile=profile,
            current_state=result.get("current_state", "START"),
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/status")
async def agent_status():
    return {"status": "ready", "agent": "LangGraph Agent v2.0 (VinFast Copilot)"}
