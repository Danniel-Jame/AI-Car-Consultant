"""Local checks for source-linked showroom data (docs/catalog.md)."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def validate(vehicles, variants, colors, assets, sources):
    errors = []
    vehicle_ids = {v["vehicle_id"] for v in vehicles}
    variant_map = {v["variant_id"]: v for v in variants}
    color_map = {c["color_id"]: c for c in colors}
    source_ids = {s["source_id"] for s in sources}
    for rows, key in ((vehicles, "vehicle_id"), (variants, "variant_id"), (colors, "color_id"), (assets, "id")):
        if len({r[key] for r in rows}) != len(rows):
            errors.append(f"Duplicate {key}; keep one canonical identity (docs/catalog.md)")
    for c in colors:
        for variant in c.get("available_variants", []):
            if variant not in variant_map or variant_map[variant]["vehicle_id"] != c["vehicle_id"]:
                errors.append(f"Unsupported color reference {c['color_id']}/{variant}; use same-vehicle variant")
        if c.get("hex") and c.get("approximate_color"):
            errors.append(f"Approximate hex published for {c['color_id']}; use NULL or exact source code")
    for a in assets:
        vid = a["vehicle_id"]
        if vid not in vehicle_ids:
            errors.append(f"Orphan image {a['id']}; map to a canonical vehicle")
        if not (ROOT / "frontend/public" / a["url"].lstrip("/")).is_file():
            errors.append(f"Broken image path {a['url']}; rebuild normalized assets")
        if a["metadata_json"].get("vehicle_id") != vid:
            errors.append(f"Wrong vehicle image {a['id']}; preserve source vehicle ownership")
        if a["metadata_json"].get("source_id") not in source_ids:
            errors.append(f"Unknown asset source {a['id']}; restore source registry entry")
        if a.get("color_code") and (a["color_code"] not in color_map or color_map[a["color_code"]]["vehicle_id"] != vid):
            errors.append(f"Wrong vehicle color image {a['id']}; use exact source URL color association")
    return errors
