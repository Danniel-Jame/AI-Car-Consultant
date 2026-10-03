"""Data pipeline runner — orchestrates the full VinFast data pipeline.

Usage:
    python -m scripts.data_pipeline.run_pipeline --all
    python -m scripts.data_pipeline.run_pipeline --vehicle vf6
    python -m scripts.data_pipeline.run_pipeline --discover
    python -m scripts.data_pipeline.run_pipeline --validate
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import UTC, datetime
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = PROJECT_ROOT / "data"


def discover_sources() -> None:
    """Print summary of discovered sources."""
    registry_path = DATA_DIR / "sources" / "vinfast_vehicle_registry.json"
    if not registry_path.exists():
        print("ERROR: Vehicle registry not found. Run source_discovery first.")
        sys.exit(1)

    registry = json.loads(registry_path.read_text(encoding="utf-8"))
    vehicles = registry.get("vehicles", [])
    print(f"Discovered {len(vehicles)} vehicles:")
    for v in vehicles:
        print(f"  {v['vehicle_id']:20s}  {v['display_name']:30s}  [{v['status']}]")


def validate_data(vehicle_id: str | None = None) -> dict:
    """Validate processed data files and return report."""
    processed_dir = DATA_DIR / "processed"
    report: dict = {"valid": True, "errors": [], "warnings": [], "stats": {}}

    required_files = [
        "vehicles.json",
        "variants.json",
        "specifications.json",
        "features.json",
        "parts.json",
        "part_feature_map.json",
        "colors.json",
        "prices.json",
        "warranties.json",
        "sources.json",
        "customer_needs_taxonomy.json",
        "3d_asset_registry.json",
    ]

    for fname in required_files:
        fpath = processed_dir / fname
        if not fpath.exists():
            report["errors"].append(f"Missing: {fname}")
            report["valid"] = False
        else:
            try:
                data = json.loads(fpath.read_text(encoding="utf-8"))
                # Count top-level items
                for key in data:
                    if isinstance(data[key], list):
                        report["stats"][f"{fname}:{key}"] = len(data[key])
            except json.JSONDecodeError as e:
                report["errors"].append(f"Invalid JSON in {fname}: {e}")
                report["valid"] = False

    # Validate vehicle IDs consistency
    if (processed_dir / "vehicles.json").exists() and (processed_dir / "variants.json").exists():
        vehicles = json.loads((processed_dir / "vehicles.json").read_text(encoding="utf-8"))
        variants = json.loads((processed_dir / "variants.json").read_text(encoding="utf-8"))
        vehicle_ids = {v["vehicle_id"] for v in vehicles.get("vehicles", [])}
        variant_vehicle_ids = {v["vehicle_id"] for v in variants.get("variants", [])}
        orphan_variants = variant_vehicle_ids - vehicle_ids
        if orphan_variants:
            report["errors"].append(f"Variants reference unknown vehicles: {orphan_variants}")
            report["valid"] = False

    # Validate part-feature references
    if (processed_dir / "parts.json").exists() and (processed_dir / "part_feature_map.json").exists():
        parts = json.loads((processed_dir / "parts.json").read_text(encoding="utf-8"))
        pfmap = json.loads((processed_dir / "part_feature_map.json").read_text(encoding="utf-8"))
        part_ids = {p["part_id"] for p in parts.get("parts", [])}
        mapped_parts = {m["part_id"] for m in pfmap.get("mappings", [])}
        unmapped = part_ids - mapped_parts
        if unmapped:
            report["warnings"].append(f"Parts without feature mapping: {sorted(unmapped)}")

    # The serving catalog is built from normalized data. Check its references
    # before loading a snapshot into PostgreSQL.
    normalized = DATA_DIR / "normalized"
    names = ("vehicles", "variants", "sources", "facts", "prices", "features")
    try:
        docs = {name: json.loads((normalized / f"{name}.json").read_text(encoding="utf-8"))[name]
                for name in names}
        vehicle_ids = {row["vehicle_id"] for row in docs["vehicles"]}
        if vehicle_id and vehicle_id not in vehicle_ids:
            report["errors"].append(f"Unknown vehicle: {vehicle_id}")
        variant_ids = {row["variant_id"] for row in docs["variants"]}
        source_ids = {row["source_id"] for row in docs["sources"]}
        for row in docs["variants"]:
            if row["vehicle_id"] not in vehicle_ids:
                report["errors"].append(f"Orphan variant: {row['variant_id']}")
        for kind in ("facts", "prices"):
            for row in docs[kind]:
                if row["variant_id"] not in variant_ids:
                    report["errors"].append(f"Orphan {kind}: {row['variant_id']}")
                if row["source_id"] not in source_ids:
                    report["errors"].append(f"Unknown source in {kind}: {row['source_id']}")
                if kind == "facts" and row.get("verification_status") == "VERIFIED":
                    if not any((row.get("source_locator") or {}).values()):
                        report["errors"].append(f"Verified fact lacks locator: {row['fact_id']}")
        priced = {row["variant_id"] for row in docs["prices"] if row.get("list_vnd")}
        report["stats"]["serving_variants_with_price"] = len(priced & variant_ids)
        if priced != variant_ids:
            report["warnings"].append(f"Variants without a serving price: {sorted(variant_ids - priced)}")
        report["stats"]["verified_facts"] = sum(
            row.get("verification_status") == "VERIFIED" for row in docs["facts"]
        )
        from scripts.data_pipeline.validate_completion import validate as validate_completion
        assets = json.loads((normalized / "assets.json").read_text(encoding="utf-8"))["assets"] if (normalized / "assets.json").exists() else []
        report["errors"].extend(validate_completion(docs["facts"], docs["features"], assets))
        from scripts.data_pipeline.snapshot_provenance import validate as validate_snapshot
        report["errors"].extend(validate_snapshot())
        asset_path = normalized / "assets.json"
        if asset_path.exists():
            from scripts.data_pipeline.validate_showroom import validate
            report["errors"].extend(validate(docs["vehicles"], docs["variants"],
                json.loads((normalized / "colors.json").read_text(encoding="utf-8"))["colors"],
                json.loads(asset_path.read_text(encoding="utf-8"))["assets"], docs["sources"]))
    except (OSError, KeyError, TypeError, ValueError, json.JSONDecodeError) as exc:
        report["errors"].append(f"Invalid normalized data: {exc}")
    report["valid"] = not report["errors"]

    return report


def generate_quality_report() -> None:
    """Generate model and variant completeness from canonical evidence."""
    from scripts.data_pipeline.completeness import generate
    quality_dir = DATA_DIR / "quality"
    quality_dir.mkdir(parents=True, exist_ok=True)
    report = generate()
    payload = json.dumps(report, indent=2, ensure_ascii=False) + "\n"
    for name in ("vinfast_catalog_report.json", "completeness.json"):
        (quality_dir / name).write_text(payload, encoding="utf-8")
    print(f"Quality report written to {quality_dir / 'vinfast_catalog_report.json'}")


def main() -> None:
    parser = argparse.ArgumentParser(description="VinFast data pipeline runner")
    parser.add_argument("--discover", action="store_true", help="Discover VinFast sources")
    parser.add_argument("--validate", action="store_true", help="Validate processed data")
    parser.add_argument("--quality-report", action="store_true", help="Generate quality report")
    parser.add_argument("--vehicle", type=str, default=None, help="Filter to specific vehicle ID")
    parser.add_argument("--all", action="store_true", help="Run full pipeline")
    parser.add_argument("--build-catalog", action="store_true", help="Build validated serving catalog")
    parser.add_argument("--audit", action="store_true", help="Audit evidence and serving readiness")
    parser.add_argument("--normalize-showroom", action="store_true", help="Normalize archived showroom snapshot")
    parser.add_argument("--rebuild-snapshot", action="store_true", help="Rebuild from available raw sources without legacy factual rows")
    args = parser.parse_args()
    if args.rebuild_snapshot:
        from scripts.data_pipeline.rebuild_snapshot import rebuild
        rebuild()

    if args.normalize_showroom:
        from scripts.data_pipeline.normalize_showroom import normalize
        print(json.dumps(normalize(), ensure_ascii=False))

    if args.all or args.discover:
        print("=== Source Discovery ===")
        discover_sources()

    if args.all or args.validate:
        print("\n=== Data Validation ===")
        report = validate_data(args.vehicle)
        print(json.dumps(report, indent=2, ensure_ascii=False))
        if not report["valid"]:
            print("\n❌ Validation FAILED")
            sys.exit(1)
        else:
            print("\n✅ Validation PASSED")

    if args.all or args.build_catalog:
        report = validate_data(args.vehicle)
        if not report["valid"]:
            print(json.dumps(report, indent=2, ensure_ascii=False))
            sys.exit(1)
        from scripts.data_pipeline.build_serving_catalog import OUTPUT, build
        from src.models.catalog_schemas import CatalogDocument

        catalog = build()
        CatalogDocument.model_validate(catalog)
        OUTPUT.write_text(json.dumps(catalog, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"Serving catalog written to {OUTPUT}")

    if args.all or args.quality_report:
        print("\n=== Quality Report ===")
        generate_quality_report()

    if args.all or args.audit:
        print("\n=== Evidence Audit ===")
        from scripts.data_pipeline.audit_dataset import main as audit_main

        audit_main()

    if not any([args.all, args.discover, args.validate, args.quality_report, args.build_catalog, args.audit, args.normalize_showroom, args.rebuild_snapshot]):
        parser.print_help()


if __name__ == "__main__":
    main()
