"""Enforce part and color applicability with foreign keys."""

from alembic import op
import sqlalchemy as sa

from src.database import Base
from src.models import foundation  # noqa: F401

revision = "20260927_0006"
down_revision = "20260927_0005"
branch_labels = None
depends_on = None

NAMES = {"part_vehicles", "color_variants"}


def upgrade() -> None:
    for table in Base.metadata.sorted_tables:
        if table.name in NAMES:
            table.create(bind=op.get_bind(), checkfirst=True)
    if "available_variant_ids" in {row["name"] for row in sa.inspect(op.get_bind()).get_columns("colors")}:
        op.drop_column("colors", "available_variant_ids")


def downgrade() -> None:
    import sqlalchemy as sa
    op.add_column("colors", sa.Column("available_variant_ids", sa.JSON(), nullable=True))
    for table in reversed(Base.metadata.sorted_tables):
        if table.name in NAMES:
            table.drop(bind=op.get_bind(), checkfirst=True)
