"""Add missing catalog images without replacing catalog facts or customer data."""

import argparse
import json
import re
from pathlib import Path

from src.database import get_session_factory
from src.models.catalog import VehicleAsset, VehicleVariant
from src.models.catalog_schemas import CatalogDocument
from src.services.catalog_loader import read_catalog_document
from sqlalchemy.orm import Session


def sync_missing_media(session: Session, document: CatalogDocument) -> dict:
    result = {"added": [], "paint_links": [], "existing": 0, "missing_variants": []}
    pending = []
    paint_links = []
    for vehicle in document.vehicles:
        for variant in vehicle.variants:
            stored_variant = session.get(VehicleVariant, variant.id)
            if stored_variant is None:
                result['missing_variants'].append(variant.id)
                continue
            if stored_variant.vehicle_id != vehicle.id:
                raise ValueError(f'Variant {variant.id} belongs to another vehicle')
            for asset in variant.assets:
                owner = asset.metadata_json.get('vehicle_id')
                folder = re.search(r'/vehicles/crawl/([^/]+)/', asset.url)
                if (owner and owner != vehicle.id) or (folder and folder[1] not in {vehicle.id, 'general'}):
                    raise ValueError(f'Asset {asset.id} does not belong to vehicle {vehicle.id}')
                existing = session.get(VehicleAsset, asset.id)
                if existing:
                    if existing.vehicle_variant_id != variant.id:
                        raise ValueError(f'Asset {asset.id} belongs to another vehicle variant')
                    if existing.color_code is None and asset.color_code and existing.url == asset.url and asset.metadata_json.get('paint_review'):
                        paint_links.append((existing, asset.color_code))
                        result['paint_links'].append(asset.id)
                    result['existing'] += 1
                    continue
                pending.append(VehicleAsset(**asset.model_dump(exclude={'hotspots'}), vehicle_variant_id=variant.id))
                result['added'].append(asset.id)
    # Validate the complete addition before making any writes. Existing media,
    # hotspots, catalog facts, colors and leads are deliberately untouched.
    session.add_all(pending)
    for existing, color_code in paint_links:
        existing.color_code = color_code
    session.flush()
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--file', type=Path, default=Path('data/catalog/catalog_normalized.json'))
    parser.add_argument('--apply', action='store_true', help='Commit additions; default rolls back')
    args = parser.parse_args()
    document = read_catalog_document(args.file)
    for vehicle in document.vehicles:
        for variant in vehicle.variants:
            for asset in variant.assets:
                if asset.url.startswith('/') and not (Path('frontend/public') / asset.url.lstrip('/')).is_file():
                    raise ValueError(f'Missing local image: {asset.url}')
    with get_session_factory()() as session:
        result = sync_missing_media(session, document)
        if args.apply:
            session.commit()
        else:
            session.rollback()
    print(json.dumps({'applied': args.apply, **result}, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
