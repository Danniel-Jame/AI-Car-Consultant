"""Behavior Intelligence event records (analytical layer only).

These rows are written by the vehicle-experience frontend and read by
consultant analytics. They never drive chatbot answers and never carry
sensitive customer content (no phone/email/address/note text).
"""

from datetime import UTC, datetime

from sqlalchemy import JSON, DateTime, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from src.database import Base

# Closed vocabulary — unknown event types are rejected at ingest.
BEHAVIOR_EVENT_TYPES = frozenset({
    "vehicle_view",
    "vehicle_3d_open",
    "vehicle_3d_close",
    "vehicle_explore_open",
    "vehicle_explore_close",
    "vehicle_part_click",
    "vehicle_part_view",
    "vehicle_part_ai_question",
    "vehicle_color_change",
    "vehicle_interior_open",
    "vehicle_interior_part_click",
    "compare_add",
    "compare_complete",
    "price_view",
    "tco_calculate",
    "test_drive_view",
    "test_drive_submit",
    "ai_question",
})

EXPERIENCE_MODES = frozenset({"image", "explore", "interior", "3d", "360"})


class BehaviorEvent(Base):
    __tablename__ = "behavior_events"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    user_id: Mapped[str | None] = mapped_column(String(100), index=True)
    session_id: Mapped[str | None] = mapped_column(String(100), index=True)
    vehicle_id: Mapped[str | None] = mapped_column(String(100), index=True)
    variant_id: Mapped[str | None] = mapped_column(String(100))
    event_type: Mapped[str] = mapped_column(String(60), index=True)
    part_id: Mapped[str | None] = mapped_column(String(100))
    experience_mode: Mapped[str | None] = mapped_column(String(20))
    metadata_json: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), index=True
    )
    note: Mapped[str | None] = mapped_column(Text)


Index("ix_behavior_events_vehicle_created", BehaviorEvent.vehicle_id, BehaviorEvent.created_at)
Index("ix_behavior_events_session_created", BehaviorEvent.session_id, BehaviorEvent.created_at)
