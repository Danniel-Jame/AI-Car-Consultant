"""Database-derived consultation funnel metrics."""

from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import distinct, func, select
from sqlalchemy.orm import Session

from src.models.catalog import Vehicle
from src.models.lead import Lead, LeadVehicle, TestDriveRequest
from src.models.session import ConversationMessage, SessionStateRecord, SessionVariant


def conversion_metrics(db: Session, consultant_id: str | None = None) -> dict:
    scoped_session_ids = select(Lead.session_id).where(Lead.consultant_id == consultant_id) if consultant_id else None
    scoped_lead_ids = select(Lead.lead_id).where(Lead.consultant_id == consultant_id) if consultant_id else None
    conversation_query = (
        select(func.count(distinct(SessionStateRecord.session_id)))
        .join(ConversationMessage, ConversationMessage.session_id == SessionStateRecord.session_id)
        .where(ConversationMessage.role == "user")
    )
    if consultant_id is None:
        conversation_query = conversation_query.where(SessionStateRecord.user_id.is_not(None))
    if scoped_session_ids is not None:
        conversation_query = conversation_query.where(SessionStateRecord.session_id.in_(scoped_session_ids))
    conversations = db.scalar(conversation_query) or 0
    recommended_query = (
        select(func.count(distinct(SessionVariant.session_id)))
        .join(SessionStateRecord, SessionStateRecord.session_id == SessionVariant.session_id)
        .where(SessionVariant.role == "recommended")
    )
    if consultant_id is None:
        recommended_query = recommended_query.where(SessionStateRecord.user_id.is_not(None))
    if scoped_session_ids is not None:
        recommended_query = recommended_query.where(SessionVariant.session_id.in_(scoped_session_ids))
    recommended = db.scalar(recommended_query) or 0
    lead_filter = [Lead.consultant_id == consultant_id] if consultant_id else []
    leads = db.scalar(select(func.count(Lead.lead_id)).where(*lead_filter)) if lead_filter else (
        db.scalar(select(func.count(Lead.lead_id))) or 0)
    new_leads = db.scalar(select(func.count(Lead.lead_id)).where(
        Lead.status == "new", *lead_filter)) or 0
    contacted = db.scalar(select(func.count(Lead.lead_id)).where(
        Lead.status == "contacted", *lead_filter)) or 0
    qualified = db.scalar(select(func.count(Lead.lead_id)).where(
        Lead.status.in_(["qualified", "scheduled"]), *lead_filter)) or 0
    converted = db.scalar(select(func.count(Lead.lead_id)).where(
        Lead.status == "converted", *lead_filter)) or 0
    lost = db.scalar(select(func.count(Lead.lead_id)).where(
        Lead.status == "lost", *lead_filter)) or 0
    drive_query = select(func.count(TestDriveRequest.id))
    drive_status_query = select(TestDriveRequest.status, func.count(TestDriveRequest.id)).group_by(TestDriveRequest.status)
    if scoped_lead_ids is not None:
        drive_query = drive_query.where(TestDriveRequest.lead_id.in_(scoped_lead_ids))
        drive_status_query = drive_status_query.where(TestDriveRequest.lead_id.in_(scoped_lead_ids))
    drives = db.scalar(drive_query) or 0
    drive_rows = db.execute(drive_status_query).all()
    drives_by_status = {"requested": 0, "scheduled": 0, "completed": 0, "cancelled": 0}
    drives_by_status.update({status: count for status, count in drive_rows})
    converted_conversations = db.scalar(select(func.count(distinct(Lead.session_id)))
                                        .join(ConversationMessage,
                                              ConversationMessage.session_id == Lead.session_id)
                                        .where(ConversationMessage.role == "user",
                                               *lead_filter)) or 0
    converted_drive_query = select(func.count(distinct(TestDriveRequest.lead_id)))
    if scoped_lead_ids is not None:
        converted_drive_query = converted_drive_query.where(TestDriveRequest.lead_id.in_(scoped_lead_ids))
    converted_leads = db.scalar(converted_drive_query) or 0
    top_rows = db.execute(
        select(LeadVehicle.vehicle_id, Vehicle.name, func.count(distinct(LeadVehicle.lead_id)))
        .join(Lead, Lead.lead_id == LeadVehicle.lead_id)
        .join(Vehicle, Vehicle.id == LeadVehicle.vehicle_id)
        .where(*lead_filter)
        .group_by(LeadVehicle.vehicle_id, Vehicle.name)
        .order_by(func.count(distinct(LeadVehicle.lead_id)).desc())
        .limit(5)
    ).all()
    return {
        "conversations": conversations,
        "recommendation_reached": recommended,
        "leads": leads,
        "new_leads": new_leads,
        "contacted_leads": contacted,
        "qualified_leads": qualified,
        "converted_leads": converted,
        "lost_leads": lost,
        "conversion_rate": converted / leads if leads else 0.0,
        "test_drive_requests": drives,
        "drives_by_status": drives_by_status,
        "top_vehicles": [{"vehicle_id": vid, "name": name, "leads": count} for vid, name, count in top_rows],
        "conversations_with_lead": converted_conversations,
        "leads_with_test_drive": converted_leads,
        "conversation_to_lead_rate": converted_conversations / conversations if conversations else 0.0,
        "lead_to_test_drive_rate": converted_leads / leads if leads else 0.0,
    }


