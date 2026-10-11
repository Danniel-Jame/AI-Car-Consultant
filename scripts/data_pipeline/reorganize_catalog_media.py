"""Reorganize detail-page media after the 2026-10-10 visual audit.

Every exterior/interior asset was inspected visually. This script applies the
reviewed paint/vehicle corrections, tags each photo with a camera view, and
derives a stable gallery order: color render first, then front 3/4, front,
side, rear 3/4, rear, detail and scene shots; interiors run dashboard, cockpit,
front seats, rear seats, cargo, detail. AI concept images stay last (the
frontend already sorts them after real photos). Re-running is idempotent.
"""

import json
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / "data/normalized/assets.json"
PUBLIC = ROOT / "frontend/public"
REVIEW = "2026-10-10-visual"

# Paint corrections from the visual audit. None = the photographed paint is
# not an official color of this model, so the photo becomes model-level.
PAINT = {
    "asset-minio_green-1009": None,  # silver body, not Infinity Blanc
    "asset-minio_green-1010": None,  # yellow-body poster, no such paint
    "asset-minio_green-1011": None,  # teal body, not Infinity Blanc
    "asset-ecvan-1003": None,  # teal body, not Urban Mint
    "asset-herio_green-1015": "herio_green_desat_silver",
    "asset-nerio_green-1017": "nerio_green_desat_silver",
    "asset-nerio_green-1018": "nerio_green_desat_silver",
    "asset-nerio_green-1019": "nerio_green_desat_silver",
    "asset-vf3-1034": "vf3_summer_yellow",
    "asset-vf3-1035": "vf3_summer_yellow",
    "asset-vf3-1036": "vf3_summer_yellow",
    "asset-vf3-1037": "vf3_summer_yellow",
    "asset-vf3-1023": "vf3_solar_ruby",  # red body, black roof
    "asset-vf3-1031": None,  # sand beige body
    "vf3-ext-95c922b03859": "vf3_summer_yellow",
    "vf2-ext-c9d1b2f5b7bd": "vf2_yellow",
    "vf2-ext-50b60291ec0f": "vf2_urban_mint",
    "asset-vf2-1103": "vf2_be_pebble",
    "asset-vf5-1039": "vf5_solar_ruby",
    "asset-vf5-1040": "vf5_solar_ruby",
    "asset-vf6-1054": None,  # blue body, not offered on VF 6
    "asset-vf7-1055": "vf7_zenith_grey",
    "asset-vf7-1062": None,  # teal body, not Urban Mint
    "asset-vf9-1093": "vf9_ivy_green",
    "vf9-ext-010dc0fd5eeb": "vf9_ivy_green",
    "asset-vf_mpv7-1107": "vf_mpv7_introspective_brown",
    "asset-vf_wild-1139": "vf_wild_stealth_gray",
    "asset-vf_wild-1140": "vf_wild_stealth_gray",
    "asset-vf_wild-1141": "vf_wild_stealth_gray",
    "asset-vf_wild-1145": "vf_wild_stealth_gray",
    "asset-vfe34-1118": "vfe34_desat_silver",
}

# Photos filed under the wrong model: new-generation VF 8 shots were in the
# classic VF 8 folder and VF 8 Lux (classic body, copper trim) shots were in
# the new-generation folder. (old id, new vehicle, new paint)
MOVE = {
    "asset-vf8-1064": ("vf8_all_new", "vf8an_solar_ruby"),
    "asset-vf8-1066": ("vf8_all_new", "vf8an_solar_ruby"),
    "asset-vf8-1067": ("vf8_all_new", "vf8an_solar_ruby"),
    "asset-vf8-1070": ("vf8_all_new", "vf8an_solar_ruby"),
    "asset-vf8_all_new-1075": ("vf8", None),
    "asset-vf8_all_new-1076": ("vf8", None),
    "asset-vf8_all_new-1077": ("vf8", None),
    "asset-vf8_all_new-1079": ("vf8", None),
    "asset-vf8_all_new-1080": ("vf8", None),
}

EXTERIOR_ORDER = ["front_34", "front", "side", "rear_34", "rear", "detail", "scene"]
INTERIOR_ORDER = ["dashboard", "cockpit", "seats_front", "seats_rear", "cargo", "detail"]

