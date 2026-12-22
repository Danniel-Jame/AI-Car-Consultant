"""Source-linked showroom assets and grouped specifications."""
import sqlalchemy as sa
from alembic import op

revision = "20261001_0014"
down_revision = "20260930_0013"
branch_labels = None
depends_on = None


def upgrade():
    if op.get_bind().dialect.name != "sqlite":
        op.alter_column("vehicle_assets", "color_code", type_=sa.String(100), existing_type=sa.String(30))
    # Earlier foundation migrations create tables from current ORM metadata.
    # Fresh installs therefore already contain these columns.
    for table, column in (
        ("test_drive_requests", sa.Column("preferences", sa.JSON(), nullable=True)),
        ("variants", sa.Column("spec_groups", sa.JSON(), nullable=False, server_default="[]")),
        ("vehicle_assets", sa.Column("metadata_json", sa.JSON(), nullable=False, server_default="{}")),
    ):
        existing = {c["name"] for c in sa.inspect(op.get_bind()).get_columns(table)}
        if column.name not in existing:
            op.add_column(table, column)


def downgrade():
    op.drop_column("test_drive_requests", "preferences")
    op.drop_column("vehicle_assets", "metadata_json")
    op.drop_column("variants", "spec_groups")
