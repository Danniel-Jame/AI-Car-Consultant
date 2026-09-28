"""Add message_feedback table for chat response feedback loop.

Lets users rate every assistant message (thumbs up/down + optional comment).
This is the Mục 5 closure for the production feedback loop.

Revision ID: 20260929_0010
Revises: 20260927_0009
"""
import sqlalchemy as sa
from alembic import op

revision = "20260929_0010"
down_revision = "20260927_0009"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "message_feedback",
        sa.Column("id", sa.String(50), primary_key=True),
        sa.Column("session_id", sa.String(100), sa.ForeignKey("sessions.session_id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", sa.String(50), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("message_id", sa.String(50), nullable=False),
        sa.Column("rating", sa.String(10), nullable=False),  # 'up' | 'down'
        sa.Column("comment", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_message_feedback_session_id", "message_feedback", ["session_id"])
    op.create_index("ix_message_feedback_user_id", "message_feedback", ["user_id"])
    op.create_index("ix_message_feedback_created_at", "message_feedback", ["created_at"])


def downgrade() -> None:
    op.drop_index("ix_message_feedback_created_at", table_name="message_feedback")
    op.drop_index("ix_message_feedback_user_id", table_name="message_feedback")
    op.drop_index("ix_message_feedback_session_id", table_name="message_feedback")
    op.drop_table("message_feedback")
