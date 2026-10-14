"""Consultation lead lifecycle: new → claimed → consulted → completed (+ lost).

Adds the consultant's outcome to ``leads`` (classification, note, test-drive
decision, closing time) and maps the sales-style statuses onto the
consultation ones: contacted / qualified / scheduled → consulted,
converted → completed (classified as high potential with a test drive), and
a new lead that already has an owner → claimed. ``alembic downgrade -1`` maps
them back (claimed → new, consulted → qualified, completed → converted) and
drops the columns.
"""

import sqlalchemy as sa
from alembic import op

revision = "20261014_0019"
down_revision = "20261013_0018"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("leads") as batch:
        batch.add_column(sa.Column("classification", sa.String(20), nullable=True))
        batch.add_column(sa.Column("consultation_note", sa.Text(), nullable=True))
        batch.add_column(sa.Column("test_drive_confirmed", sa.Boolean(), nullable=True))
        batch.add_column(sa.Column("consulted_at", sa.DateTime(timezone=True), nullable=True))
        batch.add_column(sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True))
    op.execute("UPDATE leads SET status = 'consulted', consulted_at = updated_at "
               "WHERE status IN ('contacted', 'qualified', 'scheduled')")
    op.execute("UPDATE leads SET status = 'completed', classification = 'hot', test_drive_confirmed = true, "
               "consulted_at = updated_at, closed_at = updated_at WHERE status = 'converted'")
    op.execute("UPDATE leads SET status = 'claimed' WHERE status = 'new' AND consultant_id IS NOT NULL")
    op.execute("UPDATE leads SET closed_at = updated_at WHERE status = 'lost'")


def downgrade() -> None:
    op.execute("UPDATE leads SET status = 'new' WHERE status = 'claimed'")
    op.execute("UPDATE leads SET status = 'qualified' WHERE status = 'consulted'")
    op.execute("UPDATE leads SET status = 'converted' WHERE status = 'completed'")
    with op.batch_alter_table("leads") as batch:
        batch.drop_column("closed_at")
        batch.drop_column("consulted_at")
        batch.drop_column("test_drive_confirmed")
        batch.drop_column("consultation_note")
        batch.drop_column("classification")
