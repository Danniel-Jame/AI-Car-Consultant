"""Staff notifications: offer new leads to a showroom team, first claim wins.

Flow (decision 0002):

1. Routing picks a pool of consultants; ``offer_lead`` gives each one a
   ``lead_pool`` notice and every active admin a ``lead_new`` notice.
2. ``claim_lead`` sets the owner with one conditional UPDATE, so of two
   consultants clicking at once exactly one wins; the other gets HTTP 409.
3. ``publish_lead`` pushes the fresh state of every notice about the lead to
   the open streams, so the losing consultant's notice flips to "taken" live.

Notice text and claim state are derived from the lead on every read.
"""

from __future__ import annotations

import logging
from collections.abc import Iterable
from datetime import UTC, datetime
from uuid import uuid4

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from src.models.catalog import Vehicle
from src.models.lead import Lead, LeadHistory
from src.models.notification import StaffNotification
from src.models.showroom import Showroom
from src.models.user import User, UserRole
from src.services.lead_routing import RoutingDecision
from src.services.realtime import broker

logger = logging.getLogger(__name__)

POOL = "lead_pool"
ADMIN_NEW = "lead_new"
ASSIGNED = "lead_assigned"
LIST_LIMIT = 30


class LeadNotOfferedError(LookupError):
    """The lead does not exist or was never offered to this consultant."""


class LeadAlreadyClaimedError(ValueError):
    def __init__(self, owner_name: str | None):
        self.owner_name = owner_name
        super().__init__(f"Lead đã được {owner_name or 'tư vấn viên khác'} tiếp nhận.")


def _notice(user_id: str, lead_id: str, kind: str) -> StaffNotification:
    return StaffNotification(id=f"ntf-{uuid4()}", user_id=user_id, lead_id=lead_id, kind=kind)


def offer_lead(session: Session, lead: Lead, decision: RoutingDecision) -> list[tuple[str, str]]:
    """Point the lead's pool notices at ``decision``'s consultants (call before commit).

    Returns ``(user_id, notice_id)`` of notices withdrawn from consultants who
    left the pool, for ``publish_lead``.
    """
    pool = set(decision.consultant_ids)
    existing = list(session.scalars(select(StaffNotification).where(
        StaffNotification.lead_id == lead.lead_id, StaffNotification.kind == POOL)))
    withdrawn = [(item.user_id, item.id) for item in existing if item.user_id not in pool]
    for item in existing:
        if item.user_id in pool:
            item.read_at = None
        else:
            session.delete(item)
    kept = {item.user_id for item in existing}
    session.add_all(_notice(user_id, lead.lead_id, POOL) for user_id in decision.consultant_ids
                    if user_id not in kept)
    informed = set(session.scalars(select(StaffNotification.user_id).where(
        StaffNotification.lead_id == lead.lead_id, StaffNotification.kind == ADMIN_NEW)))
    admins = session.scalars(select(User.id).where(User.role == UserRole.ADMIN, User.active.is_(True)))
    session.add_all(_notice(admin_id, lead.lead_id, ADMIN_NEW) for admin_id in admins if admin_id not in informed)
    return withdrawn


def notify_assigned(session: Session, lead: Lead, consultant_id: str) -> None:
    """An admin handed the lead to ``consultant_id`` (call before commit)."""
    now = datetime.now(UTC)
    session.execute(update(StaffNotification).where(
        StaffNotification.lead_id == lead.lead_id, StaffNotification.kind == POOL,
        StaffNotification.read_at.is_(None)).values(read_at=now))
    notice = session.scalar(select(StaffNotification).where(
        StaffNotification.lead_id == lead.lead_id, StaffNotification.user_id == consultant_id,
        StaffNotification.kind == ASSIGNED))
    if notice is None:
        session.add(_notice(consultant_id, lead.lead_id, ASSIGNED))
    else:
        notice.read_at = None
        notice.created_at = now


