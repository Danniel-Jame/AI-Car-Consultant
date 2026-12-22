"""Database-derived consultation funnel metrics."""

from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import distinct, func, select
from sqlalchemy.orm import Session

from src.models.catalog import Vehicle, VehicleVariant
from src.models.lead import Lead, LeadVehicle, TestDriveRequest
from src.models.lead_schemas import normalize_lead_status
from src.models.session import ConversationMessage, SessionStateRecord, SessionVariant

STAGES = ("new", "claimed", "consulted", "completed", "lost")


def stage_count_map(db: Session, *conditions) -> dict[str, int]:
    """Leads per consultation stage; legacy sales-style values fold into their stage."""
    rows = db.execute(select(Lead.status, func.count(Lead.lead_id)).where(*conditions)
                      .group_by(Lead.status)).all()
    counts = dict.fromkeys(STAGES, 0)
    for status, count in rows:
        key = normalize_lead_status(status)
        counts[key] = counts.get(key, 0) + count
    return counts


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
    stage_counts = stage_count_map(db, *lead_filter)
    classes = dict(db.execute(select(Lead.classification, func.count(Lead.lead_id))
                              .where(Lead.classification.is_not(None), *lead_filter)
                              .group_by(Lead.classification)).all())
    confirmed_drives = db.scalar(select(func.count(Lead.lead_id)).where(
        Lead.test_drive_confirmed.is_(True), *lead_filter)) or 0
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
        "new_leads": stage_counts["new"],
        "claimed_leads": stage_counts["claimed"],
        "consulted_leads": stage_counts["consulted"],
        "completed_leads": stage_counts["completed"],
        "lost_leads": stage_counts["lost"],
        "completion_rate": stage_counts["completed"] / leads if leads else 0.0,
        "classifications": {key: classes.get(key, 0) for key in ("hot", "considering", "no_need")},
        "test_drive_confirmed_leads": confirmed_drives,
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

    def status_counts(*conditions) -> dict[str, int]:
        return stage_count_map(db, *conditions)

    def summary(counts: dict[str, int], *conditions) -> dict:
        total = sum(counts.values())
        completed = counts["completed"]
        hot = db.scalar(select(func.count(Lead.lead_id)).where(Lead.classification == "hot", *conditions)) or 0
        drives_confirmed = db.scalar(select(func.count(Lead.lead_id)).where(
            Lead.test_drive_confirmed.is_(True), *conditions)) or 0
        return {"total": total, "open": counts["new"] + counts["claimed"] + counts["consulted"],
                "new": counts["new"], "claimed": counts["claimed"], "consulted": counts["consulted"],
                "completed": completed, "lost": counts["lost"], "hot": hot,
                "test_drive_confirmed": drives_confirmed,
                "completion_rate": completed / total if total else 0.0}

    showrooms = []
    for showroom in db.scalars(select(Showroom).order_by(Showroom.city, Showroom.name)):
        counts = status_counts(Lead.showroom_id == showroom.id)
        scope = (Lead.showroom_id == showroom.id,)
        drives = db.scalar(select(func.count(TestDriveRequest.id))
                           .where(TestDriveRequest.showroom_id == showroom.id)) or 0
        team = db.scalar(select(func.count(User.id)).where(
            User.role == UserRole.CONSULTANT, User.active.is_(True), User.showroom_id == showroom.id)) or 0
        showrooms.append({"id": showroom.id, "name": showroom.name, "city": showroom.city,
                          "city_name": CITY_LABELS.get(showroom.city, showroom.city),
                          "consultants": team, "test_drives": drives, **summary(counts, *scope)})
    unrouted = status_counts(Lead.showroom_id.is_(None))
    consultants = []
    showroom_names = {item["id"]: item["name"] for item in showrooms}
    for user in db.scalars(select(User).where(User.role == UserRole.CONSULTANT, User.active.is_(True))
                           .order_by(User.username)):
        counts = status_counts(Lead.consultant_id == user.id)
        consultants.append({"id": user.id, "name": user.full_name or user.username,
                            "showroom_id": user.showroom_id,
                            "showroom_name": showroom_names.get(user.showroom_id or ""),
                            **summary(counts, Lead.consultant_id == user.id)})
    sources = dict(db.execute(select(func.coalesce(Lead.source, "contact"), func.count(Lead.lead_id))
                              .group_by(func.coalesce(Lead.source, "contact"))).all())
    reasons = dict(db.execute(select(func.coalesce(Lead.assignment_reason, "unassigned"), func.count(Lead.lead_id))
                              .group_by(func.coalesce(Lead.assignment_reason, "unassigned"))).all())
    customers = db.scalar(select(func.count(User.id)).where(User.role == UserRole.CUSTOMER)) or 0
    return {
        "funnel": conversion_metrics(db),
        "status_counts": status_counts(),
        "showrooms": showrooms,
        "unrouted": summary(unrouted, Lead.showroom_id.is_(None)),
        "consultants": consultants,
        "sources": sources,
        "assignment_reasons": reasons,
        "customers": customers,
        "unassigned_leads": db.scalar(select(func.count(Lead.lead_id)).where(Lead.consultant_id.is_(None))) or 0,
        "trend": daily_trend(db, None, days=days),
    }


