"""Normalize exact reviewed PDF tables and scalar comparison fields."""
import json
import re

from pypdf import PdfReader

from scripts.data_pipeline.field_registry import FIELD_UNITS
from scripts.data_pipeline.feature_taxonomy import FEATURE_TAXONOMY, feature_value
from scripts.data_pipeline.normalize_completion import DATA, read, write
from scripts.data_pipeline.normalize_completion_evidence import merge_fact
from scripts.data_pipeline.normalize_showroom import CAPTURE, SOURCE, EDITIONS, numeric, clean, millimetres


def main():
    facts = {(f["variant_id"], f["field"]): f for f in read("normalized/facts.json")["facts"]}
    sources = {s["source_id"]: s for s in read("normalized/sources.json")["sources"]}
    variants = {v["variant_id"]: v for v in read("normalized/variants.json")["variants"]}
    features = read("normalized/features.json")
    feature_map = {f["feature_id"]: f for f in features["features"]}

    def add(variant_id, field, value, sid, locator, **context):
        candidate = {"fact_id": variant_id + "_" + field, "variant_id": variant_id,
            "vehicle_id": variants[variant_id]["vehicle_id"], "field": field, "value": value,
            "unit": FIELD_UNITS.get(field), "source_id": sid, "source_locator": locator,
            "verification_status": "VERIFIED", "origin": "CRAWLED_OFFICIAL",
            "retrieved_at": sources[sid].get("captured_at"), "captured_at": sources[sid].get("captured_at"),
            "effective_from": None, "measurement_standard": None, "variant_applicability": [variant_id], **context}
        identity = (variant_id, field)
        facts[identity] = merge_fact(facts.get(identity), candidate)

    capture = read("raw/vinfast/completion/reviewed_specs.json")
    for doc in capture["documents"]:
        pages = PdfReader(DATA / "raw/vinfast/completion" / doc["original"]).pages
        sid = doc["source_id"]
        for group in doc["groups"]:
            if " ".join(group["text"].split()) not in " ".join(pages[group["page"] - 1].extract_text().split()):
                raise ValueError(f"PDF transcription does not match source: {sid}/{group['text']}")
            for field, value in group["facts"].items():
                add(doc["variant_id"], field, value, sid, {"capture": "raw/vinfast/completion/reviewed_specs.json",
                    "original": "raw/vinfast/completion/" + doc["original"], "page": group["page"], "section": group["text"]},
                    measurement_standard=group.get("measurement_standard") if field == "range_km" else None,
                    measurement_assumptions=group.get("measurement_assumptions") if field == "fast_charge_10_70_min" else None)
    # The edition map is explicit repository authority; no variant fan-out.
    for product_key, product in read(CAPTURE)["products"].items():
        if not isinstance(product, dict):
            continue
        for edition in product.get("listEdition", []):
            if edition not in EDITIONS:
                continue
            vid = EDITIONS[edition]
            raw = product[edition]["specs"]
            base = {"capture": CAPTURE, "json_path": f"products.{product_key}.{edition}"}
            dimension = raw.get("dimension", {})
            triple = re.fullmatch(r"\s*([\d.,]+)\s*[x×]\s*([\d.,]+)\s*[x×]\s*([\d.,]+)\s*", str(dimension.get("length")), re.I)
            if triple:
                for field, display in zip(("length_mm", "width_mm", "height_mm"), triple.groups()):
                    value = millimetres(display)
                    if value is not None:
                        add(vid, field, value, SOURCE, {**base, "field": "specs.dimension.length"})
            for key, field in (("wheelbase", "wheelbase_mm"), ("croundClearance", "ground_clearance_mm")):
                display = clean(dimension.get(key))
                value = millimetres(display) if display else None
                if value is not None:
                    add(vid, field, value, SOURCE, {**base, "field": "specs.dimension." + key})
            seats = numeric(raw.get("interior", {}).get("numberOfSeats"))
            if seats is not None:
                add(vid, "seat_count", seats, SOURCE, {**base, "field": "specs.interior.numberOfSeats"})
            drive = clean(raw.get("powertrain", {}).get("drivetrain"))
            if drive in {"FWD", "RWD", "AWD"}:
                add(vid, "drivetrain", drive, SOURCE, {**base, "field": "specs.powertrain.drivetrain"})
            # Preserve source-display facts separately; these demonstrate normalization gaps.
            for category, fields in raw.items():
                if not isinstance(fields, dict):
                    continue
                for field, display in fields.items():
                    value = clean(display)
                    if value is not None:
                        add(vid, category + "." + field, value, SOURCE, {**base, "field": f"specs.{category}.{field}"})
            for key, taxonomy in FEATURE_TAXONOMY.items():
                for field in taxonomy["fields"]:
                    if "." not in field:
                        continue
                    category, source_key = field.split(".", 1)
                    value = clean(raw.get(category, {}).get(source_key))
                    available, equipment = feature_value(key, value)
                    if available is None:
                        continue
                    if key not in feature_map:
                        row = {"feature_id": key, "display_name": taxonomy["name"], "category": taxonomy["category"], "availability": {}}
                        features["features"].append(row)
                        feature_map[key] = row
                    state = {"available": available, "value": available, "equipment": equipment,
                        "verification_status": "VERIFIED", "source_id": SOURCE, "source_locator": {**base, "field": "specs." + field},
                        "variant_ids": [vid], "applicability": "variant-specific", "source_display_text": value}
                    old = feature_map[key]["availability"].get(vid)
                    if old and old.get("available") != available and old.get("verification_status") == "VERIFIED":
                        state.update(available=None, value=None, verification_status="CONFLICT", candidates=[old, dict(state)])
                    feature_map[key]["availability"][vid] = state
    write("normalized/facts.json", {"facts": list(facts.values())})
    write("normalized/features.json", features)


if __name__ == "__main__":
    main()