def claim_lead(session: Session, lead_id: str, consultant: User) -> Lead:
    offered = session.scalar(select(StaffNotification.id).where(
        StaffNotification.lead_id == lead_id, StaffNotification.user_id == consultant.id,
        StaffNotification.kind == POOL))
    lead = session.get(Lead, lead_id)
    if lead is None or offered is None:
        raise LeadNotOfferedError(lead_id)
    if lead.consultant_id == consultant.id:
        return lead
    now = datetime.now(UTC)
    # The WHERE clause is the lock: only one UPDATE can see consultant_id IS NULL.
    claimed = session.execute(
        update(Lead).where(Lead.lead_id == lead_id, Lead.consultant_id.is_(None))
        .values(consultant_id=consultant.id, assigned_at=now, updated_at=now)
        .execution_options(synchronize_session=False))
    if claimed.rowcount != 1:
        session.rollback()
        session.refresh(lead)
        owner = session.get(User, lead.consultant_id) if lead.consultant_id else None
        raise LeadAlreadyClaimedError((owner.full_name or owner.username) if owner else None)
    # Nothing left to act on for the rest of the team.
    session.execute(update(StaffNotification).where(
        StaffNotification.lead_id == lead_id, StaffNotification.kind == POOL,
        StaffNotification.read_at.is_(None)).values(read_at=now))
    session.add(LeadHistory(id=f"hist-{uuid4()}", lead_id=lead_id, from_status=lead.status,
                            to_status=lead.status, actor_id=consultant.id))
    session.commit()
    session.refresh(lead)
    return lead


def unread_count(session: Session, user_id: str) -> int:
    return session.scalar(select(func.count(StaffNotification.id)).where(
        StaffNotification.user_id == user_id, StaffNotification.read_at.is_(None))) or 0


def serialize(session: Session, notices: Iterable[StaffNotification]) -> list[dict]:
    notices = list(notices)
    if not notices:
        return []
    leads = {lead.lead_id: lead for lead in session.scalars(
        select(Lead).where(Lead.lead_id.in_({n.lead_id for n in notices})))}
    owner_ids = {lead.consultant_id for lead in leads.values() if lead.consultant_id}
    owners = {user.id: (user.full_name or user.username) for user in session.scalars(
        select(User).where(User.id.in_(owner_ids)))} if owner_ids else {}
    showroom_ids = {lead.showroom_id for lead in leads.values() if lead.showroom_id}
    showrooms = {item.id: item.name for item in session.scalars(
        select(Showroom).where(Showroom.id.in_(showroom_ids)))} if showroom_ids else {}
    vehicle_ids = {vid for lead in leads.values() for vid in (lead.interested_vehicle_ids or [])}
    vehicles = dict(session.execute(select(Vehicle.id, Vehicle.name).where(
        Vehicle.id.in_(vehicle_ids))).all()) if vehicle_ids else {}

    items = []
    for notice in notices:
        lead = leads.get(notice.lead_id)
        if lead is None:
            continue
        owner = lead.consultant_id
        state = "open" if owner is None else "mine" if owner == notice.user_id else "taken"
        items.append({
            "id": notice.id,
            "kind": notice.kind,
            "lead_id": lead.lead_id,
            "created_at": notice.created_at,
            "read_at": notice.read_at,
            "customer_name": lead.name,
            "vehicle_names": [vehicles.get(vid, vid) for vid in (lead.interested_vehicle_ids or [])],
            "showroom_id": lead.showroom_id,
            "showroom_name": showrooms.get(lead.showroom_id or ""),
            "source": lead.source,
            "lead_status": lead.status,
            "state": state,
            "owner_name": owners.get(owner or ""),
            "assigned_at": lead.assigned_at,
            "can_claim": notice.kind == POOL and owner is None,
        })
    return items


def list_for(session: Session, user_id: str, limit: int = LIST_LIMIT) -> dict:
    notices = session.scalars(select(StaffNotification).where(StaffNotification.user_id == user_id)
                              .order_by(StaffNotification.created_at.desc(), StaffNotification.id.desc())
                              .limit(limit))
    return {"items": serialize(session, notices), "unread": unread_count(session, user_id)}


def mark_read(session: Session, user_id: str, ids: list[str] | None) -> int:
    query = update(StaffNotification).where(StaffNotification.user_id == user_id,
                                            StaffNotification.read_at.is_(None))
    if ids is not None:
        query = query.where(StaffNotification.id.in_(ids))
    session.execute(query.values(read_at=datetime.now(UTC)))
    session.commit()
    return unread_count(session, user_id)


def publish_lead(session: Session, lead_id: str, withdrawn: Iterable[tuple[str, str]] = ()) -> None:
    """Push the current state of every notice about ``lead_id`` (call after commit)."""
    try:
        notices = list(session.scalars(select(StaffNotification).where(StaffNotification.lead_id == lead_id)))
        for item in serialize(session, notices):
            owner = next(n.user_id for n in notices if n.id == item["id"])
            broker.publish(owner, {"type": "notification", "item": item,
                                   "unread": unread_count(session, owner)})
        for user_id, notice_id in withdrawn:
            broker.publish(user_id, {"type": "notification_removed", "id": notice_id,
                                     "unread": unread_count(session, user_id)})
    except Exception:  # noqa: BLE001 - a push failure must never fail the request that changed the lead
        logger.exception("staff notification push failed for lead %s", lead_id)
