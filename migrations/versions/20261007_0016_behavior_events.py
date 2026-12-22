"""Add behavior_events table for Behavior Intelligence (analytical layer)."""

from alembic import op

from src.database import Base
from src.models import behavior  # noqa: F401

revision = "20261007_0016"
down_revision = "20261002_0015"
branch_labels = None
depends_on = None


def upgrade() -> None:
    for table in Base.metadata.sorted_tables:
        if table.name == "behavior_events":
            table.create(bind=op.get_bind(), checkfirst=True)


def downgrade() -> None:
    op.drop_table("behavior_events")
