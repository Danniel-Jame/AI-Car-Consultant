"""Add normalized catalog and knowledge tables."""

import sqlalchemy as sa
from alembic import op

from src.database import Base
from src.models import foundation  # noqa: F401

revision = "20260927_0004"
down_revision = "20260924_0003"
branch_labels = None
depends_on = None

NAMES = {"parts", "part_features", "colors", "prices", "warranties", "documents", "document_chunks"}


def upgrade() -> None:
    existing = {column["name"] for column in sa.inspect(op.get_bind()).get_columns("variant_features")}
    if "available" not in existing:
        op.add_column("variant_features", sa.Column("available", sa.Boolean(), nullable=True))
    if "source_id" not in existing:
        op.add_column("variant_features", sa.Column("source_id", sa.String(length=64), nullable=True))
        op.create_foreign_key("fk_variant_features_source", "variant_features", "sources", ["source_id"], ["id"])
    if "verification_status" not in existing:
        op.add_column("variant_features", sa.Column("verification_status", sa.String(length=30), nullable=True))
    if "source_locator" not in existing:
        op.add_column("variant_features", sa.Column("source_locator", sa.JSON(), nullable=True))
    for table in Base.metadata.sorted_tables:
        if table.name in NAMES:
            table.create(bind=op.get_bind(), checkfirst=True)


def downgrade() -> None:
    for table in reversed(Base.metadata.sorted_tables):
        if table.name in NAMES:
            table.drop(bind=op.get_bind(), checkfirst=True)
    op.drop_constraint("fk_variant_features_source", "variant_features", type_="foreignkey")
    for name in ("source_locator", "verification_status", "source_id", "available"):
        op.drop_column("variant_features", name)
