"""Normalize the archived comparison snapshot and source-linked showroom media.

No promotion, approximate hex, or multi-configuration value becomes a scalar
fact. Conflicts and excluded assets remain visible in the quality report.
"""
import hashlib
import html
import json
import re
import unicodedata
from pathlib import Path
from html.parser import HTMLParser

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"
STAMP = "2026-10-01T00:00:00Z"
SOURCE = "src_vinfast_compare_dataset_2026"
CAPTURE = "raw/vinfast/general/comparison_data.json"

# Explicit source edition codes, rather than image appearance or label guesses.
EDITIONS = {
    "GI10V": "vf3_base", "TI1CV": "vf3_eco", "TI1BV": "vf3_plus",
    "GA12V": "vf5_plus", "JB10V": "vf6_eco", "JB12V": "vf6_plus",
    "GC15V": "vf7_eco", "GC12V": "vf7_plus", "ND31V": "vf8_eco",
    "ND32V": "vf8_plus", "NE3LV": "vf9_eco", "NE3MV": "vf9_plus_7",
    "NE3NV": "vf9_plus_6", "TG10V": "ecvan_base",
    "TG12V": "ecvan_sliding_door", "TG11V": "ecvan_no_sliding_door",
    "GA1QV": "herio_green_ga1qv", "GA1XV": "herio_green_ga1xv",
    "SL1VV": "limo_green_sl1vv", "TH12V": "minio_green_th12v", "GK1DV": "nerio_green_gk1dv",
}
LABELS = {
    "dimension": ("Kích thước", {"length": "Dài × rộng × cao (mm)", "wheelbase": "Chiều dài cơ sở (mm)", "croundClearance": "Khoảng sáng gầm (mm)", "kurbWeightPayload": "Khối lượng / tải trọng (kg)"}),
    "powertrain": ("Động cơ, pin & sạc", {"drivetrain": "Hệ dẫn động", "maxTorque": "Mô-men xoắn (Nm)", "distance": "Quãng đường (km)", "batteryCapacity": "Dung lượng pin (kWh)", "fastChargingTime": "Thời gian sạc", "maxACCharging": "Sạc AC", "maxDCCharging": "Sạc DC", "frontSuspension": "Hệ thống treo trước", "rearSuspension": "Hệ thống treo sau", "steering": "Hệ thống lái"}),
    "exterior": ("Ngoại thất", {"auto": "Đèn chiếu sáng", "followMeHome": "Đèn dẫn đường", "drl": "Đèn ban ngày", "fogLight": "Đèn sương mù", "electricallyFolding": "Gương ngoài", "automaticWindshieldWipers": "Gạt mưa", "electricallyWindow": "Kính cửa", "lazang": "La-zăng", "sunroof": "Cửa sổ trời"}),
    "interior": ("Nội thất & tiện nghi", {"numberOfSeats": "Số chỗ ngồi", "informationCenter": "Màn hình trung tâm", "hud": "HUD", "driverSeatAdjustment": "Ghế lái", "2ndRowFold": "Hàng ghế thứ hai", "manuallyAdjustment": "Ghế hành khách", "leatherWrapped": "Vô-lăng", "airConditioner": "Điều hòa", "gps": "Định vị", "airConditionerCabin": "Lọc không khí", "usb": "Cổng USB", "wirelessCharger": "Sạc không dây", "bluetooth": "Bluetooth", "audioSystem": "Âm thanh", "interiorLight": "Đèn nội thất", "electrochromicInsideRearViewMirror": "Gương trong", "230V": "Ổ điện 230V"}),
    "safety": ("An toàn", {"frontBrake": "Phanh trước", "rearBrake": "Phanh sau", "epd": "Phanh đỗ", "frontParkingSensorAndBlindSpotMonitor": "Cảm biến trước", "rearParkingSensor": "Cảm biến sau", "reverseCamera": "Camera lùi", "360Camera": "Camera 360°", "kickSensor": "Cảm biến cốp", "airbagSystem": "Túi khí", "abs": "ABS", "ebd": "EBD", "ba": "Hỗ trợ phanh", "esc": "Cân bằng điện tử", "tcs": "Kiểm soát lực kéo", "has": "Hỗ trợ khởi hành ngang dốc", "rom": "Kiểm soát lật", "tpms": "Áp suất lốp", "speedDoorLock": "Khóa cửa theo tốc độ", "seatbelt": "Dây an toàn"}),
    "adas": ("Hỗ trợ lái", {"las": "Hỗ trợ làn đường", "midlanecontrol": "Giữ giữa làn", "cruiseControl": "Kiểm soát hành trình", "intelligentspeedadjust": "Điều chỉnh tốc độ", "recognizingSignals": "Nhận diện biển báo", "forwardCollisionWarning": "Cảnh báo va chạm trước", "frontEmergencyAutoBraking": "Phanh khẩn cấp trước", "rearEmergencyAutoBraking": "Phanh khẩn cấp sau", "collisionwarningatintersections": "Cảnh báo giao lộ", "rearCrossTrafficWarning": "Cảnh báo phương tiện cắt ngang", "blindSpotWarning": "Cảnh báo điểm mù", "automaticLaneChange": "Chuyển làn tự động", "drivingSupervision": "Giám sát lái xe"}),
}


