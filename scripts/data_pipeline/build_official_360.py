"""Build web-ready official 360° exterior turntables.

Input: PNG sequences archived from the shop.vinfastauto.com deposit page
(cloudimage-360 viewer, ldp-all-cars/360/<MODEL>/exterior/<CODE>/F1..F36.png).
The page lists only some paints; more codes exist on the same CDN path (found by probing
2026-10-11 and matched to paints visually: CE14 grey, CE1M red, CE1H Ivy Green, CE1N VinFast
Blue, CE13 Deep Ocean, CE1A Sunset Orange)
in data/raw/vinfast/official360_20261011. Output: alpha WebP frames under
frontend/public/vehicles/official-360/<vehicle>/<code>/ and one manifest per
vehicle at frontend/public/data/showroom/<vehicle>.official360.json.
"""

import hashlib
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data/raw/vinfast/official360_20261011"
PUBLIC = ROOT / "frontend/public"
MAX_WIDTH = 1600
SOURCE = "https://shop.vinfastauto.com/vn_vi/dat-coc-o-to-dien-vinfast.html"

# configurator model -> catalog vehicle, and configurator code -> catalog color id
MODELS = {
    "VF3": ("vf3", {"CE18": "vf3_infinity_blanc", "CE1V": "vf3_zenith_grey", "CE2Q": "vf3_solar_ruby",
                    "181U": "vf3_summer_yellow", "181Y": "vf3_sky_blue", "1821": "vf3_rose_pink", "CE1W": "vf3_urban_mint"}),
    "VF6": ("vf6", {"CE18": "vf6_infinity_blanc", "CE14": "vf6_zenith_grey", "CE1M": "vf6_solar_ruby"}),
    "VF7": ("vf7", {"CE18": "vf7_infinity_blanc", "CE11": "vf7_jet_black", "CE14": "vf7_zenith_grey", "CE1M": "vf7_solar_ruby"}),
    "VF8": ("vf8", {"CE18": "vf8_infinity_blanc", "CE11": "vf8_jet_black", "CE1M": "vf8_crimson_red", "CE1H": "vf8_ivy_green"}),
    "VF9": ("vf9", {"CE18": "vf9_infinity_blanc", "CE11": "vf9_jet_black", "CE1M": "vf9_solar_ruby", "CE17": "vf9_desat_silver",
                    "CE14": "vf9_zenith_grey", "CE1H": "vf9_ivy_green"}),
    "VFE34": ("vfe34", {"CE18": "vfe34_brahminy_white", "CE11": "vfe34_jet_black", "CE17": "vfe34_desat_silver", "CE1M": "vfe34_crimson_red",
                        "CE1N": "vfe34_vinfast_blue", "CE13": "vfe34_deep_ocean", "CE14": "vfe34_neptune_grey", "CE1A": "vfe34_sunset_orange"}),
}


# Two-tone VF 3 codes carry an Infinity Blanc roof on the configurator.
ROOF = {"181U": "Nóc trắng", "181Y": "Nóc trắng", "1821": "Nóc trắng"}

# Swatch tints per paint name (UI chip only; frames carry the real paint).
PAINT = {"Infinity Blanc": "#f1f1ee", "Brahminy White": "#f3f3f0", "Zenith Grey": "#6c6f73", "Jet Black": "#17181b",
         "Solar Ruby": "#b8202d", "Crimson Red": "#8d1522", "Summer Yellow": "#f0c33a", "Sky Blue": "#86c6e4",
         "Rose Pink": "#e4b9c9", "Urban Mint": "#a3c3aa", "Desat Silver": "#b9bdc1", "Ivy Green": "#2f4a3a",
         "VinFast Blue": "#1f5fbf", "Deep Ocean": "#1d3550", "Neptune Grey": "#5d6670", "Sunset Orange": "#d9652b"}


def clear_haze(image: Image.Image) -> Image.Image:
    """Drop near-white, mostly transparent studio haze; keep the car and dark contact shadows."""
    r, g, b, a = image.split()
    light = Image.eval(Image.merge("RGB", (r, g, b)).convert("L"), lambda v: 255 if v > 200 else 0)
    faint = Image.eval(a, lambda v: 255 if v < 90 else 0)
    mask = Image.eval(Image.composite(light, Image.new("L", image.size, 0), faint), lambda v: v)
    return Image.merge("RGBA", (r, g, b, Image.composite(Image.new("L", image.size, 0), a, mask)))


def ground_ratio(image: Image.Image) -> float:
    """Lowest row of the opaque body (tyres) as a fraction of frame height."""
    alpha = image.split()[3].point(lambda v: 255 if v > 200 else 0)
    box = alpha.getbbox()
    return round(box[3] / image.height, 4) if box else 1.0


