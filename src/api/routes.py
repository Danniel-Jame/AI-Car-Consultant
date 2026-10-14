"""Authenticated conversation and customer profile endpoints."""

import unicodedata
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from src.agents.graph import get_agent
from src.agents.nodes.extractor_node import _rule_based_extraction
from src.agents.timing import stage
from src.database import get_db
from src.models.catalog import Vehicle, VehicleVariant
from src.models.recommendation_schemas import CustomerProfile
from src.models.schemas import ChatRequest, ChatResponse
from src.models.session import ConversationMessage, SessionStateRecord
from src.models.session_schemas import SessionStateInput
from src.models.user import User
from src.services.auth import optional_customer, require_customer
from src.services.guest_quota import (
    GUEST_AI_MESSAGE_LIMIT,
    GuestClaimConflictError,
    claim_guest_session,
    ensure_guest_session,
    get_quota,
    refund_turn,
    reserve_turn,
)
from src.services.profile import ProfileService, merge_profile
from src.services.session import SessionNotFoundError, SessionService

router = APIRouter()

INTENT_TO_MODE = {
    "recommendation": "recommendation",
    "compare": "compare",
    "tco": "tco",
    "factual_qa": "factual",
    "consultant_handoff": "handoff",
    "lead": "handoff",
    "test_drive": "handoff",
    "feedback_summary": "general_help",
}


def _pretty_vehicle_id(vehicle_id: str) -> str:
    """Readable fallback when the catalog name is unknown: "vf8" -> "VF 8", "herio_green" -> "Herio Green"."""
    words = vehicle_id.replace("-", "_").split("_")
    out = []
    for word in words:
        if word.lower().startswith("vf"):
            rest = word[2:]
            out.append("VF" + (f" {rest.upper()}" if rest else ""))
        else:
            out.append(word.upper() if any(ch.isdigit() for ch in word) else word.capitalize())
    return " ".join(out)


def _catalog_names(db: Session) -> tuple[dict[str, str], dict[str, str]]:
    """Vehicle id -> display name, and variant id -> vehicle id, for chat action labels."""
    names = dict(db.execute(select(Vehicle.id, Vehicle.name)).all())
    owners = dict(db.execute(select(VehicleVariant.id, VehicleVariant.vehicle_id)).all())
    return names, owners


def _dedupe_actions(actions: list[dict]) -> list[dict]:
    """One button per destination: two variants of one model open the same page."""
    seen: set[tuple] = set()
    unique = []
    for action in actions:
        payload = action.get("payload") or {}
        key = (action["type"], payload.get("vehicle_id")) if payload.get("vehicle_id") else (action["type"], action["label"])
        if key not in seen:
            seen.add(key)
            unique.append(action)
    return unique


