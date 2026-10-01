"""Guest quota, session TCO context, canonical lead/test-drive lifecycle.

Covers REQUEST PARTs 2, 5, 6, 7:
- guest_chat_quotas for server-enforced GUEST_AI_MESSAGE_LIMIT
- sessions.guest_client_id + sessions.tco_context
- leads.customer_id/email/preferred_contact_time/handoff_context/idempotency_key
- test_drive_requests.status + idempotency_key
- lead_history lifecycle audit
All operations inspect before creating so fresh and 0012-era DBs upgrade cleanly.
"""

import sqlalchemy as sa
from alembic import op

revision = "20260930_0013"
down_revision = "20260930_0012"
branch_labels = None
depends_on = None


def _columns(table: str) -> set[str]:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if not inspector.has_table(table):
        return set()
    return {col["name"] for col in inspector.get_columns(table)}


def _tables() -> set[str]:
    return set(sa.inspect(op.get_bind()).get_table_names())


def _add_column(table: str, column: sa.Column) -> None:
    if column.name not in _columns(table):
        op.add_column(table, column)


def upgrade() -> None:
    # --- sessions extensions ---
    _add_column("sessions", sa.Column("guest_client_id", sa.String(64), nullable=True))
    _add_column("sessions", sa.Column("tco_context", sa.JSON(), nullable=True))
    try:
        op.create_index("ix_sessions_guest_client_id", "sessions", ["guest_client_id"])
    except Exception:
        pass

    # --- leads extensions ---
    _add_column("leads", sa.Column("email", sa.String(160), nullable=True))
    _add_column("leads", sa.Column("preferred_contact_time", sa.String(120), nullable=True))
    _add_column("leads", sa.Column("customer_id", sa.String(50), nullable=True))
    _add_column("leads", sa.Column("handoff_context", sa.JSON(), nullable=True))
    _add_column("leads", sa.Column("idempotency_key", sa.String(64), nullable=True))
    try:
        op.create_index("ix_leads_idempotency_key", "leads", ["idempotency_key"])
    except Exception:
        pass
    # Backfill customer_id from the owning session where possible.
    try:
        op.execute(sa.text(
            "UPDATE leads SET customer_id = sessions.user_id "
            "FROM sessions WHERE leads.session_id = sessions.session_id "
            "AND leads.customer_id IS NULL AND sessions.user_id IS NOT NULL"
        ))
    except Exception:
        pass

    # --- test-drive lifecycle ---
    _add_column(
        "test_drive_requests",
        sa.Column("status", sa.String(20), nullable=False, server_default="requested"),
    )
    _add_column("test_drive_requests", sa.Column("idempotency_key", sa.String(64), nullable=True))
    # Normalize legacy NULL/empty statuses to requested.
    try:
        op.execute(sa.text(
            "UPDATE test_drive_requests SET status = 'requested' "
            "WHERE status IS NULL OR status = ''"
        ))
    except Exception:
        pass
    try:
        op.create_index("ix_test_drive_requests_idempotency_key", "test_drive_requests", ["idempotency_key"])
    except Exception:
        pass

    # --- lifecycle history ---
    if "lead_history" not in _tables():
        op.create_table(
            "lead_history",
            sa.Column("id", sa.String(50), primary_key=True),
            sa.Column("lead_id", sa.String(50), sa.ForeignKey("leads.lead_id", ondelete="CASCADE"), nullable=False),
            sa.Column("from_status", sa.String(20), nullable=True),
            sa.Column("to_status", sa.String(20), nullable=False),
            sa.Column("actor_id", sa.String(50), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )
        try:
            op.create_index("ix_lead_history_lead_id", "lead_history", ["lead_id"])
        except Exception:
            pass

    # --- guest quota ---
    if "guest_chat_quotas" not in _tables():
        op.create_table(
            "guest_chat_quotas",
            sa.Column("guest_client_id", sa.String(64), primary_key=True),
            sa.Column("session_id", sa.String(100), sa.ForeignKey("sessions.session_id", ondelete="SET NULL"), nullable=True),
            sa.Column("successful_turns", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("claimed_by", sa.String(50), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )


def downgrade() -> None:
    for index in ("ix_test_drive_requests_idempotency_key", "ix_leads_idempotency_key", "ix_sessions_guest_client_id"):
        try:
            op.drop_index(index)
        except Exception:
            pass
    for table in ("guest_chat_quotas", "lead_history"):
        if table in _tables():
            op.drop_table(table)
    for table, column in (
        ("test_drive_requests", "idempotency_key"),
        ("test_drive_requests", "status"),
        ("leads", "idempotency_key"),
        ("leads", "handoff_context"),
        ("leads", "customer_id"),
        ("leads", "preferred_contact_time"),
        ("leads", "email"),
        ("sessions", "tco_context"),
        ("sessions", "guest_client_id"),
    ):
        if column in _columns(table):
            op.drop_column(table, column)
