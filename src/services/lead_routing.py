"""Lead routing: which consultants are offered a new lead.

Rule (customer requests 2026-10-12 and 2026-10-13, decision 0002): a new lead
goes to the team of the showroom the customer chose. Every active consultant
of that showroom is notified and the first one to claim it becomes its owner.
A showroom without an active consultant falls back to the consultants of its
city, then to every active consultant. The pool used is recorded as
``assignment_reason``; the lead stays unassigned until someone claims it or an
admin assigns it (``manual``).
"""

from __future__ import annotations

from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from src.models.lead import Lead
from src.models.showroom import Showroom
from src.models.user import User, UserRole

# Still being worked (legacy sales-style values included for rows not yet migrated).
OPEN_STATUSES = ("new", "claimed", "consulted", "contacted", "qualified", "scheduled")


@dataclass(frozen=True)
class RoutingDecision:
    consultant_ids: tuple[str, ...]
    reason: str
    showroom_id: str | None


def _pool(session: Session, *conditions) -> tuple[str, ...]:
    query = (
        select(User.id)
        .where(User.role == UserRole.CONSULTANT, User.active.is_(True), *conditions)
        .order_by(User.created_at.asc(), User.id.asc())
    )
    return tuple(session.scalars(query))


def route_lead(session: Session, *, showroom_id: str | None = None, city: str | None = None) -> RoutingDecision:
    showroom = session.get(Showroom, showroom_id) if showroom_id else None
    if showroom is not None and showroom.active:
        team = _pool(session, User.showroom_id == showroom.id)
        if team:
            return RoutingDecision(team, "showroom", showroom.id)
        city = city or showroom.city
    if city:
        team = _pool(session, User.showroom_id.in_(
            select(Showroom.id).where(Showroom.city == city, Showroom.active.is_(True))))
        if team:
            return RoutingDecision(team, "city", showroom.id if showroom else None)
    return RoutingDecision(_pool(session), "global", showroom.id if showroom else None)


def apply_routing(lead: Lead, decision: RoutingDecision) -> None:
    """Open the lead to the decision's pool; the owner is set when someone claims it."""
    lead.consultant_id = None
    lead.assigned_at = None
    lead.assignment_reason = decision.reason if decision.consultant_ids else None
    if decision.showroom_id and not lead.showroom_id:
        lead.showroom_id = decision.showroom_id
