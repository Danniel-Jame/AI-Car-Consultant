from datetime import datetime

from sqlalchemy import JSON, DateTime, ForeignKey, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from src.database import Base


class SessionStateRecord(Base):
    __tablename__ = "sessions"

    session_id: Mapped[str] = mapped_column(String(100), primary_key=True)
    user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=True)
    customer_profile: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    pending_profile: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    agent_stage: Mapped[str] = mapped_column(String(30), default="START")
    selected_variant_ids: Mapped[list[str]] = mapped_column(JSON, default=list)
    recommended_variant_ids: Mapped[list[str]] = mapped_column(JSON, default=list)
    recommendation_snapshot: Mapped[list[dict]] = mapped_column(JSON, default=list)
    compare_variant_ids: Mapped[list[str]] = mapped_column(JSON, default=list)
    guest_client_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    tco_context: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class SessionVariant(Base):
    __tablename__ = "session_variants"
    session_id: Mapped[str] = mapped_column(ForeignKey("sessions.session_id", ondelete="CASCADE"), primary_key=True)
    variant_id: Mapped[str] = mapped_column(ForeignKey("variants.id", ondelete="RESTRICT"), primary_key=True)
    role: Mapped[str] = mapped_column(String(20), primary_key=True)


class ConversationMessage(Base):
    __tablename__ = "conversation_messages"

    id: Mapped[str] = mapped_column(String(50), primary_key=True)
    session_id: Mapped[str] = mapped_column(ForeignKey("sessions.session_id", ondelete="CASCADE"), index=True)
    role: Mapped[str] = mapped_column(String(20))
    content: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
