"""Persist customer profiles and lead assignments.

Revision ID: 20260927_0009
Revises: e427d5da93e6
"""
import sqlalchemy as sa
from alembic import op

revision = "20260927_0009"
down_revision = "e427d5da93e6"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "customer_profiles",
        sa.Column("user_id", sa.String(50), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("data", sa.JSON(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.add_column("leads", sa.Column("consultant_id", sa.String(50), nullable=True))
    op.create_foreign_key("fk_leads_consultant_id", "leads", "users", ["consultant_id"], ["id"], ondelete="SET NULL")
    op.create_index("ix_leads_consultant_id", "leads", ["consultant_id"])
    op.add_column("sessions", sa.Column("agent_stage", sa.String(30), server_default="START", nullable=False))
    op.add_column("sessions", sa.Column("pending_profile", sa.JSON(), nullable=True))
    op.create_table(
        "test_drive_requests",
        sa.Column("id", sa.String(50), primary_key=True),
        sa.Column("lead_id", sa.String(50), sa.ForeignKey("leads.lead_id", ondelete="CASCADE"), nullable=False),
        sa.Column("variant_id", sa.String(100), sa.ForeignKey("variants.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("requested_date", sa.Date(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_test_drive_requests_lead_id", "test_drive_requests", ["lead_id"])


def downgrade() -> None:
    op.drop_index("ix_test_drive_requests_lead_id", table_name="test_drive_requests")
    op.drop_table("test_drive_requests")
    op.drop_index("ix_leads_consultant_id", table_name="leads")
    op.drop_column("sessions", "agent_stage")
    op.drop_column("sessions", "pending_profile")
    op.drop_constraint("fk_leads_consultant_id", "leads", type_="foreignkey")
    op.drop_column("leads", "consultant_id")
    op.drop_table("customer_profiles")
