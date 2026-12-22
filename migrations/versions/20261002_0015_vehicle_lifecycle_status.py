"""Expose normalized vehicle lifecycle status in the public catalog."""
import sqlalchemy as sa
from alembic import op

revision = "20261002_0015"
down_revision = "20261001_0014"
branch_labels = None
depends_on = None


def upgrade():
    columns = {item["name"] for item in sa.inspect(op.get_bind()).get_columns("vehicles")}
    if "lifecycle_status" not in columns:
        op.add_column("vehicles", sa.Column("lifecycle_status", sa.String(length=32), nullable=False, server_default="CURRENT"))
    indexes = {item["name"] for item in sa.inspect(op.get_bind()).get_indexes("vehicles")}
    if "ix_vehicles_lifecycle_status" not in indexes:
        op.create_index("ix_vehicles_lifecycle_status", "vehicles", ["lifecycle_status"])


def downgrade():
    op.drop_index("ix_vehicles_lifecycle_status", table_name="vehicles")
    op.drop_column("vehicles", "lifecycle_status")
