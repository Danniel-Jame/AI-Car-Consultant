"""Staff notifications for showroom lead pools (first consultant to claim wins).

Additive only: new ``staff_notifications`` table. Existing leads keep their
consultant. ``alembic downgrade -1`` drops the table.
"""

import sqlalchemy as sa
from alembic import op

revision = "20261013_0018"
down_revision = "20261012_0017"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "staff_notifications",
        sa.Column("id", sa.String(50), primary_key=True),
        sa.Column("user_id", sa.String(50), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("kind", sa.String(30), nullable=False),
        sa.Column("lead_id", sa.String(50), sa.ForeignKey("leads.lead_id", ondelete="CASCADE"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("user_id", "lead_id", "kind", name="uq_staff_notifications_user_lead_kind"),
    )
    op.create_index("ix_staff_notifications_user_id", "staff_notifications", ["user_id"])
    op.create_index("ix_staff_notifications_lead_id", "staff_notifications", ["lead_id"])
    op.create_index("ix_staff_notifications_created_at", "staff_notifications", ["created_at"])


def downgrade() -> None:
    op.drop_index("ix_staff_notifications_created_at", table_name="staff_notifications")
    op.drop_index("ix_staff_notifications_lead_id", table_name="staff_notifications")
    op.drop_index("ix_staff_notifications_user_id", table_name="staff_notifications")
    op.drop_table("staff_notifications")
