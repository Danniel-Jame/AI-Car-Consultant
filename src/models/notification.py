from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from src.database import Base


class StaffNotification(Base):
    """One staff member's notice about one lead.

    ``kind``: ``lead_pool`` (new lead offered to the showroom team; first to
    claim it wins), ``lead_assigned`` (an admin handed the lead to this
    consultant), ``lead_no_team`` / ``lead_unclaimed`` (admin: the lead needs
    a manual assignment). The text and the claim state are
    derived from the lead when read, so they never go stale.
    """

    __tablename__ = "staff_notifications"
    __table_args__ = (UniqueConstraint("user_id", "lead_id", "kind", name="uq_staff_notifications_user_lead_kind"),)

    id: Mapped[str] = mapped_column(String(50), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(30))
    lead_id: Mapped[str] = mapped_column(ForeignKey("leads.lead_id", ondelete="CASCADE"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), index=True)
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
