"""Catalog body types verified against https://vinfastauto.com/vn_vi (2026-09-30)."""

import sqlalchemy as sa
from alembic import op

revision = "20260930_0012"
down_revision = "20260929_0011"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    columns = {col["name"] for col in inspector.get_columns("vehicles")} if inspector.has_table("vehicles") else set()
    if "body_type" not in columns:
        op.add_column("vehicles", sa.Column("body_type", sa.String(30), nullable=True))
    vehicles = sa.table("vehicles", sa.column("id", sa.String), sa.column("body_type", sa.String))
    op.execute(vehicles.update().where(vehicles.c.id == "vf3").values(body_type="MiniCar"))
    op.execute(vehicles.update().where(vehicles.c.id.in_(
        ["vf5", "vf6", "vf7", "vf8", "vf8_all_new", "vf9"]
    )).values(body_type="SUV"))


def downgrade() -> None:
    op.drop_column("vehicles", "body_type")
