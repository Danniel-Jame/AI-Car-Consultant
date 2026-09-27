"""Phase 3 enhancements: generation, part tags, measurement_standard."""

import sqlalchemy as sa
from alembic import op

revision = "20260927_0008"
down_revision = "20260927_0007"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    # vehicles.generation
    vehicle_cols = {c["name"] for c in inspector.get_columns("vehicles")}
    if "generation" not in vehicle_cols:
        op.add_column("vehicles", sa.Column("generation", sa.String(80), nullable=True))

    # facts.measurement_standard
    fact_cols = {c["name"] for c in inspector.get_columns("facts")}
    if "measurement_standard" not in fact_cols:
        op.add_column("facts", sa.Column("measurement_standard", sa.String(20), nullable=True))

    # parts enrichment
    part_cols = {c["name"] for c in inspector.get_columns("parts")}
    if "display_name_en" not in part_cols:
        op.add_column("parts", sa.Column("display_name_en", sa.String(160), nullable=True))
    if "customer_need_tags" not in part_cols:
        op.add_column("parts", sa.Column("customer_need_tags", sa.JSON(), server_default="[]", nullable=True))
    if "benefit_tags" not in part_cols:
        op.add_column("parts", sa.Column("benefit_tags", sa.JSON(), server_default="[]", nullable=True))
    if "related_spec_fields" not in part_cols:
        op.add_column("parts", sa.Column("related_spec_fields", sa.JSON(), server_default="[]", nullable=True))


def downgrade() -> None:
    for col in ("related_spec_fields", "benefit_tags", "customer_need_tags", "display_name_en"):
        op.drop_column("parts", col)
    op.drop_column("facts", "measurement_standard")
    op.drop_column("vehicles", "generation")
