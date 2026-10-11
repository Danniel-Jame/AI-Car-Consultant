"""Behavior Intelligence — interpretation of showroom behavior.

Separate state (BehaviorProfile), separate namespace, rule-based ONLY.
No ML probabilities are produced here: without legitimate purchase
labels, any "purchase probability" would be fabrication. Outputs are
counts, rankings, and transparent rule-derived stages for consultants.
"""

from collections import Counter
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from src.models.behavior import BEHAVIOR_EVENT_TYPES, EXPERIENCE_MODES, BehaviorEvent
from src.models.foundation import Part


class BehaviorValidationError(ValueError):
    pass


# Metadata keys that must never be persisted (PII / free text).
STRIPPED_METADATA_KEYS = frozenset({
    "phone", "email", "address", "name", "note", "message", "content",
    "question", "answer", "password", "token",
})

PART_INTEREST_BUCKETS = {
    "adas": "adas_interest",
    "charging_port": "charging_interest",
    "charging_system": "charging_interest",
    "front_wheel": "wheel_interest",
    "rear_wheel": "wheel_interest",
}


def record_event(
    session: Session,
    *,
    user_id: str | None = None,
    session_id: str | None = None,
    vehicle_id: str | None = None,
    variant_id: str | None = None,
    event_type: str,
    part_id: str | None = None,
    experience_mode: str | None = None,
    metadata: dict | None = None,
) -> BehaviorEvent:
    """Validate and persist one behavior event. Raises on bad vocabulary."""
    if event_type not in BEHAVIOR_EVENT_TYPES:
        raise BehaviorValidationError(f"unknown event_type '{event_type}'")
    if experience_mode is not None and experience_mode not in EXPERIENCE_MODES:
        raise BehaviorValidationError(f"unknown experience_mode '{experience_mode}'")
    clean = {k: v for k, v in (metadata or {}).items() if k not in STRIPPED_METADATA_KEYS}
    event = BehaviorEvent(
        user_id=user_id,
        session_id=session_id,
        vehicle_id=vehicle_id,
        variant_id=variant_id,
        event_type=event_type,
        part_id=part_id,
        experience_mode=experience_mode,
        metadata_json=clean,
    )
    session.add(event)
    session.flush()
    return event


def _journey_stage(event_types: set[str]) -> str:
    if "test_drive_submit" in event_types:
        return "conversion"
    if event_types & {"tco_calculate", "compare_complete", "vehicle_part_ai_question", "ai_question"}:
        return "evaluation"
    if event_types & {"vehicle_part_click", "vehicle_explore_open", "vehicle_interior_open", "compare_add"}:
        return "exploration"
    if "vehicle_view" in event_types:
        return "discovery"
    return "browsing"


def _part_categories(session: Session, part_ids: set[str]) -> dict[str, str | None]:
    if not part_ids:
        return {}
    rows = session.execute(
        select(Part.id, Part.category).where(Part.id.in_(part_ids))
    ).all()
    return {pid: cat for pid, cat in rows}


