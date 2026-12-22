from pathlib import Path

import pytest

from scripts.sync_catalog_media import sync_missing_media
from src.models.catalog import VehicleAsset, VehicleVariant
from src.models.catalog_schemas import AssetInput
from src.services.catalog_loader import read_catalog_document
from tests.vinfast_catalog import VF8_ECO_ID, VF8_ID


def media_document():
    document = read_catalog_document(Path('data/catalog/catalog_seed.json'))
    variant = next(v for vehicle in document.vehicles for v in vehicle.variants if v.id == VF8_ECO_ID)
    variant.assets.append(AssetInput(id='media-sync-black', asset_type='VEHICLE_COLOR',
        url='/images/black.webp', format='webp', color_code='vf8_jet_black',
        metadata_json={'vehicle_id': VF8_ID}))
    return document


def test_sync_adds_missing_paint_without_replacing_existing_catalog(seeded_catalog):
    session = seeded_catalog
    variant = session.get(VehicleVariant, VF8_ECO_ID)
    variant.price_vnd = 123456789
    existing = VehicleAsset(id='existing-custom-media', vehicle_variant_id=variant.id,
        asset_type='VEHICLE_DETAIL_HERO', url='/custom-approved-photo.webp', format='webp')
    session.add(existing)
    session.flush()
    result = sync_missing_media(session, media_document())
    assert result['added'] == ['media-sync-black']
    assert session.get(VehicleAsset, 'media-sync-black').color_code == 'vf8_jet_black'
    assert variant.price_vnd == 123456789
    assert existing.url == '/custom-approved-photo.webp'
    assert sync_missing_media(session, media_document())['added'] == []


def test_sync_rejects_cross_vehicle_media_before_writing(seeded_catalog):
    document = media_document()
    variant = next(v for vehicle in document.vehicles for v in vehicle.variants if v.id == VF8_ECO_ID)
    variant.assets[-1].metadata_json['vehicle_id'] = 'vf3'
    with pytest.raises(ValueError, match='vehicle'):
        sync_missing_media(seeded_catalog, document)
    assert seeded_catalog.get(VehicleAsset, 'media-sync-black') is None


def test_sync_links_reviewed_paint_without_overwriting_existing_paint(seeded_catalog):
    document = media_document()
    incoming = next(v for vehicle in document.vehicles for v in vehicle.variants if v.id == VF8_ECO_ID).assets[-1]
    incoming.metadata_json['paint_review'] = '2026-10-10'
    existing = VehicleAsset(id=incoming.id, vehicle_variant_id=VF8_ECO_ID, asset_type=incoming.asset_type,
        url=incoming.url, format='webp', color_code=None)
    seeded_catalog.add(existing)
    seeded_catalog.flush()
    result = sync_missing_media(seeded_catalog, document)
    assert existing.color_code == 'vf8_jet_black'
    assert result['paint_links'] == ['media-sync-black']
    incoming.color_code = 'different-paint'
    sync_missing_media(seeded_catalog, document)
    assert existing.color_code == 'vf8_jet_black'
