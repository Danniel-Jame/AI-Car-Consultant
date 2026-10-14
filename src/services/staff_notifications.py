"""Staff notifications: offer new leads to a showroom team, first claim wins.

Flow (decision 0002):

1. Routing picks a pool of consultants; ``offer_lead`` gives each one a
   ``lead_pool`` notice.
2. ``claim_lead`` sets the owner with one conditional UPDATE, so of two
   consultants clicking at once exactly one wins; the other gets HTTP 409.
3. ``publish_lead`` pushes the fresh state of every notice about the lead to
   the open streams, so the losing consultant's notice flips to "taken" live.

Admins are not told about every lead (2026-10-14): they get a notice only
when a lead needs them — ``lead_no_team`` when the chosen showroom has no
active consultant (or no pool exists at all), ``lead_unclaimed`` when nobody
claimed a new lead within ``UNCLAIMED_AFTER``. Both are marked read as soon as
the lead has an owner.

Notice text and claim state are derived from the lead on every read.
"""

from __future__ import annotations

import logging
from collections.abc import Iterable
from datetime import UTC, datetime, timedelta
from uuid import uuid4

from sqlalchemy import case, func, select, update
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
ASSIGNED = "lead_assigned"
ADMIN_NO_TEAM = "lead_no_team"
ADMIN_UNCLAIMED = "lead_unclaimed"
ADMIN_KINDS = (ADMIN_NO_TEAM, ADMIN_UNCLAIMED)
# Notices that stop needing action once the lead has an owner.
RESOLVED_BY_OWNER = (POOL, *ADMIN_KINDS)
UNCLAIMED_AFTER = timedelta(minutes=30)
LIST_LIMIT = 30


class LeadNotOfferedError(LookupError):
    """The lead does not exist or was never offered to this consultant."""


class LeadAlreadyClaimedError(ValueError):
    def __init__(self, owner_name: str | None):
        self.owner_name = owner_name
        # The owner's name is not shown to the rest of the team.
        super().__init__("Lead đã được tiếp nhận.")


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
    no_team = not decision.consultant_ids or decision.reason == "global" or (
        decision.showroom_id is not None and decision.reason != "showroom")
    if no_team:
        _notify_admins(session, lead.lead_id, ADMIN_NO_TEAM)
    return withdrawn


def _notify_admins(session: Session, lead_id: str, kind: str) -> None:
    informed = set(session.scalars(select(StaffNotification.user_id).where(
        StaffNotification.lead_id == lead_id, StaffNotification.kind == kind)))
    admins = session.scalars(select(User.id).where(User.role == UserRole.ADMIN, User.active.is_(True)))
    session.add_all(_notice(admin_id, lead_id, kind) for admin_id in admins if admin_id not in informed)


def escalate_unclaimed(session: Session, now: datetime | None = None) -> list[str]:
    """Tell admins about new leads nobody claimed within ``UNCLAIMED_AFTER`` (commits)."""
    cutoff = (now or datetime.now(UTC)) - UNCLAIMED_AFTER
    already = select(StaffNotification.lead_id).where(StaffNotification.kind.in_(ADMIN_KINDS))
    lead_ids = list(session.scalars(select(Lead.lead_id).where(
        Lead.consultant_id.is_(None), Lead.status == "new", Lead.created_at <= cutoff,
        Lead.lead_id.not_in(already))))
    for lead_id in lead_ids:
        _notify_admins(session, lead_id, ADMIN_UNCLAIMED)
    if lead_ids:
        session.commit()
    return lead_ids