# Generic filenames carry no view hint; these were classified by eye.
VIEW_BY_FILE = {
    "minio_green": {"exterior-reviewed-20261008-1": "front_34", "exterior-reviewed-20261008-2": "side",
                    "exterior-reviewed-20261008-3": "front_34", "exterior-reviewed-20261008-4": "side",
                    "exterior-reviewed-20261008-5": "front_34", "interior-20261007-1": "dashboard",
                    "interior-20261007-2": "cockpit", "interior-20261007-3": "seats_front"},
    "herio_green": {"exterior-reviewed-20261008-1": "front_34", "exterior-reviewed-20261008-2": "front_34",
                    "exterior-reviewed-20261008-3": "front_34", "exterior-reviewed-20261008-4": "front_34",
                    "interior-20261007-1": "cockpit", "interior-20261007-2": "seats_front",
                    "interior-20261007-3": "dashboard", "interior-20261007-4": "seats_front"},
    "limo_green": {"exterior-reviewed-20261008-1": "front_34", "exterior-reviewed-20261008-2": "side",
                   "exterior-reviewed-20261008-3": "front_34", "exterior-reviewed-20261008-4": "side",
                   "interior-20261007-1": "seats_front", "interior-20261007-2": "seats_front",
                   "interior-20261007-3": "seats_rear"},
    "vf2": {"exterior-reviewed-20261008-1": "front_34", "exterior-reviewed-20261008-2": "front_34",
            "exterior-reviewed-20261008-3": "front_34", "exterior-reviewed-20261008-4": "front_34",
            "exterior-reviewed-20261008-5": "side", "interior-20261007-1": "dashboard",
            "interior-20261007-3": "detail", "interior-20261007-5": "seats_rear"},
    "vf3": {"exterior-reviewed-20261008-1": "front_34", "exterior-reviewed-20261008-2": "front_34",
            "exterior-reviewed-20261008-3": "front_34", "vf3_interior_cockpit": "cockpit"},
    "vf5": {"vf5_interior_screen": "cockpit", "interior-20261007-2": "seats_front",
            "interior-20261007-3": "cockpit", "interior-20261007-4": "cargo", "interior-20261007-5": "detail"},
    "vf6": {"exterior-reviewed-20261008-1": "front_34", "exterior-reviewed-20261008-2": "front_34",
            "exterior-reviewed-20261008-3": "front_34", "exterior-reviewed-20261008-4": "front_34",
            "exterior-reviewed-20261008-5": "front_34", "exterior-reviewed-20261008-6": "front_34",
            "vf6_interior_banner": "cockpit", "interior-20261007-2": "cockpit",
            "interior-20261007-4": "seats_rear", "interior-20261007-5": "detail", "vf6_interior_brown": "detail"},
    "vf7": {"exterior-reviewed-20261008-1": "front_34", "exterior-reviewed-20261008-2": "front_34",
            "exterior-reviewed-20261008-3": "front_34", "exterior-reviewed-20261008-4": "rear_34",
            "exterior-reviewed-20261008-5": "front", "exterior-reviewed-20261008-6": "front_34",
            "vf7_interior_banner": "dashboard", "interior-20261007-2": "detail",
            "interior-20261007-3": "seats_front", "interior-20261007-5": "seats_rear"},
    "vf8": {"exterior-reviewed-20261008-1": "side", "vf8_interior_banner": "cockpit",
            "interior-article-20261007-1": "dashboard", "interior-article-20261007-2": "seats_rear",
            "interior-article-20261007-3": "cockpit", "interior-article-20261007-4": "seats_front"},
    "vf8_all_new": {"exterior-reviewed-20261008-1": "front_34", "interior-20261007-1": "cockpit",
                    "interior-20261007-2": "detail", "interior-20261007-3": "seats_rear",
                    "interior-20261007-4": "detail", "interior-20261007-5": "seats_front"},
    "vf9": {"exterior-reviewed-20261008-1": "front_34", "exterior-reviewed-20261008-2": "front_34",
            "exterior-reviewed-20261008-3": "front_34", "exterior-reviewed-20261008-4": "front_34",
            "interior-20261007-1": "cockpit", "interior-20261007-2": "seats_rear",
            "interior-20261007-3": "detail", "interior-20261007-4": "detail", "interior-20261007-5": "seats_rear"},
    "vf_mpv7": {"exterior-reviewed-20261008-1": "front_34", "exterior-reviewed-20261008-2": "rear_34",
                "exterior-reviewed-20261008-3": "rear_34", "exterior-reviewed-20261008-4": "front_34",
                "exterior-reviewed-20261008-5": "rear_34", "interior-20261007-1": "cockpit",
                "interior-20261007-2": "seats_rear", "interior-20261007-3": "cockpit",
                "interior-20261007-4": "detail", "interior-20261007-5": "cargo"},
    "vf_wild": {"exterior-night-front": "front_34", "exterior-canyon-rear": "rear_34",
                "exterior-dust-rear": "rear_34", "exterior-wheel-front": "detail",
                "exterior-desert-side": "side", "interior-front-cabin": "dashboard",
                "interior-20261007-1": "dashboard", "interior-20261007-2": "cockpit",
                "interior-rear-concept-ai": "seats_rear", "interior-door-concept-ai": "seats_front"},
    "vfe34": {"interior-20261007-1": "dashboard"},
    "lac_hong_900lx": {"interior-20261007-1": "detail", "interior-20261007-2": "dashboard",
                       "interior-20261007-3": "detail"},
    "vf5_city": {},
}


