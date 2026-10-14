"""Build frontend/src/data/imageMeta.json: real size and effective width of vehicle photos.

Catalog asset metadata rarely carries dimensions, and several large files are
upscaled from small originals, so pixel size alone does not tell whether a
photo stays sharp in a wide panel. For every image under
frontend/public/vehicles/crawl this records ``[width, height, effective_width]``.

Effective width: the photo is shrunk by factor k and enlarged back; if the
round trip loses almost nothing (contrast-normalised RMSE < 0.045 on a centred
crop), the file holds no more detail than ``width / k`` pixels. The largest
such k gives ``effective_width = width / k``.

Usage: python scripts/build_image_meta.py
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "frontend" / "public"
SOURCE = PUBLIC / "vehicles" / "crawl"
OUTPUT = ROOT / "frontend" / "src" / "data" / "imageMeta.json"
EXTENSIONS = {".webp", ".jpg", ".jpeg", ".png", ".avif"}
FACTORS = (1.25, 1.5, 2.0, 2.5, 3.0, 4.0)
LOSSLESS_NRMSE = 0.045
CROP = (1400, 900)


def effective_width(image: Image.Image) -> int:
    gray = image.convert("L")
    width, height = gray.size
    crop_w, crop_h = min(width, CROP[0]), min(height, CROP[1])
    left, top = (width - crop_w) // 2, (height - crop_h) // 2
    gray = gray.crop((left, top, left + crop_w, top + crop_h))
    pixels = np.asarray(gray, dtype=np.float32)
    spread = float(pixels.std()) + 1e-6
    factor = 1.0
    for k in FACTORS:
        small = gray.resize((max(8, int(crop_w / k)), max(8, int(crop_h / k))), Image.LANCZOS)
        restored = np.asarray(small.resize((crop_w, crop_h), Image.LANCZOS), dtype=np.float32)
        if float(np.sqrt(((pixels - restored) ** 2).mean())) / spread < LOSSLESS_NRMSE:
            factor = k
    return round(width / factor)


def main() -> None:
    meta: dict[str, list[int]] = {}
    for path in sorted(SOURCE.rglob("*")):
        if path.suffix.lower() not in EXTENSIONS:
            continue
        try:
            with Image.open(path) as image:
                width, height = image.size
                meta["/" + path.relative_to(PUBLIC).as_posix()] = [width, height, effective_width(image)]
        except OSError as exc:  # unreadable file: leave it out, the page treats it as unknown
            print(f"skip {path}: {exc}")
    OUTPUT.write_text(json.dumps(meta, separators=(",", ":"), sort_keys=True) + "\n", encoding="utf-8")
    print(f"{len(meta)} images -> {OUTPUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
