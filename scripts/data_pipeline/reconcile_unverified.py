"""Remove unsupported provenance labels without discarding reference data."""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / "data/normalized"
PROCESSED = ROOT.parent / "processed"


def read(name: str) -> dict:
    return json.loads((ROOT / name).read_text(encoding="utf-8"))


def write(name: str, document: dict) -> None:
    (ROOT / name).write_text(json.dumps(document, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main() -> None:
    variants = {row["variant_id"]: row for row in read("variants.json")["variants"]}
    colors = read("colors.json")
    for color in colors["colors"]:
        if color.get("verification_status") == "VERIFIED" and color.get("source_id"):
            continue
        if color.get("origin") == "CRAWLED_OFFICIAL":
            color["origin"] = "LEGACY"
        color["verification_status"] = "UNVERIFIED"
        color["verification_note"] = "No color chart or variant-specific official source is archived."
    write("colors.json", colors)
    processed_colors = json.loads((PROCESSED / "colors.json").read_text(encoding="utf-8"))
    for color in processed_colors["colors"]:
        if color.get("verification_status") == "VERIFIED" and color.get("source_id"):
            continue
        color["verification_status"] = "UNVERIFIED"
        color["verification_note"] = "No color chart or variant-specific official source is archived."
    (PROCESSED / "colors.json").write_text(
        json.dumps(processed_colors, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    features = read("features.json")
    for feature in features["features"]:
        for variant_id, state in feature.get("availability", {}).items():
            if state.get("source_id") and state["source_id"] not in variants[variant_id]["source_ids"]:
                state.pop("source_id")
                state["verification_status"] = "UNVERIFIED"
                state["verification_note"] = "Previous source was for a different vehicle; primary evidence is missing."
    write("features.json", features)


if __name__ == "__main__":
    main()