def notify_assigned(session: Session, lead: Lead, consultant_id: str) -> None:
    """An admin handed the lead to ``consultant_id`` (call before commit)."""
    now = datetime.now(UTC)
    session.execute(update(StaffNotification).where(
        StaffNotification.lead_id == lead.lead_id, StaffNotification.kind.in_(RESOLVED_BY_OWNER),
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
    previous_status = lead.status
    # Taking the lead is the "Đã nhận" stage.
    claimed = session.execute(
        update(Lead).where(Lead.lead_id == lead_id, Lead.consultant_id.is_(None))
        .values(consultant_id=consultant.id, assigned_at=now, updated_at=now,
                status=case((Lead.status == "new", "claimed"), else_=Lead.status))
        .execution_options(synchronize_session=False))
    if claimed.rowcount != 1:
        session.rollback()
        session.refresh(lead)
        owner = session.get(User, lead.consultant_id) if lead.consultant_id else None
        raise LeadAlreadyClaimedError((owner.full_name or owner.username) if owner else None)
    # Nothing left to act on for the rest of the team.
    session.execute(update(StaffNotification).where(
        StaffNotification.lead_id == lead_id, StaffNotification.kind.in_(RESOLVED_BY_OWNER),
        StaffNotification.read_at.is_(None)).values(read_at=now))
    session.commit()
    session.refresh(lead)
    session.add(LeadHistory(id=f"hist-{uuid4()}", lead_id=lead_id, from_status=previous_status,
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
    areas = lead_areas(session, leads.values(), showrooms)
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
            "area": areas.get(lead.lead_id),
            "source": lead.source,
            "lead_status": lead.status,
            "state": state,
            # Only admins see who took a lead; the team just sees "taken".
            "owner_name": owners.get(owner or "") if notice.kind in ADMIN_KINDS else None,
            "assigned_at": lead.assigned_at,
            "can_claim": notice.kind == POOL and owner is None,
        })
    return items


CITY_LABELS = {"hn": "Hà Nội", "hcm": "TP. Hồ Chí Minh"}


def lead_areas(session: Session, leads: Iterable[Lead], showroom_names: dict[str, str]) -> dict[str, str | None]:
    """Where each lead is handled: its showroom, else the city of the consultants it was offered to."""
    leads = list(leads)
    pool_cities: dict[str, set[str]] = {}
    unplaced = [lead.lead_id for lead in leads if not lead.showroom_id]
    if unplaced:
        for lead_id, city in session.execute(
                select(StaffNotification.lead_id, Showroom.city)
                .join(User, User.id == StaffNotification.user_id)
                .join(Showroom, Showroom.id == User.showroom_id)
                .where(StaffNotification.lead_id.in_(unplaced), StaffNotification.kind == POOL)).all():
            pool_cities.setdefault(lead_id, set()).add(city)
    areas: dict[str, str | None] = {}
    for lead in leads:
        cities = pool_cities.get(lead.lead_id)
        if lead.showroom_id:
            areas[lead.lead_id] = showroom_names.get(lead.showroom_id)
        elif cities and len(cities) == 1:
            city = next(iter(cities))
            areas[lead.lead_id] = f"Khu vực {CITY_LABELS.get(city, city)}"
        else:
            areas[lead.lead_id] = "Toàn hệ thống" if cities else None
    return areas


def list_for(session: Session, user_id: str, limit: int = LIST_LIMIT, *, is_admin: bool = False) -> dict:
    if is_admin:
        escalate_unclaimed(session)
    notices = session.scalars(select(StaffNotification).where(StaffNotification.user_id == user_id)
                              .order_by(StaffNotification.created_at.desc(), StaffNotification.id.desc())
                              .limit(limit))
    return {"items": serialize(session, notices), "unread": unread_count(session, user_id)}


def open_pool_for(session: Session, user_id: str, *, is_admin: bool = False) -> dict:
    """Every lead still waiting for an owner that this staff member can act on,
    longest-waiting first. Unlike the notice list it is not capped, so an old
    unclaimed lead never scrolls out of sight. Consultants get their pool offers;
    admins get the leads that need assigning."""
    if is_admin:
        escalate_unclaimed(session)
    kinds = ADMIN_KINDS if is_admin else (POOL,)
    notices = session.scalars(
        select(StaffNotification)
        .join(Lead, Lead.lead_id == StaffNotification.lead_id)
        .where(StaffNotification.user_id == user_id, StaffNotification.kind.in_(kinds),
               Lead.consultant_id.is_(None))
        .order_by(Lead.created_at.asc(), StaffNotification.id.asc()))
    # One row per lead (an admin can hold both a no-team and an unclaimed notice).
    unique: dict[str, StaffNotification] = {}
    for notice in notices:
        unique.setdefault(notice.lead_id, notice)
    items = serialize(session, unique.values())
    created = dict(session.execute(select(Lead.lead_id, Lead.created_at).where(
        Lead.lead_id.in_(list(unique)))).all()) if unique else {}
    for item in items:
        item["lead_created_at"] = created.get(item["lead_id"])
    return {"items": items}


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