def exterior_view(stem: str) -> str:
    if "chi_tiet" in stem or "thung_xe" in stem:
        return "detail"
    if "banner" in stem or "poster" in stem or "concept" in stem:
        return "scene"
    if "goc_sau" in stem:
        return "rear" if "truc_dien" in stem else "rear_34"
    if "goc_truoc" in stem:
        return "front" if "truc_dien" in stem else "front_34"
    if "goc_ngang" in stem:
        return "side"
    return "front_34"


def interior_view(stem: str) -> str:
    if "quoc_te_rhd" in stem or "vo_lang" in stem or "man_hinh" in stem:
        return "detail"
    if any(key in stem for key in ("hang_ghe_sau", "khoang_sau", "khoang_vip", "khoang_hanh_khach")):
        return "seats_rear"
    if "cua_hau" in stem:
        return "cargo"
    if "toan_canh" in stem or "tap_lo" in stem:
        return "dashboard"
    return "cockpit"


def view_for(asset: dict) -> str | None:
    if asset["metadata_json"].get("view"):
        return asset["metadata_json"]["view"]  # already reviewed or set at import
    stem = Path(asset["url"]).stem
    manual = VIEW_BY_FILE.get(asset["vehicle_id"], {}).get(stem)
    if asset["asset_type"] == "VEHICLE_INTERIOR":
        return manual or interior_view(stem)
    if asset["asset_type"] == "VEHICLE_COLOR":
        return "color_render"
    if asset["asset_type"] in {"VEHICLE_EXTERIOR", "EDITORIAL", "LIFESTYLE"}:
        return manual or exterior_view(stem)
    return None


def move(asset: dict, vehicle_id: str) -> None:
    source = PUBLIC / asset["url"].lstrip("/")
    url = f"/vehicles/crawl/{vehicle_id}/{source.name}"
    target = PUBLIC / url.lstrip("/")
    if source.is_file() and not target.is_file():
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, target)
    asset["metadata_json"]["moved_from"] = asset["url"]
    asset["url"] = url
    asset["vehicle_id"] = vehicle_id
    asset["metadata_json"]["vehicle_id"] = vehicle_id
    asset["id"] = re.sub(r"^asset-[a-z0-9_]+?-(\d+)$", rf"asset-{vehicle_id}-\1", asset["id"])


def reorganize(assets: list[dict]) -> dict:
    changes = {"paint": 0, "moved": 0}
    for asset in assets:
        if asset["id"] in MOVE:
            vehicle_id, paint = MOVE[asset["id"]]
            move(asset, vehicle_id)
            asset["color_code"] = paint
            asset["metadata_json"]["paint_review"] = REVIEW
            changes["moved"] += 1
        elif asset["id"] in PAINT:
            if asset["color_code"] != PAINT[asset["id"]]:
                changes["paint"] += 1
            asset["color_code"] = PAINT[asset["id"]]
            asset["metadata_json"]["paint_review"] = REVIEW
        view = view_for(asset)
        if view:
            asset["metadata_json"]["view"] = view

    # Stable gallery order: color render, then camera view, then the previous
    # order as tie-breaker. Catalog/hero images keep their existing slots.
    def rank(asset: dict) -> tuple:
        view = asset["metadata_json"].get("view")
        if asset["asset_type"] == "VEHICLE_INTERIOR":
            return (2, INTERIOR_ORDER.index(view), asset["sort_order"])
        if view == "color_render":
            return (0, 0, asset["sort_order"])
        return (1, EXTERIOR_ORDER.index(view), asset["sort_order"])

    ordered = [a for a in assets if a["metadata_json"].get("view")]
    for vehicle_id in sorted({a["vehicle_id"] for a in ordered}):
        group = sorted((a for a in ordered if a["vehicle_id"] == vehicle_id), key=rank)
        for index, asset in enumerate(group):
            asset["sort_order"] = 100 + index
    return changes


def main():
    document = json.loads(ASSETS.read_text(encoding="utf-8"))
    changes = reorganize(document["assets"])
    ASSETS.write_text(json.dumps(document, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(changes)


if __name__ == "__main__":
    main()
