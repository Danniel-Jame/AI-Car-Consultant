"""Refresh media (and, with --specs, sourced specifications) in the serving catalog.

A full `build_serving_catalog` run regenerates every field and would discard
manual edits in catalog_normalized.json. This replaces each variant's `assets`
with freshly built ones and appends new sources, leaving everything else
untouched. Variants absent from the rebuilt document reuse the media of the
vehicle's first rebuilt variant with their own id prefix.

--specs also replaces each variant's facts, spec groups and headline numbers
(price, seats, range, battery) with rebuilt values; names, features, active
flags and vehicle-level copy stay as edited.
"""

import argparse
import json

from scripts.data_pipeline.build_serving_catalog import OUTPUT, build


def splice(current: dict, rebuilt: dict) -> dict:
    known = {s["id"] for s in current["sources"]}
    current["sources"] += [s for s in rebuilt["sources"] if s["id"] not in known]
    rebuilt_assets = {var["id"]: var["assets"] for v in rebuilt["vehicles"] for var in v["variants"]}
    for vehicle in current["vehicles"]:
        source = next((v for v in rebuilt["vehicles"] if v["id"] == vehicle["id"]), None)
        for variant in vehicle["variants"]:
            assets = rebuilt_assets.get(variant["id"])
            if assets is None and source and source["variants"]:
                first = source["variants"][0]
                assets = [{**a, "id": a["id"].replace(first["id"], variant["id"], 1)} for a in first["assets"]]
            if assets is not None:
                variant["assets"] = assets
    return current


SPEC_KEYS = ("facts", "spec_groups", "price_vnd", "seat_count", "range_km", "battery_kwh")


def splice_specs(current: dict, rebuilt: dict) -> dict:
    rebuilt_variants = {var["id"]: var for v in rebuilt["vehicles"] for var in v["variants"]}
    for vehicle in current["vehicles"]:
        for variant in vehicle["variants"]:
            fresh = rebuilt_variants.get(variant["id"])
            if fresh:
                variant.update({key: fresh[key] for key in SPEC_KEYS if key in fresh})
    return current


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--specs", action="store_true", help="also refresh sourced specifications")
    args = parser.parse_args()
    current = json.loads(OUTPUT.read_text(encoding="utf-8"))
    rebuilt = build()
    document = splice(current, rebuilt)
    if args.specs:
        document = splice_specs(document, rebuilt)
    OUTPUT.write_text(json.dumps(document, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Refreshed {'media and specifications' if args.specs else 'media'} in {OUTPUT}")


if __name__ == "__main__":
    main()
