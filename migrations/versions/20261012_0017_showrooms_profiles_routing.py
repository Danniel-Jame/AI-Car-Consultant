"""Showrooms, customer/staff contact profile, showroom-based lead routing.

Additive only: new ``showrooms`` table; nullable columns on users, leads and
test_drive_requests. ``alembic downgrade -1`` restores the previous schema.
"""

import sqlalchemy as sa
from alembic import op

revision = "20261012_0017"
down_revision = "20261007_0016"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "showrooms",
        sa.Column("id", sa.String(50), primary_key=True),
        sa.Column("name", sa.String(160), nullable=False),
        sa.Column("city", sa.String(20), nullable=False, index=True),
        sa.Column("address", sa.String(300), nullable=False),
        sa.Column("phone", sa.String(30), nullable=True),
        sa.Column("opening_hours", sa.String(120), nullable=True),
        sa.Column("latitude", sa.Float(), nullable=True),
        sa.Column("longitude", sa.Float(), nullable=True),
        sa.Column("active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    with op.batch_alter_table("users") as batch:
        batch.add_column(sa.Column("full_name", sa.String(120), nullable=True))
        batch.add_column(sa.Column("phone", sa.String(30), nullable=True))
        batch.add_column(sa.Column("email", sa.String(160), nullable=True))
        batch.add_column(sa.Column("city", sa.String(20), nullable=True))
        batch.add_column(sa.Column("showroom_id", sa.String(50), nullable=True))
        batch.add_column(sa.Column("last_login_at", sa.DateTime(timezone=True), nullable=True))
        batch.create_foreign_key("fk_users_showroom", "showrooms", ["showroom_id"], ["id"], ondelete="SET NULL")
        batch.create_index("ix_users_phone", ["phone"])
        batch.create_index("ix_users_email", ["email"])
        batch.create_index("ix_users_showroom_id", ["showroom_id"])
    with op.batch_alter_table("leads") as batch:
        batch.add_column(sa.Column("showroom_id", sa.String(50), nullable=True))
        batch.add_column(sa.Column("assignment_reason", sa.String(40), nullable=True))
        batch.add_column(sa.Column("assigned_at", sa.DateTime(timezone=True), nullable=True))
        batch.add_column(sa.Column("source", sa.String(20), nullable=True))
        batch.create_foreign_key("fk_leads_showroom", "showrooms", ["showroom_id"], ["id"], ondelete="SET NULL")
        batch.create_index("ix_leads_showroom_id", ["showroom_id"])
    with op.batch_alter_table("test_drive_requests") as batch:
        batch.add_column(sa.Column("showroom_id", sa.String(50), nullable=True))
        batch.create_foreign_key("fk_test_drives_showroom", "showrooms", ["showroom_id"], ["id"], ondelete="SET NULL")
        batch.create_index("ix_test_drive_requests_showroom_id", ["showroom_id"])


def downgrade() -> None:
    with op.batch_alter_table("test_drive_requests") as batch:
        batch.drop_index("ix_test_drive_requests_showroom_id")
        batch.drop_constraint("fk_test_drives_showroom", type_="foreignkey")
        batch.drop_column("showroom_id")
    with op.batch_alter_table("leads") as batch:
        batch.drop_index("ix_leads_showroom_id")
        batch.drop_constraint("fk_leads_showroom", type_="foreignkey")
        for column in ("source", "assigned_at", "assignment_reason", "showroom_id"):
            batch.drop_column(column)
    with op.batch_alter_table("users") as batch:
        for index in ("ix_users_showroom_id", "ix_users_email", "ix_users_phone"):
            batch.drop_index(index)
        batch.drop_constraint("fk_users_showroom", type_="foreignkey")
        for column in ("last_login_at", "showroom_id", "city", "email", "phone", "full_name"):
            batch.drop_column(column)
    op.drop_table("showrooms")
