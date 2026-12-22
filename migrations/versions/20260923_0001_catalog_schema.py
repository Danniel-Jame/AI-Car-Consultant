"""Create the initial vehicle catalog schema."""

from alembic import op

from src.database import Base
from src.models import catalog  # noqa: F401

revision = "20260923_0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    names = {"vehicles", "variants", "features", "variant_features", "sources",
             "facts", "vehicle_assets", "hotspots"}
    for table in Base.metadata.sorted_tables:
        if table.name in names:
            table.create(bind=op.get_bind(), checkfirst=True)


def downgrade() -> None:
    names = {"vehicles", "variants", "features", "variant_features", "sources",
             "facts", "vehicle_assets", "hotspots"}
    for table in reversed(Base.metadata.sorted_tables):
        if table.name in names:
            table.drop(bind=op.get_bind(), checkfirst=True)
