"""Relational references for session variants and lead vehicles."""

from alembic import op

from src.database import Base
from src.models.lead import LeadVehicle  # noqa: F401
from src.models.session import SessionVariant  # noqa: F401

revision = "20260927_0007"
down_revision = "20260927_0006"
branch_labels = None
depends_on = None

NAMES = {"session_variants", "lead_vehicles"}


def upgrade() -> None:
    for table in Base.metadata.sorted_tables:
        if table.name in NAMES:
            table.create(bind=op.get_bind(), checkfirst=True)


def downgrade() -> None:
    for table in reversed(Base.metadata.sorted_tables):
        if table.name in NAMES:
            table.drop(bind=op.get_bind(), checkfirst=True)