def read(path):
    return json.loads((DATA / path).read_text(encoding="utf-8"))


def write(path, value):
    (DATA / path).write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def clean(value):
    if value is None:
        return None
    value = html.unescape(re.sub(r"<[^>]*>", " · ", str(value))).strip()
    return None if value.lower() in {"", "tbd", "thông báo sau", "đang cập nhật"} else value


def numeric(value):
    """Accept a single number only; never extract the first optional value."""
    text = str(value).strip().replace(",", ".")
    if not re.fullmatch(r"\d+(?:\.\d+)?", text):
        return None
    number = float(text)
    return number if number > 0 else None


def with_unit(value, unit):
    if unit == "kW":
        combined = re.fullmatch(r"\s*\d+\s*hp\s*/\s*(\d+(?:[.,]\d+)?)\s*kW\s*", str(value), re.I)
        if combined:
            return numeric(combined[1])
    match = re.fullmatch(r"\s*(\d+(?:[.,]\d+)?)\s*" + re.escape(unit) + r"\s*", str(value), re.I)
    return numeric(match[1]) if match else None


def millimetres(value):
    """Accept unambiguous integer/grouped Vietnamese mm; retain malformed text only."""
    text = str(value).strip()
    if re.fullmatch(r"\d+(?:,\d+)?", text):
        return float(text.replace(",", "."))
    if re.fullmatch(r"\d{1,3}(?:\.\d{3})+(?:,\d+)?", text):
        return float(text.replace(".", "").replace(",", "."))
    return None