def vehicle_trends(db: Session, days: int = 30, today: date | None = None) -> dict:
    """Interest per model: this period against the one before, plus a lead series.

    A lead counts once for every model it names. Test drives count the model of
    the booked variant. "completed" counts the period's leads whose consultation is closed.
    Day boundaries use the showroom calendar (``SHOWROOM_TZ``). The series
    splits the period into equal buckets from its first day (7 days -> 7 x 1
    day, 30 -> 6 x 5 days, 90 -> 6 x 15 days).
    """
    today = today or datetime.now(SHOWROOM_TZ).date()
    start = today - timedelta(days=days - 1)
    prev_start = start - timedelta(days=days)
    since = datetime.combine(prev_start, datetime.min.time(), SHOWROOM_TZ).astimezone(UTC)
    size = max(1, days // 6)
    buckets = -(-days // size)
    bucket_starts = [start + timedelta(days=size * i) for i in range(buckets)]

    def local_day(moment: datetime) -> date:
        aware = moment if moment.tzinfo else moment.replace(tzinfo=UTC)
        return aware.astimezone(SHOWROOM_TZ).date()

    names = dict(db.execute(select(Vehicle.id, Vehicle.name)).all())
    stats: dict[str, dict] = {}

    def entry(vehicle_id: str) -> dict:
        return stats.setdefault(vehicle_id, {
            "vehicle_id": vehicle_id, "name": names.get(vehicle_id, vehicle_id),
            "leads": 0, "previous_leads": 0, "test_drives": 0, "previous_test_drives": 0,
            "completed": 0, "series": [0] * buckets,
        })

    lead_rows = db.execute(
        select(LeadVehicle.vehicle_id, Lead.created_at, Lead.status)
        .join(Lead, Lead.lead_id == LeadVehicle.lead_id)
        .where(Lead.created_at >= since)).all()
    for vehicle_id, created_at, status in lead_rows:
        day = local_day(created_at)
        item = entry(vehicle_id)
        if day >= start:
            item["leads"] += 1
            item["completed"] += normalize_lead_status(status) == "completed"
            item["series"][min((day - start).days // size, buckets - 1)] += 1
        elif day >= prev_start:
            item["previous_leads"] += 1
    drive_rows = db.execute(
        select(VehicleVariant.vehicle_id, TestDriveRequest.created_at)
        .join(VehicleVariant, VehicleVariant.id == TestDriveRequest.variant_id)
        .where(TestDriveRequest.created_at >= since)).all()
    for vehicle_id, created_at in drive_rows:
        day = local_day(created_at)
        if day >= start:
            entry(vehicle_id)["test_drives"] += 1
        elif day >= prev_start:
            entry(vehicle_id)["previous_test_drives"] += 1

    total = sum(item["leads"] for item in stats.values())
    vehicles = []
    for item in stats.values():
        if not (item["leads"] or item["previous_leads"] or item["test_drives"]):
            continue
        previous = item["previous_leads"]
        item["change"] = item["leads"] - previous
        item["change_rate"] = (item["leads"] - previous) / previous if previous else None
        item["share"] = item["leads"] / total if total else 0.0
        item["completion_rate"] = item["completed"] / item["leads"] if item["leads"] else 0.0
        vehicles.append(item)
    vehicles.sort(key=lambda item: (-item["leads"], item["name"]))
    return {
        "days": days,
        "period": {"start": start.isoformat(), "end": today.isoformat()},
        "previous_period": {"start": prev_start.isoformat(), "end": (start - timedelta(days=1)).isoformat()},
        "bucket_days": size,
        "bucket_starts": [day.isoformat() for day in bucket_starts],
        "totals": {
            "leads": total,
            "previous_leads": sum(item["previous_leads"] for item in stats.values()),
            "test_drives": sum(item["test_drives"] for item in stats.values()),
            "completed": sum(item["completed"] for item in stats.values()),
        },
        "vehicles": vehicles,
    }
