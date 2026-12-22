"""Server-enforced guest AI chat quota (REQUEST PART 2)."""

from __future__ import annotations

import os
from uuid import uuid4

from sqlalchemy.orm import Session

from src.models.lead import GuestChatQuota
from src.models.session import ConversationMessage, SessionStateRecord

GUEST_AI_MESSAGE_LIMIT = int(os.getenv("GUEST_AI_MESSAGE_LIMIT", "5"))


class GuestLimitReachedError(LookupError):
    pass


class GuestClaimConflictError(ValueError):
    pass


def get_quota(db: Session, guest_client_id: str) -> GuestChatQuota:
    quota = db.get(GuestChatQuota, guest_client_id)
    if quota is None:
        quota = GuestChatQuota(guest_client_id=guest_client_id, successful_turns=0)
        db.add(quota)
        db.flush()
    return quota


def check_quota(db: Session, guest_client_id: str) -> tuple[GuestChatQuota, int]:
    quota = get_quota(db, guest_client_id)
    remaining = GUEST_AI_MESSAGE_LIMIT - (quota.successful_turns or 0)
    if remaining <= 0:
        raise GuestLimitReachedError("GUEST_CHAT_LIMIT_REACHED")
    return quota, remaining - 1  # remaining AFTER this successful turn


def reserve_turn(db: Session, guest_client_id: str) -> GuestChatQuota:
    """Atomically reserve one turn (DB-level increment, no lost updates).

    Callers must call either consume_turn (agent succeeded) or refund_turn
    (agent failed / over-limit) so only successful turns count.
    """
    from sqlalchemy import update as sa_update

    get_quota(db, guest_client_id)
    db.execute(sa_update(GuestChatQuota).where(
        GuestChatQuota.guest_client_id == guest_client_id).values(
        successful_turns=GuestChatQuota.successful_turns + 1))
    db.flush()
    quota = db.get(GuestChatQuota, guest_client_id)
    assert quota is not None
    return quota


def refund_turn(db: Session, quota: GuestChatQuota) -> None:
    from sqlalchemy import update as sa_update

    db.execute(sa_update(GuestChatQuota).where(
        GuestChatQuota.guest_client_id == quota.guest_client_id).values(
        successful_turns=GuestChatQuota.successful_turns - 1))
    db.flush()


def record_success(db: Session, quota: GuestChatQuota, session_id: str) -> None:
    quota.successful_turns = (quota.successful_turns or 0) + 1
    quota.session_id = session_id
    db.flush()


def ensure_guest_session(db: Session, quota: GuestChatQuota) -> SessionStateRecord:
    if quota.session_id:
        record = db.get(SessionStateRecord, quota.session_id)
        if record is not None:
            return record
    session_id = f"guest-{uuid4()}"
    record = SessionStateRecord(session_id=session_id, user_id=None, guest_client_id=quota.guest_client_id,
                                agent_stage="START", selected_variant_ids=[],
                                recommended_variant_ids=[], compare_variant_ids=[])
    db.add(record)
    db.flush()
    quota.session_id = session_id
    db.flush()
    return record


def claim_guest_session(db: Session, guest_client_id: str, session_id: str, customer_id: str) -> SessionStateRecord:
    """Atomically attach a guest session to exactly one customer.

    Idempotent for the owning customer; another customer gets a conflict.
    """
    quota = db.get(GuestChatQuota, guest_client_id)
    record = db.get(SessionStateRecord, session_id)
    if quota is None or record is None:
        raise LookupError("Guest session not found")
    if quota.session_id != session_id:
        raise GuestClaimConflictError("Guest session does not match this browser")
    if quota.claimed_by is not None and quota.claimed_by != customer_id:
        raise GuestClaimConflictError("Guest session already claimed by another account")
    if record.user_id is not None and record.user_id != customer_id:
        raise GuestClaimConflictError("Session already owned by another account")
    quota.claimed_by = customer_id
    record.user_id = customer_id
    record.guest_client_id = None
    # Copy guest turns into the owned session namespace is unnecessary:
    # ConversationMessage rows are keyed by session_id and travel with the claim.
    # Append a marker so the consultant sees the handoff origin.
    db.add(ConversationMessage(id=f"msg-{uuid4()}", session_id=session_id,
                               role="assistant",
                               content="Lịch sử trò chuyện trước đăng nhập đã được giữ lại."))

    from src.models.user import User
    user = db.get(User, customer_id)
    if user and record.customer_profile and isinstance(record.customer_profile, dict):
        cp = record.customer_profile
        if cp.get("phone") and not user.phone:
            user.phone = cp["phone"]
        if cp.get("full_name") and not user.full_name:
            user.full_name = cp["full_name"]
        if cp.get("city") and not user.city:
            user.city = cp["city"]

    db.commit()
    db.refresh(record)
    return record