def normalize():
    sources_doc = read("normalized/sources.json")
    sources = {s["source_id"]: s for s in sources_doc["sources"]}
    # The previous serving snapshot retains exact registry URLs, not new facts.
    for s in read("catalog/catalog_normalized.json")["sources"]:
        sources.setdefault(s["id"], {"source_id": s["id"], "title": s["name"], "url": s.get("url"), "status": "ARCHIVED"})
    for path in sorted((DATA / "raw/vinfast").rglob("*.json")):
        capture = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(capture, dict) and capture.get("source_id") and capture.get("url"):
            sources.setdefault(capture["source_id"], {"source_id": capture["source_id"], "title": capture["source_id"], "url": capture["url"], "status": "ARCHIVED", "raw_capture": str(path.relative_to(DATA))})
    sources_doc["sources"] = list(sources.values())
    write("normalized/sources.json", sources_doc)
    write("processed/sources.json", sources_doc)

    variants_doc = read("normalized/variants.json")
    variants = {v["variant_id"]: v for v in variants_doc["variants"]}
    prices_doc = read("normalized/prices.json")
    prices = {p["variant_id"]: p for p in prices_doc["prices"]}
    facts_doc = read("normalized/facts.json")
    facts = {(f["variant_id"], f["field"]): f for f in facts_doc["facts"]}
    specs_doc = read("processed/specifications.json")
    specs = {s["variant_id"]: s for s in specs_doc["specifications"]}
    features_doc = read("normalized/features.json")
    feature_fields = {"rear_camera": ("safety", "reverseCamera"), "camera_360": ("safety", "360Camera"), "blind_spot_warning": ("adas", "blindSpotWarning"), "rear_cross_traffic_warning": ("adas", "rearCrossTrafficWarning"), "traffic_sign_recognition": ("adas", "recognizingSignals"), "wireless_charging": ("interior", "wirelessCharger"), "navigation": ("interior", "gps"), "rear_parking_assist": ("safety", "rearParkingSensor")}
    groups, changes, conflicts = {}, [], []
    products = read(CAPTURE)["products"]
    for product_key, product in products.items():
        if not isinstance(product, dict):
            continue
        for edition in product.get("listEdition", []):
            if edition not in EDITIONS:
                continue
            vid = EDITIONS[edition]
            if vid not in variants:
                raise ValueError(f"Missing canonical edition {edition}: {vid}")
            v = variants[vid]
            row = product[edition]
            raw = row["specs"]
            locator = {"capture": CAPTURE, "json_path": f"products.{product_key}.{edition}"}
            for feature in features_doc["features"]:
                if feature["feature_id"] in feature_fields:
                    section, key = feature_fields[feature["feature_id"]]
                    value = clean(raw.get(section, {}).get(key))
                    feature["availability"][vid] = {"available": True if value == "Có" else False if value == "Không" else None, "verification_status": "VERIFIED" if value in {"Có", "Không"} else "MISSING", "source_id": SOURCE, "source_locator": {**locator, "field": f"specs.{section}.{key}"}}
            amount = numeric(row.get("priceValue"))
            if amount:
                old = prices.get(vid, {})
                if old.get("list_vnd") != amount:
                    changes.append({"variant_id": vid, "field": "list_vnd", "previous": old.get("list_vnd"), "value": int(amount), "source_locator": locator})
                prices[vid] = {**old, "price_id": old.get("price_id", f"price_{vid}"), "variant_id": vid, "list_vnd": int(amount), "current_vnd": None, "source_id": SOURCE, "effective_from": STAMP, "verification_status": "VERIFIED", "source_locator": locator}
            v["seat_count"] = raw.get("interior", {}).get("numberOfSeats")
            v["source_edition"] = edition
            spec = specs.setdefault(vid, {"variant_id": vid, "vehicle_id": v["vehicle_id"]})
            app = json.loads(raw.get("appView") or "{}")
            power = raw.get("powertrain", {})
            values = {
                "max_power_kw": (with_unit(app.get("maxPower"), "kW"), "kW", "powertrain", "max_power_kw"),
                "max_torque_nm": (numeric(power.get("maxTorque")), "Nm", "powertrain", "max_torque_nm"),
                "battery_capacity_kwh": (numeric(power.get("batteryCapacity")), "kWh", "battery", "capacity_kwh"),
                "ac_max_kw": (with_unit(power.get("maxACCharging"), "kW"), "kW", "charging", "ac_max_kw"),
                "dc_max_kw": (with_unit(power.get("maxDCCharging"), "kW"), "kW", "charging", "dc_max_kw"),
            }
            distance = re.fullmatch(r"\s*(\d+(?:[.,]\d+)?)\s*\((NEDC|WLTP)\)\s*", str(power.get("distance")))
            values["range_km"] = (numeric(distance[1]) if distance else None, "km", "range", "value_km")
            for field, (value, unit, section, key) in values.items():
                # Internal contradictions and compound options are unresolved,
                # including VF7 battery 75.3/75.6 and optional AWD range.
                if value is None:
                    if clean(power.get({"battery_capacity_kwh": "batteryCapacity", "max_torque_nm": "maxTorque", "range_km": "distance"}.get(field, ""))):
                        conflicts.append({"variant_id": vid, "field": field, "reason": "compound_or_unsupported_scalar", "source_locator": locator})
                    spec.setdefault(section, {})[key] = None
                    if (vid, field) in facts:
                        facts[(vid, field)]["value"] = None
                        facts[(vid, field)]["verification_status"] = "CONFLICT"
                    continue
                old = facts.get((vid, field), {})
                if old.get("value") != value:
                    changes.append({"variant_id": vid, "field": field, "previous": old.get("value"), "value": value, "source_locator": locator})
                facts[(vid, field)] = {**old, "fact_id": old.get("fact_id", f"{vid}_{field}"), "vehicle_id": v["vehicle_id"], "variant_id": vid, "field": field, "value": value, "unit": unit, "source_id": SOURCE, "source_locator": locator, "retrieved_at": STAMP, "effective_from": STAMP, "verification_status": "VERIFIED", "measurement_standard": distance[2] if field == "range_km" else None}
                spec.setdefault(section, {})[key] = value
                if field == "range_km":
                    spec[section]["measurement_standard"] = distance[2]
            if "Tùy chọn" in str(power.get("drivetrain")):
                spec["powertrain"]["drivetrain"] = None
            else:
                spec["powertrain"]["drivetrain"] = clean(power.get("drivetrain"))
            groups[vid] = [{"id": category, "label": label, "rows": [{"id": key, "label": title, "value": clean(raw.get(category, {}).get(key)), "source_id": SOURCE, "source_locator": {**locator, "field": f"specs.{category}.{key}"}} for key, title in labels.items() if key in raw.get(category, {})]} for category, (label, labels) in LABELS.items()]
    # Keep old IDs for existing lead/history references, but present explicit
    # seating editions instead of the superseded ambiguous VF9 Plus summary.
    if "vf9_plus_7" in prices:
        variants["vf9_plus"]["status"] = "SUPERSEDED"
    prices_doc["prices"] = list(prices.values())
    facts_doc["facts"] = list(facts.values())
    specs_doc["specifications"] = list(specs.values())
    from scripts.data_pipeline.reconcile_official_2026 import SPEC_PATHS
    for f in facts.values():
        f.setdefault("vehicle_id", variants[f["variant_id"]]["vehicle_id"])
        f.setdefault("origin", "CRAWLED_OFFICIAL")
        if f["field"] in SPEC_PATHS and f["variant_id"] in specs:
            section, field = SPEC_PATHS[f["field"]]
            specs[f["variant_id"]].setdefault(section, {})[field] = f.get("value")
    # Every retained evidence reference remains attached to its variant.
    for v in variants_doc["variants"]:
        refs = [f["source_id"] for f in facts.values() if f["variant_id"] == v["variant_id"]]
        refs += [s.get("source_id") for f in features_doc["features"] if (s := f["availability"].get(v["variant_id"]))]
        v["source_ids"] = list(dict.fromkeys(v.get("source_ids", []) + [r for r in refs if r]))
    write("normalized/features.json", features_doc)
    write("normalized/variants.json", variants_doc)
    write("normalized/prices.json", prices_doc)
    write("processed/prices.json", prices_doc)
    write("normalized/facts.json", facts_doc)
    write("processed/specifications.json", specs_doc)
    write("normalized/spec_groups.json", {"groups": groups})

    colors_doc = read("normalized/colors.json")
    colors_doc["colors"] = normalize_product_colors(
        colors_doc["colors"], variants_doc["variants"], sources
    )
    for color in colors_doc["colors"]:
        color["hex"] = None  # Existing approx_hex is not a source color code.
        if not color.get("source_locator"):
            color["verification_status"] = "MISSING"
    assets, excluded = normalize_assets(colors_doc["colors"], sources)
    write("normalized/colors.json", colors_doc)
    write("processed/colors.json", colors_doc)
    write("normalized/assets.json", {"assets": assets})
    report = {"snapshot": CAPTURE, "changes": changes, "unresolved": conflicts, "excluded_assets": excluded, "assets": len(assets), "colors": len(colors_doc["colors"])}
    write("quality/showroom_import.json", report)
    return report