def _mode_and_actions(intent: str | None, result: dict, query: str = "",
                      names: dict[str, str] | None = None,
                      variant_owner: dict[str, str] | None = None) -> tuple[str, list[dict]]:
    from src.agents.nodes.respond_node import _mentioned_vehicle_ids
    mode = INTENT_TO_MODE.get(intent or "", "general_help")
    actions: list[dict] = []
    names = names or {}
    variant_owner = variant_owner or {}

    def label(vehicle_id: str) -> str:
        return names.get(vehicle_id) or _pretty_vehicle_id(vehicle_id)

    resp_text = result.get("response", "")
    query_vids = _mentioned_vehicle_ids(query)
    resp_vids = _mentioned_vehicle_ids(resp_text)
    target_vids = query_vids or resp_vids

    if mode == "handoff":
        actions = [
            {"type": "handoff_lead", "label": "Nhờ tư vấn viên"},
            {"type": "handoff_test_drive", "label": "Đặt lịch lái thử"},
            {"type": "open_my_leads", "label": "Xem hồ sơ tư vấn"},
        ]
        if target_vids:
            actions.append({"type": "open_vehicle", "label": f"Xem xe {label(target_vids[0])} trên trang →",
                            "payload": {"vehicle_id": target_vids[0]}})
    elif mode == "tco":
        tco = result.get("tco") or {}
        assumptions = tco.get("assumptions") or {}
        payload = {
            "variant_id": tco.get("variant_id"),
            "years": tco.get("ownership_years") or assumptions.get("ownership_years") or 5,
            "monthly_km": round(tco.get("monthly_distance_km") or 1200),
        }
        actions = [{"type": "open_tco", "label": "Xem chi tiết TCO", "payload": payload}]
        if target_vids:
            actions.append({"type": "open_vehicle", "label": f"Xem xe {label(target_vids[0])} trên trang →",
                            "payload": {"vehicle_id": target_vids[0]}})
    elif mode == "compare":
        actions = [{"type": "open_compare", "label": "So sánh chi tiết trên trang →"}]
    else:
        # General help, factual_qa, recommendation, profile_update
        recs = result.get("recommendations") or []
        if recs:
            for r in recs[:2]:
                vid = r.variant_id if hasattr(r, "variant_id") else r.get("variant_id")
                veh_id = getattr(r, "vehicle_id", None) or (r.get("vehicle_id") if isinstance(r, dict) else None)
                model_name = getattr(r, "model_name", None) or (r.get("model_name") if isinstance(r, dict) else None)
                if not veh_id and vid:
                    veh_id = variant_owner.get(vid) or vid.split("_")[0]
                label_text = f"Xem xe {names.get(veh_id) or model_name or _pretty_vehicle_id(veh_id)} trên trang →"
                actions.append({"type": "open_vehicle", "label": label_text, "payload": {"vehicle_id": veh_id, "variant_id": vid}})
        elif target_vids:
            for vid in target_vids[:2]:
                actions.append({
                    "type": "open_vehicle",
                    "label": f"Xem xe {label(vid)} trên trang →",
                    "payload": {"vehicle_id": vid}
                })
            actions.append({
                "type": "handoff_test_drive",
                "label": f"Đặt lịch lái thử {label(target_vids[0])}",
                "payload": {"vehicle_id": target_vids[0]}
            })

    return mode, _dedupe_actions(actions)


class ClaimRequest(BaseModel):
    guest_client_id: str = Field(min_length=1, max_length=64)
    session_id: str = Field(min_length=1, max_length=100)


@router.get("/profile", response_model=CustomerProfile)
def get_profile(user: User = Depends(require_customer), db: Session = Depends(get_db)):
    return ProfileService(db).get(user.id)


@router.patch("/profile", response_model=CustomerProfile)
def update_profile(changes: CustomerProfile, user: User = Depends(require_customer), db: Session = Depends(get_db)):
    return ProfileService(db).update(user.id, changes.model_dump(exclude_unset=True, mode="json"))


@router.post("/profile/reset", response_model=CustomerProfile)
def reset_profile(user: User = Depends(require_customer), db: Session = Depends(get_db)):
    return ProfileService(db).reset(user.id)


