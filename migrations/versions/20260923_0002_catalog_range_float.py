"""Allow fractional Catalog range values."""

import sqlalchemy as sa
from alembic import op

revision = "20260923_0002"
down_revision = "20260923_0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("vehicle_variants") as batch_op:
        batch_op.alter_column("range_km", existing_type=sa.Integer(), type_=sa.Float(), existing_nullable=True)


def downgrade() -> None:
    with op.batch_alter_table("vehicle_variants") as batch_op:
        batch_op.alter_column("range_km", existing_type=sa.Float(), type_=sa.Integer(), existing_nullable=True)