def normalize_product_colors(colors, variants, sources):
    class Options(HTMLParser):
        def __init__(self):
            super().__init__()
            self.buttons = []

        def handle_starttag(self, tag, attrs):
            attributes = dict(attrs)
            if tag == "button" and attributes.get("data-option-label"):
                self.buttons.append(attributes)

    result = {row["color_id"]: row for row in colors}
    vehicles = {}
    for variant in variants:
        if variant.get("status") == "CURRENT":
            vehicles.setdefault(variant["vehicle_id"], []).append(variant["variant_id"])
    for vehicle_id, variant_ids in vehicles.items():
        capture_rel = f"raw/vinfast/{vehicle_id}/official_product_page.html"
        capture = DATA / capture_rel
        if not capture.is_file():
            continue
        source = next((row for row in sources.values() if row.get("raw_capture") == capture_rel), None)
        if source is None:
            continue
        parser = Options()
        parser.feed(capture.read_text(encoding="utf-8"))
        for option in parser.buttons:
            name = clean(option.get("data-option-label"))
            image_url = option.get("data-option-image")
            if not name or not image_url:
                continue
            existing = next((row for row in result.values()
                             if row["vehicle_id"] == vehicle_id
                             and row["display_name"].casefold() == name.casefold()), None)
            slug = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
            slug = re.sub(r"[^a-z0-9]+", "_", slug).strip("_")
            color_id = existing["color_id"] if existing else f"{vehicle_id}_{slug}"
            result[color_id] = {
                **(existing or {}),
                "color_id": color_id,
                "vehicle_id": vehicle_id,
                "display_name": name,
                "type": "exterior",
                "available_variants": variant_ids,
                "hex": None,
                "source_id": source["source_id"],
                "source_locator": {
                    "capture": capture_rel,
                    "desktop_image_url": image_url,
                    "mobile_image_url": option.get("data-option-image-mobile"),
                    "swatch_url": option.get("data-option-icon-image"),
                    "alt": option.get("data-option-alt"),
                },
                "verification_status": "VERIFIED",
                "origin": "CRAWLED_OFFICIAL",
            }
    return list(result.values())


