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
    except (OSError, KeyError, TypeError, ValueError, json.JSONDecodeError) as exc:
        report["errors"].append(f"Invalid normalized data: {exc}")
    report["valid"] = not report["errors"]

    return report


def generate_quality_report() -> None:
    """Generate the catalog quality report."""
    processed_dir = DATA_DIR / "processed"
    quality_dir = DATA_DIR / "quality"
    quality_dir.mkdir(parents=True, exist_ok=True)

    vehicles = json.loads((processed_dir / "vehicles.json").read_text(encoding="utf-8"))
    variants = json.loads((processed_dir / "variants.json").read_text(encoding="utf-8"))
    specs = json.loads((processed_dir / "specifications.json").read_text(encoding="utf-8"))
    features = json.loads((processed_dir / "features.json").read_text(encoding="utf-8"))
    normalized_features = json.loads((DATA_DIR / "normalized" / "features.json").read_text(encoding="utf-8"))
    parts = json.loads((processed_dir / "parts.json").read_text(encoding="utf-8"))
    colors = json.loads((processed_dir / "colors.json").read_text(encoding="utf-8"))
    normalized_facts = json.loads((DATA_DIR / "normalized" / "facts.json").read_text(encoding="utf-8"))["facts"]
    image_manifest = DATA_DIR / "raw" / "vinfast" / "images" / "manifest.json"
    images = json.loads(image_manifest.read_text(encoding="utf-8")).get("images", []) if image_manifest.exists() else []
    knowledge_path = DATA_DIR / "knowledge" / "documents.json"
    documents = json.loads(knowledge_path.read_text(encoding="utf-8")).get("documents", []) if knowledge_path.exists() else []

    report = {"generated_at": datetime.now(UTC).isoformat(), "vehicles": []}

    for vehicle in vehicles.get("vehicles", []):
        vid = vehicle["vehicle_id"]
        v_variants = [v for v in variants.get("variants", []) if v["vehicle_id"] == vid]
        v_specs = [s for s in specs.get("specifications", []) if s["vehicle_id"] == vid]
        v_parts = [p for p in parts.get("parts", []) if vid in p.get("applicable_vehicles", [])]
        v_colors = [c for c in colors.get("colors", []) if c.get("vehicle_id") == vid]
        v_facts = [f for f in normalized_facts if f.get("vehicle_id") == vid]
        verified_facts = [f for f in v_facts if f.get("verification_status") == "VERIFIED"]

        # Count features available to this vehicle's variants
        variant_ids = {v["variant_id"] for v in v_variants}
        feature_count = 0
        verified_feature_count = 0
        for f in features.get("features", []):
            avail = f.get("availability", {})
            if any(vid in avail for vid in variant_ids):
                feature_count += 1
        for f in normalized_features.get("features", []):
            avail = f.get("availability", {})
            if any(avail.get(vid, {}).get("verification_status") == "VERIFIED" for vid in variant_ids):
                verified_feature_count += 1

        # Identify missing spec fields
        missing_fields = []
        for spec in v_specs:
            dims = spec.get("dimensions", {})
            if not dims.get("length_mm"):
                missing_fields.append("length_mm")
            if not dims.get("curb_weight_kg"):
                missing_fields.append("curb_weight_kg")
            if not dims.get("cargo_capacity_l"):
                missing_fields.append("cargo_capacity_l")

        report["vehicles"].append({
            "vehicle_id": vid,
            "variant_count": len(v_variants),
            "structured_fact_count": len(v_facts),
            "feature_count": feature_count,
            "verified_feature_count": verified_feature_count,
            "part_count": len(v_parts),
            "image_count": sum(image.get("vehicle_id") == vid for image in images),
            "document_count": sum(vid in document.get("vehicle_ids", []) for document in documents),
            "color_count": len(v_colors),
            "verified_fact_ratio": len(verified_facts) / len(v_facts) if v_facts else 0.0,
            "missing_fields": sorted(set(missing_fields)),
            "conflicts": [],
        })

    (quality_dir / "vinfast_catalog_report.json").write_text(
        json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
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
    args = parser.parse_args()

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

    if not any([args.all, args.discover, args.validate, args.quality_report, args.build_catalog, args.audit]):
        parser.print_help()


if __name__ == "__main__":
    main()