# Day boundaries follow the showroom's local calendar, not UTC.
SHOWROOM_TZ = ZoneInfo("Asia/Ho_Chi_Minh")


def daily_trend(db: Session, consultant_id: str | None, days: int = 30, today: date | None = None) -> list[dict]:
    """New leads and test-drive requests per local day, oldest first, zero-filled.

    ``consultant_id=None`` aggregates the whole system (admin scope).
    """
    today = today or datetime.now(SHOWROOM_TZ).date()
    start = today - timedelta(days=days - 1)
    since = datetime.combine(start, datetime.min.time(), SHOWROOM_TZ).astimezone(UTC)
    scope = [Lead.consultant_id == consultant_id] if consultant_id is not None else []
    lead_times = db.scalars(select(Lead.created_at).where(*scope, Lead.created_at >= since)).all()
    drive_times = db.scalars(
        select(TestDriveRequest.created_at)
        .join(Lead, Lead.lead_id == TestDriveRequest.lead_id)
        .where(*scope, TestDriveRequest.created_at >= since)).all()
    buckets = {start + timedelta(days=offset): {"leads": 0, "test_drives": 0} for offset in range(days)}

    def local_day(moment: datetime) -> date:
        # SQLite returns naive timestamps; they are stored as UTC.
        aware = moment if moment.tzinfo else moment.replace(tzinfo=UTC)
        return aware.astimezone(SHOWROOM_TZ).date()

    for moment in lead_times:
        if (day := local_day(moment)) in buckets:
            buckets[day]["leads"] += 1
    for moment in drive_times:
        if (day := local_day(moment)) in buckets:
            buckets[day]["test_drives"] += 1
    return [{"date": day.isoformat(), **counts} for day, counts in buckets.items()]


def system_overview(db: Session, days: int = 30) -> dict:
    """Admin dashboard: system funnel plus showroom, consultant and source breakdowns."""
    from src.models.showroom import CITY_LABELS, Showroom
    from src.models.user import User, UserRole

    open_statuses = ["new", "contacted", "qualified", "scheduled"]

    def status_counts(*conditions) -> dict[str, int]:
        rows = db.execute(select(Lead.status, func.count(Lead.lead_id)).where(*conditions)
                          .group_by(Lead.status)).all()
        counts: dict[str, int] = {}
        for status, count in rows:
            key = "qualified" if status == "scheduled" else status
            counts[key] = counts.get(key, 0) + count
        return counts

    def summary(counts: dict[str, int]) -> dict:
        total = sum(counts.values())
        converted = counts.get("converted", 0)
        return {"total": total, "open": sum(counts.get(k, 0) for k in open_statuses if k != "scheduled"),
                "converted": converted, "lost": counts.get("lost", 0),
                "conversion_rate": converted / total if total else 0.0}

    showrooms = []
    for showroom in db.scalars(select(Showroom).order_by(Showroom.city, Showroom.name)):
        counts = status_counts(Lead.showroom_id == showroom.id)
        drives = db.scalar(select(func.count(TestDriveRequest.id))
                           .where(TestDriveRequest.showroom_id == showroom.id)) or 0
        team = db.scalar(select(func.count(User.id)).where(
            User.role == UserRole.CONSULTANT, User.active.is_(True), User.showroom_id == showroom.id)) or 0
        showrooms.append({"id": showroom.id, "name": showroom.name, "city": showroom.city,
                          "city_name": CITY_LABELS.get(showroom.city, showroom.city),
                          "consultants": team, "test_drives": drives, **summary(counts)})
    unrouted = status_counts(Lead.showroom_id.is_(None))
    consultants = []
    showroom_names = {item["id"]: item["name"] for item in showrooms}
    for user in db.scalars(select(User).where(User.role == UserRole.CONSULTANT, User.active.is_(True))
                           .order_by(User.username)):
        counts = status_counts(Lead.consultant_id == user.id)
        consultants.append({"id": user.id, "name": user.full_name or user.username,
                            "showroom_id": user.showroom_id,
                            "showroom_name": showroom_names.get(user.showroom_id or ""),
                            **summary(counts)})
    sources = dict(db.execute(select(func.coalesce(Lead.source, "contact"), func.count(Lead.lead_id))
                              .group_by(func.coalesce(Lead.source, "contact"))).all())
    reasons = dict(db.execute(select(func.coalesce(Lead.assignment_reason, "unassigned"), func.count(Lead.lead_id))
                              .group_by(func.coalesce(Lead.assignment_reason, "unassigned"))).all())
    customers = db.scalar(select(func.count(User.id)).where(User.role == UserRole.CUSTOMER)) or 0
    return {
        "funnel": conversion_metrics(db),
        "status_counts": status_counts(),
        "showrooms": showrooms,
        "unrouted": summary(unrouted),
        "consultants": consultants,
        "sources": sources,
        "assignment_reasons": reasons,
        "customers": customers,
        "unassigned_leads": db.scalar(select(func.count(Lead.lead_id)).where(Lead.consultant_id.is_(None))) or 0,
        "trend": daily_trend(db, None, days=days),
    }