def normalize_assets(colors, sources):
    images = read("raw/vinfast/images/manifest.json")["images"]
    by_url = {i["url"]: i for i in images}
    class Options(HTMLParser):
        def __init__(self):
            super().__init__()
            self.buttons = []

        def handle_starttag(self, tag, attrs):
            attr = dict(attrs)
            if tag == "button" and attr.get("data-option-label"):
                self.buttons.append(attr)
    for color in colors:
        # Image links are re-derived from verified bytes every run; stale
        # links to missing files must not survive.
        color.pop("image_url", None)
        capture = DATA / "raw/vinfast" / color["vehicle_id"] / "official_product_page.html"
        if not capture.exists():
            continue
        parser = Options()
        parser.feed(capture.read_text(encoding="utf-8"))
        match = next((b for b in parser.buttons if b["data-option-label"] == color["display_name"]), None)
        if match:
            color.setdefault("source_locator", {})["mobile_image_url"] = match.get("data-option-image-mobile")
    assets, excluded = [], []
    for index, image in enumerate(images):
        path = DATA / image["path"].replace("\\", "/")
        vid, category = image["vehicle_id"], image.get("category")
        name = Path(image["path"].replace("\\", "/")).stem
        public_target = ROOT / "frontend/public/vehicles/crawl" / vid / f"{name}.webp"
        if path.is_file():
            if hashlib.sha256(path.read_bytes()).hexdigest() != image["sha256"]:
                raise ValueError(f"Image hash mismatch: {path}; restore source bytes")
            with Image.open(path) as im:
                width, height = im.size
                public_target.parent.mkdir(parents=True, exist_ok=True)
                target = public_target
                resized = im.convert("RGBA" if "A" in im.getbands() or "transparency" in im.info else "RGB")
                resized.thumbnail((1920, 1920))
                resized.save(target, "WEBP", quality=86)
                url = f"/vehicles/crawl/{vid}/{name}.webp"
                provenance = "raw_verified"
                original_width, original_height = width, height
                out_width, out_height = resized.width, resized.height
                out_bytes = target.stat().st_size
        elif public_target.is_file():
            # Archived bytes were never captured locally, but a pipeline
            # derivative from a previous verified run is served. Reuse it
            # with provenance instead of publishing a broken reference.
            # Dimensions/bytes describe the served derivative.
            with Image.open(public_target) as im:
                out_width, out_height = im.size
            url = f"/vehicles/crawl/{vid}/{name}.webp"
            provenance = "public_derivative"
            original_width, original_height = None, None
            out_bytes = public_target.stat().st_size
        else:
            # No bytes anywhere: exclude the asset with provenance instead
            # of publishing a broken reference.
            excluded.append({"path": image["path"], "reason": "source_bytes_missing"})
            continue
        if category == "swatch" or vid in {"general", "wild", "vinbus", "fadil", "lux_a", "lux_sa"} or "text_banner" in name:
            excluded.append({"path": image["path"], "reason": "auxiliary_swatch_or_unreviewed_marketing_or_outside_priced_catalog"})
            continue
        color = next((c for c in colors if c["vehicle_id"] == vid and image["url"] in {c.get("source_locator", {}).get("desktop_image_url"), c.get("source_locator", {}).get("mobile_image_url")}), None)
        if category == "color" and color is None:
            excluded.append({"path": image["path"], "reason": "color_source_missing_in_current_snapshot"})
            continue
        role = "VEHICLE_COLOR" if color else "VEHICLE_INTERIOR" if "interior" in name else "LIFESTYLE" if "bottom" in name else "VEHICLE_DETAIL_HERO" if category == "banner" else "CATALOG_PRIMARY"
        sid = color.get("source_id") if color else next((s for s in sources if s == f"src_{vid}_product_page_2026"), None)
        sid = sid or ("src_vf8_allnew_page_2026" if vid == "vf8_all_new" else "src_vinfast_compare_dataset_2026" if category == "comparison" else "src_vinfast_catalog")
        assets.append({"id": f"{vid}-{index}", "vehicle_id": vid, "asset_type": role, "url": url, "format": "webp", "color_code": color["color_id"] if color else None, "is_primary": role == "CATALOG_PRIMARY" and category is None, "sort_order": index, "metadata_json": {"vehicle_id": vid, "source_id": sid, "source_url": image["url"], "source_capture": image.get("source_page"), "alt_text": color.get("source_locator", {}).get("alt") if color else f"VinFast {vid.upper().replace('_', ' ')} — {role.lower().replace('_', ' ')}", "width": out_width, "height": out_height, "original_width": original_width, "original_height": original_height, "bytes": out_bytes, "original_sha256": image["sha256"], "provenance": provenance, "swatch_source_url": color.get("source_locator", {}).get("swatch_url") if color else None}})
        if color:
            color["image_url"] = url
            swatch = by_url.get(color.get("source_locator", {}).get("swatch_url"))
            if swatch and swatch["vehicle_id"] != vid:
                raise ValueError(f"Wrong vehicle swatch for {color['color_id']}")
    return assets, excluded


if __name__ == "__main__":
    result = normalize()
    print(f"Normalized {result['assets']} assets; {len(result['changes'])} source updates; {len(result['unresolved'])} unresolved scalars")
