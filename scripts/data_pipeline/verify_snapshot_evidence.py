"""Check normalized values against supported raw extract shapes and PDF text."""
import json
import re
from functools import lru_cache

from pypdf import PdfReader

from scripts.data_pipeline.normalize_showroom import clean
from scripts.data_pipeline.feature_taxonomy import feature_value
from scripts.data_pipeline.snapshot_provenance import DATA, raw_file, valid_row


@lru_cache(maxsize=256)
def document(path):
    return json.loads(path.read_text(encoding="utf-8"))


@lru_cache(maxsize=64)
def pdf_pages(path):
    return [" ".join(page.extract_text().split()) for page in PdfReader(path).pages]


def match(row, sources, kind="facts", key=None, variant=None, data=DATA):
    if not valid_row(row, sources, data):
        return False
    locator = row.get("source_locator") or {}
    source = sources[row["source_id"]]
    capture = raw_file(data, locator.get("capture") if isinstance(locator, dict) else None)
    capture = capture or raw_file(data, source.get("raw_capture"))
    variant = variant or row.get("variant_id")
    if capture and capture.suffix == ".json":
        raw = document(capture)
        if not isinstance(raw, dict):
            return False
        if locator.get("json_path"):
            product = raw
            for component in locator["json_path"].split("."):
                selected = re.fullmatch(r"([^[]+)\[([^]]+)\]", component)
                if selected:
                    collection = product.get(selected[1], {}) if isinstance(product, dict) else {}
                    if isinstance(collection, list):
                        product = next((item for item in collection if item.get("source_id") == selected[2]), {})
                    else:
                        product = collection.get(selected[2], {}) if isinstance(collection, dict) else {}
                else:
                    product = product.get(component, {}) if isinstance(product, dict) else {}
            if kind == "prices":
                if isinstance(product, (int, float)):
                    return float(product) == row["list_vnd"]
                return float(product.get("priceValue", product.get("list_price_vnd", -1))) == row["list_vnd"]
            if isinstance(product, (str, int, float, bool)) or product is None:
                return product == row.get("value")
            field = locator.get("field")
            if field:
                value = product
                for component in field.split("."):
                    value = value.get(component) if isinstance(value, dict) else None
                if kind == "features":
                    if row.get("derived_from"):
                        # Owner-approved derivation (derive_features_from_specs): rerun the same rule on the raw text.
                        from scripts.data_pipeline.derive_features_from_specs import RULES
                        rule = RULES.get(key)
                        derived = rule[2](clean(value) or "") if rule else None
                        return derived is not None and bool(derived) == row.get("available")
                    expected, _ = feature_value(key, clean(value))
                    return expected is not None and expected == row.get("available")
                if "." in row["field"]:
                    return clean(value) == row["value"]
                if row["field"] in {"length_mm", "width_mm", "height_mm"}:
                    parts = re.split(r"\s*[x×]\s*", str(value), flags=re.I)
                    if len(parts) != 3:
                        return False
                    from scripts.data_pipeline.normalize_showroom import millimetres
                    expected = millimetres(parts[("length_mm", "width_mm", "height_mm").index(row["field"])])
                    return expected == row["value"]
                if isinstance(row["value"], (int, float)):
                    if row["field"].endswith("_mm"):
                        from scripts.data_pipeline.normalize_showroom import millimetres
                        return millimetres(value) == row["value"]
                    text = str(value).strip().replace(".", "") if row["field"].endswith("_mm") else str(value).strip().replace(",", ".")
                    return bool(re.fullmatch(r"\d+(?:\.\d+)?", text)) and float(text) == row["value"]
                return clean(value) == row["value"]
            # Older comparison scalar rows are validated by the same parser used at import.
            from scripts.data_pipeline.normalize_showroom import numeric, with_unit
            power = dict(product.get("specs", {}).get("powertrain", {}))
            if locator.get("option"):
                # Sub-variant rows pick one side of "A · Tùy chọn: B" (derive_subvariant_specs).
                from scripts.data_pipeline.derive_subvariant_specs import pick
                power = {k: pick(v, locator["option"]) for k, v in power.items()}
            if row["field"] == "curb_weight_kg":
                from scripts.data_pipeline.import_compare_20261012 import kerb_weight
                return kerb_weight(product.get("specs", {}).get("dimension", {}).get("kurbWeightPayload")) == row["value"]
            fields = {"battery_capacity_kwh": "batteryCapacity", "max_torque_nm": "maxTorque", "ac_max_kw": "maxACCharging", "dc_max_kw": "maxDCCharging"}
            if row["field"] in fields:
                value = power.get(fields[row["field"]])
                expected = with_unit(value, "kW") if row["field"].endswith("_kw") else numeric(value)
                return expected == row["value"]
            if row["field"] == "range_km":
                found = re.fullmatch(r"\s*(\d+(?:[.,]\d+)?)\s*\((NEDC|WLTP)\)\s*", str(power.get("distance")))
                return bool(found) and numeric(found[1]) == row["value"] and found[2] == row.get("measurement_standard")
            if row["field"] == "max_power_kw":
                app = json.loads(product.get("specs", {}).get("appView") or "{}")
                return with_unit(app.get("maxPower"), "kW") == row["value"]
            return False
        for section in raw.get("sections", []):
            section_key = locator.get("page") if kind == "prices" else locator.get("section")
            if section.get("locator") != section_key:
                continue
            if kind == "features":
                return section.get("features_by_variant", {}).get(variant, {}).get(key) is row.get("available")
            if kind == "colors":
                return all(section.get("colors_by_variant", {}).get(v, {}).get(row["color_id"]) == row["display_name"] for v in row["available_variants"])
            if kind == "prices":
                return section.get("prices_by_variant", {}).get(variant, {}).get("list_vnd") == row["list_vnd"]
            by_variant = section.get("facts_by_variant", {})
            # A variant sharing its base edition's figure (inherited_from) is checked against the base row.
            raw_values = by_variant.get(variant) or by_variant.get(row.get("inherited_from")) or section.get("facts", {})
            return raw_values.get(row["field"]) == row["value"]
        for doc in raw.get("documents", []):
            if doc.get("source_id") != row["source_id"]:
                continue
            original = raw_file(data, locator.get("original"))
            page = locator.get("page")
            if not original or not page:
                continue
            phrase = " ".join(str(locator.get("section", "")).split())
            if not phrase or phrase not in pdf_pages(original)[page - 1]:
                continue
            if kind == "features":
                return any(f["key"] == key and f["page"] == page and f["text"] == locator["section"] and
                           f["value"] == row.get("value", row.get("available")) for f in doc.get("features", []))
            return any(g["page"] == page and g["text"] == locator["section"] and
                       g["facts"].get(row["field"]) == row["value"] for g in doc.get("groups", []))
        for src in raw.get("sources", []):
            if src.get("source_id") != row["source_id"]:
                continue
            evidence = raw_file(data, raw.get("evidence_capture"))
            if not evidence or src["url"] not in evidence.read_text(encoding="utf-8"):
                return False
            if kind == "colors":
                return any(c["name"] == row["display_name"] and c["vehicle_id"] == row["vehicle_id"] and
                           c["variant_ids"] == row["available_variants"] for c in src.get("colors", []))
            return any(f["field"] == row["field"] and f["variant_id"] == variant and f["value"] == row["value"] for f in src.get("facts", []))
    if capture and capture.suffix in {".html", ".htm"}:
        text = capture.read_text(encoding="utf-8")
        if kind == "colors":
            return bool(locator.get("desktop_image_url")) and locator["desktop_image_url"] in text and row["display_name"] in text
        section = locator.get("section")
        if section:
            found = re.search(r"<label>" + re.escape(section) + r"</label>\s*<span>([^<]+)</span>", text)
            if found:
                number = re.match(r"(\d+(?:[.,]\d+)?)", found[1])
                return bool(number) and float(number[1].replace(",", ".")) == row["value"]
    return False