@router.post("/chat", response_model=ChatResponse)
async def chat(request: ChatRequest, user: User | None = Depends(optional_customer), db: Session = Depends(get_db)):
    if user is None:
        guest_client_id = (request.guest_client_id or "").strip()
        if not guest_client_id:
            raise HTTPException(status_code=422, detail="guest_client_id is required for guest chat")
        # Server-enforced quota with atomic reserve: concurrent double-sends
        # cannot exceed the limit; failures refund so only successful user
        # turns count.
        quota = reserve_turn(db, guest_client_id)
        if (quota.successful_turns or 0) > GUEST_AI_MESSAGE_LIMIT:
            refund_turn(db, quota)
            db.commit()
            raise HTTPException(status_code=403, detail="GUEST_CHAT_LIMIT_REACHED")
        remaining_after = GUEST_AI_MESSAGE_LIMIT - (quota.successful_turns or 0)
        if request.session_id:
            # Guests never access stored authenticated sessions.
            record = db.get(SessionStateRecord, request.session_id)
            if record is None or record.user_id is not None or (
                    quota.session_id and record.session_id != quota.session_id):
                refund_turn(db, quota)
                db.commit()
                raise HTTPException(status_code=404, detail="Session not found")
        else:
            record = ensure_guest_session(db, quota)
        guest_profile = CustomerProfile.model_validate(record.customer_profile or {})
        if request.current_profile:
            guest_profile = merge_profile(
                guest_profile, request.current_profile.model_dump(exclude_unset=True, mode="json"))
        guest_history = request.history or []
        if not guest_history and record.session_id:
            stored_msgs = list(db.scalars(
                select(ConversationMessage)
                .where(ConversationMessage.session_id == record.session_id)
                .order_by(ConversationMessage.created_at.desc(), ConversationMessage.id.desc())
                .limit(10)
            ))
            if stored_msgs:
                guest_history = [{"role": m.role, "content": m.content} for m in reversed(stored_msgs)]

        message_folded = "".join(c for c in unicodedata.normalize("NFD", request.message.lower())
                                 if unicodedata.category(c) != "Mn").replace("đ", "d").strip()
        message = request.message
        if record.pending_profile:
            if message_folded in {"dung", "dung roi", "xac nhan", "dong y", "ok", "yes"}:
                guest_profile = merge_profile(guest_profile, record.pending_profile)
                record.pending_profile = None
                record.customer_profile = guest_profile.model_dump(mode="json")
                db.commit()
                message = "Tư vấn xe phù hợp"
            elif message_folded in {"khong", "khong dung", "huy", "no"}:
                record.pending_profile = None
                db.commit()
                return ChatResponse(
                    response="Bạn có thể cho biết thông tin đúng để mình cập nhật?",
                    session_id=record.session_id, customer_profile=guest_profile, current_state="NEED_DISCOVERY",
                    guest_client_id=guest_client_id, guest_remaining_turns=remaining_after,
                )
            else:
                return ChatResponse(
                    response="Bạn xác nhận cập nhật thông tin vừa sửa chứ? Trả lời 'đúng' hoặc 'không'.",
                    session_id=record.session_id, customer_profile=guest_profile, current_state="NEED_CONFIRMATION",
                    needs_clarification=True, guest_client_id=guest_client_id, guest_remaining_turns=remaining_after,
                )

        try:
            result = await get_agent().ainvoke({
                "query": message,
                "history": guest_history,
                "session_id": record.session_id,
                "current_profile": guest_profile,
                "ui_context": {
                    **(request.ui_context or {}),
                    "previous_recommended_variant_ids": record.recommended_variant_ids or [],
                },
                "db_session": db,
                "current_state": "START",
            })
        except Exception:
            # Failed requests never consume quota.
            refund_turn(db, quota)
            db.commit()
            raise
        extracted = result.get("extracted_profile") or {}
        if result.get("profile_cleared"):
            guest_profile = CustomerProfile()
            record.customer_profile = guest_profile.model_dump(mode="json")
            record.recommended_variant_ids = []
            record.recommendation_snapshot = []
            db.commit()
        elif result.get("current_state") == "NEED_CONFIRMATION":
            record.pending_profile = result.get("extracted_profile")
        elif not result.get("guardrail_blocked"):
            guest_profile = merge_profile(guest_profile, {
                k: v for k, v in extracted.items() if v is not None and v != []})
        # Persist guest conversation so login migration keeps history/profile/recs.
        record.customer_profile = guest_profile.model_dump(mode="json")
        if result.get("recommendations") is not None:
            record.recommended_variant_ids = [
                c.variant_id if hasattr(c, "variant_id") else c.get("variant_id")
                for c in result.get("recommendations") or []]
            record.recommendation_snapshot = [
                c.model_dump(mode="json") if hasattr(c, "model_dump") else c
                for c in result.get("recommendations") or []]
        db.add(ConversationMessage(id=f"msg-{uuid4()}", session_id=record.session_id,
                                   role="user", content=request.message))
        db.add(ConversationMessage(id=f"msg-{uuid4()}", session_id=record.session_id,
                                   role="assistant", content=result.get("response", "")))
        # Link the quota row to this guest session (the turn was reserved
        # atomically up front; failures refunded above).
        quota.session_id = record.session_id
        db.commit()
        mode, actions = _mode_and_actions(result.get("intent"), result, request.message, *_catalog_names(db))
        return ChatResponse(
            response=result.get("response", ""),
            intent=result.get("intent"),
            response_mode=mode,
            actions=actions,
            extracted_profile=extracted if not result.get("guardrail_blocked") else None,
            recommendations=result.get("recommendations"),
            conflicts=result.get("conflicts"),
            needs_clarification=result.get("needs_clarification", False),
            guardrail_blocked=result.get("guardrail_blocked", False),
            customer_profile=guest_profile,
            current_state=result.get("current_state", "START"),
            session_id=record.session_id,
            guest_client_id=guest_client_id,
            guest_remaining_turns=remaining_after,
            tco=result.get("tco"),
            sources=result.get("sources"),
            customer_contact={
                "phone": guest_profile.phone,
                "full_name": guest_profile.full_name,
                "email": guest_profile.email,
                "city": guest_profile.city,
            } if (guest_profile.phone or guest_profile.full_name or guest_profile.city) else None,
        )
    session_id = request.session_id or f"session-{uuid4()}"
    sessions = SessionService(db)
    profiles = ProfileService(db)
    with stage("profile_load"):
        profile = profiles.get(user.id)
        if user.phone and not profile.phone:
            profile.phone = user.phone
        if user.full_name and not profile.full_name:
            profile.full_name = user.full_name
        if user.city and not profile.city:
            profile.city = user.city
        if user.email and not profile.email:
            profile.email = user.email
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
            .order_by(ConversationMessage.created_at.desc(), ConversationMessage.id.desc())
            .limit(12)
        )
    ][::-1]

    try:
        with stage("agent_total"):
            result = await get_agent().ainvoke({
                "query": message,
                "history": history,
                "session_id": session_id,
                "current_profile": profile,
                "ui_context": {
                    **(request.ui_context or {}),
                    "previous_recommended_variant_ids": record.recommended_variant_ids or [],
                },
                "db_session": db,
                "current_state": "START",
            })
        extracted = result.get("extracted_profile") or {}
        if result.get("profile_cleared"):
            profile = profiles.reset(user.id)
            record.customer_profile = profile.model_dump(mode="json")
            record.recommended_variant_ids = []
            record.recommendation_snapshot = []
            db.commit()
        elif result.get("current_state") == "NEED_CONFIRMATION":
            record.pending_profile = result.get("extracted_profile")
            db.commit()
        elif not result.get("guardrail_blocked"):
            extracted = extracted or _rule_based_extraction(request.message)
            changes = {key: value for key, value in extracted.items()
                       if value is not None and value != []}
            if changes:
                profile = profiles.update(user.id, changes)
                contact_updated = False
                if "phone" in changes and changes["phone"] and user.phone != changes["phone"]:
                    user.phone = changes["phone"]
                    contact_updated = True
                if "full_name" in changes and changes["full_name"] and user.full_name != changes["full_name"]:
                    user.full_name = changes["full_name"]
                    contact_updated = True
                if "city" in changes and changes["city"] and user.city != changes["city"]:
                    user.city = changes["city"]
                    contact_updated = True
                if "email" in changes and changes["email"] and user.email != changes["email"]:
                    user.email = changes["email"]
                    contact_updated = True
                if contact_updated:
                    db.commit()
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
        mode, actions = _mode_and_actions(result.get("intent"), result, request.message, *_catalog_names(db))
        # Persist last TCO context for later consultant handoff.
        if result.get("tco"):
            record.tco_context = result.get("tco")
            db.commit()
        return ChatResponse(
            response=result.get("response", ""),
            intent=result.get("intent"),
            response_mode=mode,
            actions=actions,
            extracted_profile=extracted if not result.get("guardrail_blocked") else None,
            recommendations=result.get("recommendations"),
            conflicts=result.get("conflicts"),
            needs_clarification=result.get("needs_clarification", False),
            guardrail_blocked=result.get("guardrail_blocked", False),
            session_id=session_id,
            message_id=message_id,
            customer_profile=profile,
            current_state=result.get("current_state", "START"),
            tco=result.get("tco"),
            sources=result.get("sources"),
            customer_contact={
                "phone": user.phone,
                "full_name": user.full_name,
                "email": user.email,
                "city": user.city,
            },
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/chat/claim")
def claim_guest_chat(payload: ClaimRequest, user: User = Depends(require_customer),
                     db: Session = Depends(get_db)):
    """One-time idempotent claim: guest session → the authenticated customer."""
    try:
        record = claim_guest_session(db, payload.guest_client_id, payload.session_id, user.id)
    except GuestClaimConflictError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return {"session_id": record.session_id, "claimed_by": user.id}


@router.get("/chat/guest-quota")
def guest_quota(guest_client_id: str, db: Session = Depends(get_db)):
    quota = get_quota(db, guest_client_id)
    used = quota.successful_turns or 0
    return {"limit": GUEST_AI_MESSAGE_LIMIT, "used": used,
            "remaining": max(0, GUEST_AI_MESSAGE_LIMIT - used),
            "session_id": quota.session_id}


@router.get("/status")
async def agent_status():
    return {"status": "ready", "agent": "LangGraph Agent v2.0 (VinFast Copilot)"}
