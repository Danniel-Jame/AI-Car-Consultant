"""Apply reviewed media placement (paint, type, view, order) to the database.

Matches stored assets to the serving catalog by variant and URL, so rows made
through the admin page are updated in place rather than duplicated. Assets
moved to another model are removed from the old model's variants and added to
the new one. Rows with URLs unknown to the catalog are left untouched.
Defaults to a dry run; pass --apply to commit.
"""

import argparse
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from src.database import get_session_factory
from src.models.catalog import VehicleAsset, VehicleVariant
from src.services.catalog_loader import read_catalog_document


def sync(session: Session, document) -> dict:
    result = {"updated": 0, "unchanged": 0, "added": 0, "removed": 0}
    moved_from = set()
    for vehicle in document.vehicles:
        for variant in vehicle.variants:
            if session.get(VehicleVariant, variant.id) is None:
                continue
            stored = {row.url: row for row in session.scalars(
                select(VehicleAsset).where(VehicleAsset.vehicle_variant_id == variant.id))}
            for asset in variant.assets:
                if asset.metadata_json.get("moved_from"):
                    moved_from.add(asset.metadata_json["moved_from"])
                row = stored.get(asset.url)
                if row is None:
                    session.add(VehicleAsset(**asset.model_dump(exclude={"hotspots"}), vehicle_variant_id=variant.id))
                    result["added"] += 1
                    continue
                metadata = {**(row.metadata_json or {}), **asset.metadata_json}
                wanted = {"asset_type": asset.asset_type, "color_code": asset.color_code,
                          "sort_order": asset.sort_order, "metadata_json": metadata}
                if all(getattr(row, key) == value for key, value in wanted.items()):
                    result["unchanged"] += 1
                    continue
                for key, value in wanted.items():
                    setattr(row, key, value)
                result["updated"] += 1
    for row in session.scalars(select(VehicleAsset).where(VehicleAsset.url.in_(moved_from))):
        session.delete(row)
        result["removed"] += 1
    session.flush()
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--file", type=Path, default=Path("data/catalog/catalog_normalized.json"))
    parser.add_argument("--apply", action="store_true", help="Commit changes; default rolls back")
    args = parser.parse_args()
    document = read_catalog_document(args.file)
    with get_session_factory()() as session:
        result = sync(session, document)
        if args.apply:
            session.commit()
        else:
            session.rollback()
    print({**result, "applied": args.apply})


if __name__ == "__main__":
    main()