def register_missing_photos(manifests: list[dict]) -> int:
    """Give paints that have no catalogue photo the turntable's opening (front 3/4) frame."""
    import shutil
    path = ROOT / "data/normalized/assets.json"
    document = json.loads(path.read_text(encoding="utf-8"))
    photographed = {a["color_code"] for a in document["assets"]
                    if a["color_code"] and a["asset_type"] in {"VEHICLE_EXTERIOR", "EDITORIAL", "LIFESTYLE"}}
    added = 0
    for manifest in manifests:
        for entry in manifest["colors"]:
            if entry["id"] in photographed:
                continue
            vehicle_id = manifest["vehicleId"]
            source = PUBLIC / entry["frames"][0].lstrip("/")
            url = f"/vehicles/crawl/{vehicle_id}/official360-{entry['code'].lower()}.webp"
            target = PUBLIC / url.lstrip("/")
            shutil.copy2(source, target)
            content = target.read_bytes()
            with Image.open(target) as image:
                width, height = image.size
            document["assets"].append({
                "id": f"{vehicle_id}-official360-{entry['code'].lower()}", "vehicle_id": vehicle_id,
                "asset_type": "VEHICLE_EXTERIOR", "url": url, "format": "webp", "color_code": entry["id"],
                "is_primary": False, "sort_order": 0,
                "metadata_json": {"vehicle_id": vehicle_id, "source_id": "src_vinfast_shop_configurator_20261011",
                                  "source_url": SOURCE, "alt_text": f"VinFast {entry['name']} — góc 3/4 trước",
                                  "width": width, "height": height, "bytes": len(content),
                                  "content_sha256": hashlib.sha256(content).hexdigest(),
                                  "provenance": "official_configurator_360", "view": "front_34",
                                  "paint_review": "2026-10-11-visual"}})
            added += 1
    path.write_text(json.dumps(document, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return added


def main():
    manifests = []
    colors = {c["color_id"]: c for c in json.loads((ROOT / "data/normalized/colors.json").read_text(encoding="utf-8"))["colors"]}
    for model, (vehicle_id, codes) in MODELS.items():
        entries = []
        for code, color_id in codes.items():
            if colors[color_id]["vehicle_id"] != vehicle_id:
                raise ValueError(f"{color_id} is not a {vehicle_id} colour")
            out = PUBLIC / "vehicles/official-360" / vehicle_id / code.lower()
            out.mkdir(parents=True, exist_ok=True)
            frames, hashes, grounds = [], [], []
            for index in range(1, 37):
                with Image.open(RAW / model / code / f"F{index}.png") as source:
                    image = clear_haze(source.convert("RGBA"))
                if image.width > MAX_WIDTH:
                    image = image.resize((MAX_WIDTH, round(image.height * MAX_WIDTH / image.width)), Image.LANCZOS)
                grounds.append(ground_ratio(image))
                target = out / f"{index:02d}.webp"
                image.save(target, "WEBP", quality=84, method=5)
                frames.append("/" + target.relative_to(PUBLIC).as_posix())
                hashes.append(hashlib.sha256(target.read_bytes()).hexdigest()[:16])
            entries.append({"id": color_id, "code": code, "name": colors[color_id]["display_name"], "roof": ROOF.get(code), "swatch": PAINT.get(colors[color_id]["display_name"].split(" Body")[0], "#888888"),
                            "frames": frames, "sha256_16": hashes, "ground": max(grounds)})
        covered = {e["id"] for e in entries}
        missing = [{"id": c["color_id"], "name": c["display_name"], "swatch": PAINT.get(c["display_name"].split(" Body")[0], "#888888")}
                   for c in colors.values()
                   if c["vehicle_id"] == vehicle_id and c["type"] == "exterior" and c["color_id"] not in covered]
        width, height = Image.open(PUBLIC / entries[0]["frames"][0].lstrip("/")).size
        ground = max(e["ground"] for e in entries)
        manifest = {"vehicleId": vehicle_id, "ground": ground, "kind": "official-360", "frameCount": 36, "width": width, "height": height,
                    "source": SOURCE, "sourceModel": model, "provenance": "official_configurator_360",
                    "rights": "Official VinFast configurator media; redistribution license unverified.", "colors": entries,
                    "missing": missing}
        path = PUBLIC / f"data/showroom/{vehicle_id}.official360.json"
        path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        manifests.append(manifest)
        print(vehicle_id, len(entries), "colours", f"{width}x{height}", "missing:", [m["name"] for m in missing])
    print("registered photos for paints without one:", register_missing_photos(manifests))


if __name__ == "__main__":
    main()
