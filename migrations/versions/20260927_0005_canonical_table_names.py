"""Give the existing variant and fact tables their canonical names."""

import sqlalchemy as sa
from alembic import op

revision = "20260927_0005"
down_revision = "20260927_0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    tables = set(sa.inspect(op.get_bind()).get_table_names())
    if "vehicle_variants" in tables and "variants" not in tables:
        op.rename_table("vehicle_variants", "variants")
    if "catalog_facts" in tables and "facts" not in tables:
        op.rename_table("catalog_facts", "facts")


def downgrade() -> None:
    tables = set(sa.inspect(op.get_bind()).get_table_names())
    if "facts" in tables and "catalog_facts" not in tables:
        op.rename_table("facts", "catalog_facts")
    if "variants" in tables and "vehicle_variants" not in tables:
        op.rename_table("variants", "vehicle_variants")