def summarize_events(events: list[BehaviorEvent], session: Session) -> dict:
    """Aggregate a list of events into a BehaviorProfile dict (rule-based)."""
    vehicle_counts: Counter = Counter(e.vehicle_id for e in events if e.vehicle_id)
    part_counts: Counter = Counter(e.part_id for e in events if e.part_id)
    types = {e.event_type for e in events}
    categories = _part_categories(session, set(part_counts))
    topic_counts: Counter = Counter()
    for pid, count in part_counts.items():
        cat = (categories.get(pid) or "").lower()
        if "adas" in cat or pid == "adas":
            topic_counts["adas"] += count
        if "interior" in cat:
            topic_counts["interior"] += count
        bucket = PART_INTEREST_BUCKETS.get(pid)
        if bucket:
            topic_counts[bucket] += count
    if types & {"tco_calculate"}:
        topic_counts["tco"] += 1
    if types & {"compare_add", "compare_complete"}:
        topic_counts["compare"] += 1

    recent = []
    for e in sorted(events, key=lambda x: x.created_at or datetime.min, reverse=True)[:8]:
        recent.append({
            "event_type": e.event_type,
            "vehicle_id": e.vehicle_id,
            "part_id": e.part_id,
            "created_at": (e.created_at or datetime.now(UTC)).isoformat(),
        })
    primary_vehicle = vehicle_counts.most_common(1)[0][0] if vehicle_counts else None
    intent_signals = sorted(t for t in (
        "compared" if types & {"compare_add", "compare_complete"} else None,
        "calculated_tco" if "tco_calculate" in types else None,
        "asked_ai" if types & {"ai_question", "vehicle_part_ai_question"} else None,
        "submitted_test_drive" if "test_drive_submit" in types else None,
    ) if t)
    if "submitted_test_drive" in intent_signals:
        next_action = "Xác nhận lịch lái thử và chuẩn bị nội dung theo mối quan tâm đã ghi nhận."
    elif "calculated_tco" in intent_signals or "compared" in intent_signals:
        next_action = "Mời khách lái thử và trình diễn các tính năng khách đã quan tâm."
    elif part_counts:
        next_action = "Gửi thêm thông tin xác minh về các bộ phận khách đã xem."
    else:
        next_action = "Tiếp tục theo dõi hành trình trước khi liên hệ."
    return {
        "primary_vehicle": primary_vehicle,
        "vehicle_interest": dict(vehicle_counts.most_common(5)),
        "topic_interest": dict(topic_counts.most_common(5)),
        "journey_stage": _journey_stage(types),
        "recent_actions": recent,
        "intent_signals": intent_signals,
        "conversion_signals": [s for s in intent_signals if s in ("submitted_test_drive", "calculated_tco")],
        "suggested_next_action": next_action,
    }


def summarize_session(session: Session, session_id: str) -> dict:
    events = list(session.scalars(
        select(BehaviorEvent).where(BehaviorEvent.session_id == session_id)
    ))
    profile = summarize_events(events, session)
    profile["session_id"] = session_id
    return profile


def overview(session: Session, days: int = 7) -> dict:
    """Consultant aggregate: counts only, no scores."""
    since = datetime.now(UTC) - timedelta(days=days)
    rows = session.execute(
        select(BehaviorEvent.event_type, BehaviorEvent.vehicle_id, BehaviorEvent.part_id)
        .where(BehaviorEvent.created_at >= since)
    ).all()
    by_type: Counter = Counter(r[0] for r in rows)
    by_vehicle: Counter = Counter(r[1] for r in rows if r[1])
    by_part: Counter = Counter(r[2] for r in rows if r[2])
    return {
        "days": days,
        "total_events": len(rows),
        "by_event_type": dict(by_type),
        "top_vehicles": dict(by_vehicle.most_common(5)),
        "top_parts": dict(by_part.most_common(8)),
    }


def feature_vector(session: Session, session_id: str) -> dict:
    """Structured counters for future (labeled) propensity modeling.

    Raw features only — no model, no probability. Kept here so the
    future Logistic Regression / LightGBM path has a stable contract.
    """
    events = list(session.scalars(
        select(BehaviorEvent).where(BehaviorEvent.session_id == session_id)
    ))
    types = [e.event_type for e in events]
    parts = {e.part_id for e in events if e.part_id}
    categories = _part_categories(session, parts)
    return {
        "session_id": session_id,
        "event_count": len(events),
        "part_click_count": types.count("vehicle_part_click"),
        "unique_parts_viewed": len(parts),
        "part_ai_question_count": types.count("vehicle_part_ai_question"),
        "interior_opens": types.count("vehicle_interior_open"),
        "explore_opens": types.count("vehicle_explore_open"),
        "compare_count": types.count("compare_add") + types.count("compare_complete"),
        "tco_count": types.count("tco_calculate"),
        "test_drive_submit_count": types.count("test_drive_submit"),
        "adas_part_interest": sum(1 for p in parts if p == "adas" or (categories.get(p) or "").lower().find("adas") >= 0),
        "interior_part_interest": sum(1 for p in parts if (categories.get(p) or "").lower().find("interior") >= 0),
        "charging_part_interest": sum(1 for p in parts if p in ("charging_port", "charging_system")),
        "wheel_part_interest": sum(1 for p in parts if p in ("front_wheel", "rear_wheel")),
    }
