"""Build the local detail-media fallback from the canonical image registry."""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / 'frontend/src/data/vehicleMedia.json'


def build():
    assets = json.loads((ROOT / 'data/normalized/assets.json').read_text(encoding='utf-8'))['assets']
    colors = {c['color_id']: c for c in json.loads((ROOT / 'data/normalized/colors.json').read_text(encoding='utf-8'))['colors']}
    result = []
    for asset in assets:
        color = colors.get(asset.get('color_code'))
        if asset.get('color_code') and (not color or color['vehicle_id'] != asset['vehicle_id']):
            raise ValueError(f"Invalid vehicle/color association: {asset['id']}")
        if not (ROOT / 'frontend/public' / asset['url'].lstrip('/')).is_file():
            raise ValueError(f"Missing local image: {asset['url']}")
        result.append({
            **{key: asset.get(key) for key in ('id', 'vehicle_id', 'asset_type', 'url', 'color_code', 'sort_order')},
            'variant_ids': color.get('available_variants', []) if color else [],
            'metadata_json': {key: asset.get('metadata_json', {}).get(key) for key in ('vehicle_id', 'alt_text', 'provenance')},
        })
    return result


def write():
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(build(), ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    write()
