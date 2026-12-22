"""Persist conversation turns and consultant recommendation review."""

import sqlalchemy as sa
from alembic import op

revision = "20260929_0011"
down_revision = "20260929_0010"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("sessions", sa.Column("recommendation_snapshot", sa.JSON(), nullable=False, server_default="[]"))
    op.create_table(
        "conversation_messages",
        sa.Column("id", sa.String(50), primary_key=True),
        sa.Column("session_id", sa.String(100), sa.ForeignKey("sessions.session_id", ondelete="CASCADE"), nullable=False),
        sa.Column("role", sa.String(20), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_conversation_messages_session_id", "conversation_messages", ["session_id"])
    op.create_table(
        "lead_recommendation_reviews",
        sa.Column("lead_id", sa.String(50), sa.ForeignKey("leads.lead_id", ondelete="CASCADE"), primary_key=True),
        sa.Column("consultant_id", sa.String(50), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("ai_variant_ids", sa.JSON(), nullable=False),
        sa.Column("ai_recommendations", sa.JSON(), nullable=False),
        sa.Column("approved_variant_ids", sa.JSON(), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("consultant_note", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_table("lead_recommendation_reviews")
    op.drop_index("ix_conversation_messages_session_id", table_name="conversation_messages")
    op.drop_table("conversation_messages")
    op.drop_column("sessions", "recommendation_snapshot")
