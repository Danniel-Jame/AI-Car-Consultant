"""Audit canonical data against archived evidence and serving output."""

import hashlib
import json
from collections import Counter
from pathlib import Path

from scripts.data_pipeline.build_serving_catalog import build
from scripts.data_pipeline.reconcile_warranty import build as build_warranty

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"
OUT = DATA / "quality/dataset_readiness.json"


def read(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def audit() -> dict:
    normalized = DATA / "normalized"
    vehicles = read(normalized / "vehicles.json")["vehicles"]
    variants = read(normalized / "variants.json")["variants"]
    facts = read(normalized / "facts.json")["facts"]
    prices = read(normalized / "prices.json")["prices"]
    features = read(normalized / "features.json")["features"]
    colors = read(normalized / "colors.json")["colors"]
    sources = read(normalized / "sources.json")["sources"]
    warranties = read(normalized / "warranties.json")
    images = read(DATA / "raw/vinfast/images/manifest.json")["images"]
    raw_captures = [read(path) for path in (DATA / "raw/vinfast").rglob("*.json")
                    if path.name not in {"manifest.json", "archive_manifest.json"}]
    original_documents = [path for path in (DATA / "raw/vinfast").rglob("*")
                          if path.is_file() and path.suffix.lower() in {".html", ".htm", ".pdf"}]
    captures = {row["source_id"]: row for row in raw_captures if isinstance(row, dict) and row.get("source_id")}
    from scripts.data_pipeline.normalize_showroom import EDITIONS, SOURCE, CAPTURE
    from scripts.data_pipeline import import_compare_20261012 as refresh
    from scripts.data_pipeline.derive_features_from_specs import RULES as DERIVED_RULES
    comparisons = {SOURCE: (read(DATA / CAPTURE)["products"], EDITIONS),
                   refresh.SOURCE: (read(DATA / refresh.CAPTURE)["products"], refresh.EDITION_MAP)}

    def comparison_row(row):
        locator = row.get("source_locator") or {}
        path = locator.get("json_path", "").split(".")
        if row.get("source_id") not in comparisons or len(path) != 3 or path[0] != "products":
            return None
        products, editions = comparisons[row["source_id"]]
        # Sub-variants inherit their base edition's row (derive_subvariant_specs).
        if editions.get(path[2]) not in {row.get("variant_id"), row.get("inherited_from")}:
            return None
        return products.get(path[1], {}).get(path[2])

    vehicle_ids = {row["vehicle_id"] for row in vehicles}
    variant_map = {row["variant_id"]: row for row in variants}
    source_ids = {row["source_id"] for row in sources}
    feature_ids = {row["feature_id"] for row in features}
    errors: list[str] = []
    from scripts.data_pipeline.snapshot_provenance import validate as validate_snapshot
    from scripts.data_pipeline.verify_snapshot_evidence import match
    source_map = {s["source_id"]: s for s in sources}
    errors.extend(validate_snapshot())
    gaps: list[str] = []
    if not original_documents:
        gaps.append("Original official HTML/PDF files are not archived; only reviewed extracts are available")
    archive_manifest = DATA / "raw/vinfast/archive_manifest.json"
    if archive_manifest.exists():
        for item in read(archive_manifest)["archives"]:
            if item.get("error"):
                gaps.append(f"Original source download failed: {item['url']}")
            elif item.get("path"):
                archived = DATA / item["path"].removeprefix("data/")
                if not archived.exists() or hashlib.sha256(archived.read_bytes()).hexdigest() != item["sha256"]:
                    errors.append(f"Missing or corrupt source archive: {item['url']}")
    gaps.append("Official September 2026 policy also lists VF 2 and VF MPV 7, which have no verified MSRP in archived captures")

    def unique(rows: list[dict], key: str) -> None:
        ids = [row[key] for row in rows]
        if len(ids) != len(set(ids)):
            errors.append(f"Duplicate {key}")

    for rows, key in ((vehicles, "vehicle_id"), (variants, "variant_id"),
                      (facts, "fact_id"), (prices, "price_id"), (features, "feature_id"),
                      (colors, "color_id"), (sources, "source_id")):
        unique(rows, key)
    for variant in variants:
        if variant["vehicle_id"] not in vehicle_ids:
            errors.append(f"Orphan variant {variant['variant_id']}")
        for source_id in variant.get("source_ids", []):
            if source_id not in source_ids:
                errors.append(f"Orphan variant source: {variant['variant_id']}/{source_id}")
    for row in read(DATA / "processed/part_feature_map.json")["mappings"]:
        for feature_id in row["feature_ids"]:
            if feature_id not in feature_ids:
                errors.append(f"Orphan part feature: {row['part_id']}/{feature_id}")
    for fact in facts:
        if fact["variant_id"] not in variant_map or fact["source_id"] not in source_ids:
            errors.append(f"Orphan fact {fact['fact_id']}")
        if fact["verification_status"] == "VERIFIED":
            if match(fact, source_map):
                continue
            if comparison_row(fact):
                continue
            if fact.get("origin") == "THIRD_PARTY_PUBLICATION" and (fact.get("source_locator") or {}).get("quote")                     and source_map.get(fact["source_id"], {}).get("url"):
                continue
            base_fact = next((f for f in facts if f["variant_id"] == fact.get("inherited_from") and f["field"] == fact["field"]), None)
            if base_fact and base_fact.get("value") == fact.get("value"):
                continue
            capture = captures.get(fact["source_id"])
            locator = (fact.get("source_locator") or {}).get("section")
            if not capture or locator not in {row["locator"] for row in capture.get("sections", [])}:
                errors.append(f"Verified fact has no matching raw section: {fact['fact_id']}")
            else:
                section = next(row for row in capture["sections"] if row["locator"] == locator)
                raw_values = section.get("facts_by_variant", {}).get(fact["variant_id"], section.get("facts", {}))
                if raw_values.get(fact["field"]) != fact["value"]:
                    errors.append(f"Verified fact differs from raw value: {fact['fact_id']}")
        else:
            gaps.append(f"Unverified specification: {fact['variant_id']}/{fact['field']}")
            if fact.get("value") is not None:
                errors.append(f"Unverified specification must be NULL: {fact['fact_id']}")
    for price in prices:
        if price["variant_id"] not in variant_map or price["source_id"] not in source_ids:
            errors.append(f"Orphan price {price['price_id']}")
        if price["verification_status"] == "VERIFIED":
            if match(price, source_map, "prices"):
                continue
            raw_price = comparison_row(price)
            if raw_price and raw_price.get("priceValue") == price["list_vnd"]:
                continue
            capture = captures.get(price["source_id"])
            locator = (price.get("source_locator") or {}).get("page")
            section = next((row for row in capture.get("sections", []) if row["locator"] == locator), None) if capture else None
            raw_row = (section or {}).get("prices_by_variant", {}).get(price["variant_id"])
            if not raw_row or raw_row["list_vnd"] != price["list_vnd"]:
                errors.append(f"Verified price differs from raw row: {price['variant_id']}")
        else:
            gaps.append(f"Unverified price: {price['variant_id']}")
    for feature in features:
        for variant_id, state in feature["availability"].items():
            variant = variant_map.get(variant_id)
            if not variant:
                errors.append(f"Orphan feature availability: {feature['feature_id']}/{variant_id}")
            if state.get("source_id") and state["source_id"] not in source_ids:
                errors.append(f"Orphan feature source: {feature['feature_id']}/{variant_id}")
            elif state.get("source_id") and state["source_id"] not in variant["source_ids"]:
                errors.append(f"Cross-vehicle feature source: {feature['feature_id']}/{variant_id}")
            if state.get("verification_status") == "VERIFIED":
                if match(state, source_map, "features", feature["feature_id"], variant_id):
                    continue
                inherited = variant_map.get(variant_id, {})
                raw_feature = comparison_row({**state, "variant_id": variant_id})
                if raw_feature is None and state.get("derived_from"):
                    # Derived states may sit on sub-variants that inherit a base edition.
                    path = (state.get("source_locator") or {}).get("json_path", "").split(".")
                    if len(path) == 3 and state.get("source_id") in comparisons:
                        raw_feature = comparisons[state["source_id"]][0].get(path[1], {}).get(path[2])
                if raw_feature:
                    field = (state.get("source_locator") or {}).get("field", "").split(".")
                    actual = raw_feature.get("specs", {}).get(field[1], {}).get(field[2]) if len(field) == 3 else None
                    if state.get("derived_from") and feature["feature_id"] in DERIVED_RULES:
                        from scripts.data_pipeline.normalize_showroom import clean
                        text = state["derived_from"].get("text")
                        expected = DERIVED_RULES[feature["feature_id"]][2](text or "")
                        if expected is None or bool(expected) != state.get("available") or (clean(actual) != text and not inherited):
                            errors.append(f"Derived feature does not follow its rule: {feature['feature_id']}/{variant_id}")
                        continue
                    if (actual == "Có") != state.get("available") or actual not in {"Có", "Không"}:
                        errors.append(f"Verified feature differs from comparison: {feature['feature_id']}/{variant_id}")
                    continue
                capture = captures.get(state.get("source_id"))
                locator = (state.get("source_locator") or {}).get("section")
                section = next((row for row in capture.get("sections", []) if row["locator"] == locator), None) if capture else None
                actual = (section or {}).get("features_by_variant", {}).get(variant_id, {}).get(feature["feature_id"])
                if actual is not state.get("available"):
                    errors.append(f"Verified feature differs from raw: {feature['feature_id']}/{variant_id}")
            elif state.get("available") is not None:
                errors.append(f"Unverified feature must be NULL: {feature['feature_id']}/{variant_id}")
    for color in colors:
        if color["vehicle_id"] not in vehicle_ids:
            errors.append(f"Orphan color {color['color_id']}")
        if color.get("source_id") and color["source_id"] not in source_ids:
            errors.append(f"Orphan color source: {color['color_id']}")
        for variant_id in color["available_variants"]:
            if variant_id not in variant_map or variant_map[variant_id]["vehicle_id"] != color["vehicle_id"]:
                errors.append(f"Cross-vehicle color {color['color_id']}/{variant_id}")
        if color.get("verification_status") == "VERIFIED":
            if match(color, source_map, "colors"):
                continue
            if color.get("source_locator", {}).get("desktop_image_url"):
                page = DATA / "raw/vinfast" / color["vehicle_id"] / "official_product_page.html"
                if not page.exists() or color["source_locator"]["desktop_image_url"] not in page.read_text(encoding="utf-8"):
                    errors.append(f"Verified color missing source image: {color['color_id']}")
                continue
            capture = captures.get(color.get("source_id"))
            locator = (color.get("source_locator") or {}).get("section")
            section = next((row for row in capture.get("sections", []) if row["locator"] == locator), None) if capture else None
            for variant_id in color["available_variants"]:
                actual = (section or {}).get("colors_by_variant", {}).get(variant_id, {}).get(color["color_id"])
                if actual != color["display_name"]:
                    errors.append(f"Verified color differs from raw: {color['color_id']}/{variant_id}")
        else:
            gaps.append(f"Unverified color: {color['color_id']}")
    personal_coverage = Counter(vid for row in warranties["warranties"]
                                if row["usage_type"] == "personal" for vid in row["vehicle_ids"])
    expected_warranties = build_warranty()
    factual_policy_keys = ("vehicle_ids", "vehicle_warranty", "battery_warranty", "usage_type", "source_id", "verification_status")
    project_policy = lambda rows: [{k: row.get(k) for k in factual_policy_keys} for row in rows]
    # Groups appended by import_review_20261011_policies carry their own source; re-check
    # them against that script's fail-closed excerpts instead of the older two-group excerpt.
    from scripts.data_pipeline import import_review_20261011_policies as policy_review
    reviewed_policies = []
    for vehicle_ids, usage, source_id, vehicle_term, battery_term, excerpts in policy_review.POLICIES:
        for excerpt in excerpts:
            try:
                policy_review.check_excerpt(policy_review.SOURCES[source_id], {"excerpt": excerpt}, DATA)
            except (OSError, ValueError):
                errors.append(f"Reviewed warranty excerpt missing: {source_id}")
        reviewed_policies.append({"vehicle_ids": vehicle_ids, "vehicle_warranty": policy_review.term(vehicle_term),
                                  "battery_warranty": policy_review.term(battery_term), "usage_type": usage,
                                  "source_id": source_id, "verification_status": "VERIFIED"})
    reconciled = [row for row in warranties["warranties"] if row.get("source_id") in expected_warranties["source_ids"]]
    appended = [row for row in warranties["warranties"] if row.get("source_id") not in expected_warranties["source_ids"]]
    if project_policy(reconciled) != project_policy(expected_warranties["warranties"]) or any(
            row not in project_policy(reviewed_policies) for row in project_policy(appended)) or any(
            {k: v for k, v in warranties.get(key, {}).items() if k not in {"source_locator", "captured_at"}} !=
            {k: v for k, v in expected_warranties.get(key, {}).items() if k not in {"source_locator", "captured_at"}}
            for key in ("charging_policy",)):
        errors.append("Normalized warranty differs from raw excerpt reconciliation")
    if warranties != read(DATA / "processed/warranties.json"):
        errors.append("Processed warranty differs from normalized warranty")
    for vid in vehicle_ids:
        if personal_coverage[vid] != 1:
            if personal_coverage[vid] == 0:
                gaps.append(f"No verified personal warranty: {vid}")
            else:
                errors.append(f"Personal warranty coverage must be exactly one: {vid}")
    if warranties.get("charging_policy", {}).get("verification_status") != "VERIFIED":
        gaps.append("Charging policy lacks archived source")
    if warranties.get("registration_incentive", {}).get("verification_status") != "VERIFIED":
        gaps.append("Registration policy lacks archived source")

    for image in images:
        path = DATA / Path(image["path"].replace("\\", "/").removeprefix("data/"))
        if not path.exists() or hashlib.sha256(path.read_bytes()).hexdigest() != image["sha256"]:
            errors.append(f"Missing or corrupt image: {image['vehicle_id']}")
        if image["vehicle_id"] not in vehicle_ids:
            gaps.append(f"Raw asset outside canonical catalog: {image['vehicle_id']}")

    serving = read(DATA / "catalog/catalog_normalized.json")
    if serving != build():
        errors.append("Serving catalog is stale; run pipeline --build-catalog")

    specifications = {row["variant_id"]: row for row in
                      read(DATA / "processed/specifications.json")["specifications"]}
    field_paths = {
        "length_mm": ("dimensions", "length_mm"), "width_mm": ("dimensions", "width_mm"),
        "height_mm": ("dimensions", "height_mm"), "wheelbase_mm": ("dimensions", "wheelbase_mm"),
        "ground_clearance_mm": ("dimensions", "ground_clearance_mm"),
        "cargo_capacity_l": ("dimensions", "cargo_capacity_l"),
        "curb_weight_kg": ("dimensions", "curb_weight_kg"),
        "max_power_kw": ("powertrain", "max_power_kw"), "max_torque_nm": ("powertrain", "max_torque_nm"),
        "range_km": ("range", "value_km"), "battery_capacity_kwh": ("battery", "capacity_kwh"),
        "ac_max_kw": ("charging", "ac_max_kw"), "dc_max_kw": ("charging", "dc_max_kw"),
        "fast_charge_10_70_min": ("charging", "fast_charge_10_70_min"),
    }
    for fact in facts:
        if fact["field"] in field_paths:
            section, field = field_paths[fact["field"]]
            spec = specifications.get(fact["variant_id"])
            if not spec or spec[section].get(field) != fact["value"]:
                errors.append(f"Processed specification differs from fact: {fact['fact_id']}")
    processed_prices = {row["variant_id"]: row for row in read(DATA / "processed/prices.json")["prices"]}
    for price in prices:
        other = processed_prices.get(price["variant_id"])
        if not other or any(other.get(key) != price.get(key) for key in ("list_vnd", "current_vnd", "source_id")):
            errors.append(f"Processed price differs from normalized price: {price['variant_id']}")
    processed_colors = {row["color_id"]: row for row in read(DATA / "processed/colors.json")["colors"]}
    for color in colors:
        other = processed_colors.get(color["color_id"])
        if not other or any(other.get(key) != color.get(key) for key in (
            "display_name", "available_variants", "verification_status", "source_id"
        )):
            errors.append(f"Processed color differs from normalized color: {color['color_id']}")

    coverage = []
    for vehicle in vehicles:
        vid = vehicle["vehicle_id"]
        vehicle_variants = [row["variant_id"] for row in variants if row["vehicle_id"] == vid]
        vf = [row for row in facts if row["vehicle_id"] == vid]
        verified = sum(row["verification_status"] == "VERIFIED" for row in vf)
        coverage.append({
            "vehicle_id": vid,
            "variant_count": len(vehicle_variants),
            "fact_count": len(vf),
            "verified_fact_count": verified,
            "verified_fact_ratio": round(verified / len(vf), 3) if vf else 0,
            "raw_source_count": len(set().union(*(set(row.get("source_ids", [])) & captures.keys()
                                                  for row in variants if row["vehicle_id"] == vid))),
            "unverified_price_count": sum(row["variant_id"] in vehicle_variants and
                                          row["verification_status"] != "VERIFIED" for row in prices),
            "verified_feature_count": sum(state.get("verification_status") == "VERIFIED"
                                          for feature in features for variant_id, state in feature["availability"].items()
                                          if variant_id in vehicle_variants),
            "verified_color_count": sum(row["vehicle_id"] == vid and
                                        row.get("verification_status") == "VERIFIED" for row in colors),
        })
        if not verified:
            gaps.append(f"No verified specification facts: {vid}")
        if not coverage[-1]["verified_feature_count"]:
            gaps.append(f"No verified variant feature availability: {vid}")

    return {
        "schema_version": "1.0",
        "status": "INVALID" if errors else "PARTIAL",
        "summary": {
            "vehicles": len(vehicles), "variants": len(variants), "facts": len(facts),
            "verified_facts": sum(row["verification_status"] == "VERIFIED" for row in facts),
            "prices": len(prices), "verified_prices": sum(row["verification_status"] == "VERIFIED" for row in prices),
            "features": len(features), "colors": len(colors), "reviewed_text_extracts": len(captures),
            "archived_original_documents": len(original_documents),
            "images": len(images),
        },
        "vehicle_coverage": coverage,
        "errors": sorted(set(errors)),
        "gaps": sorted(set(gaps)),
    }


def main() -> None:
    report = audit()
    OUT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (DATA / "quality/data_gap_report.json").write_text(
        json.dumps({"schema_version": "1.0", "status": report["status"], "gaps": report["gaps"]},
                   ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(json.dumps(report["summary"] | {"status": report["status"], "errors": len(report["errors"]),
                                          "gaps": len(report["gaps"])}, ensure_ascii=False))
    if report["errors"]:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
