"""Persist sessions and consultant leads."""

import sqlalchemy as sa
from alembic import op

revision = "20260924_0003"
down_revision = "20260923_0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "sessions",
        sa.Column("session_id", sa.String(length=100), nullable=False),
        sa.Column("customer_profile", sa.JSON(), nullable=True),
        sa.Column("selected_variant_ids", sa.JSON(), nullable=False),
        sa.Column("recommended_variant_ids", sa.JSON(), nullable=False),
        sa.Column("compare_variant_ids", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("session_id"),
    )
    op.create_table(
        "leads",
        sa.Column("lead_id", sa.String(length=50), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("phone", sa.String(length=30), nullable=False),
        sa.Column("session_id", sa.String(length=100), nullable=False),
        sa.Column("interested_vehicle_ids", sa.JSON(), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["session_id"], ["sessions.session_id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("lead_id"),
    )
    op.create_index("ix_leads_session_id", "leads", ["session_id"])
    op.create_index("ix_leads_status", "leads", ["status"])


def downgrade() -> None:
    op.drop_index("ix_leads_status", table_name="leads")
    op.drop_index("ix_leads_session_id", table_name="leads")
    op.drop_table("leads")
    op.drop_table("sessions")
