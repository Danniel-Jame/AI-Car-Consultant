# 3D Asset Decision Report — PHASE A (research only, no assets acquired)

Generated 2026-10-07. Catalog: 20 models from `data/catalog/catalog_normalized.json`.
Method: marketplace/CAD search per vehicle → identity check → license audit →
performance estimate → tier decision. No models downloaded, nothing purchased,
no code modified.

## 1. Current catalog

20 models (model ≠ variant): VF3, VF5, VF6, VF7, VF8, VF8 All New, VF9,
EC Van, VF2, VF MPV7, Minio/Herio/Nerio/Limo Green, VF e34,
Lạc Hồng 900LX/800S/900S, VF Wild, VinBus. Full list with variants:
`data/quality/3d_catalog_models.json`.

## 2. True-3D candidates (all require license review + acquisition)

| Vehicle | Best candidate | Evidence | Triangles | License | Perf |
|---|---|---|---|---|---|
| VF7 (PILOT) | Sketchfab Leo Tran (GLB/FBX/OBJ) | 1.8M tri / 911k vert, ext-only | 1.8M | REVIEW | EXTREMELY_HEAVY→decimate |
| VF3 | 3DExport low-poly (GLB incl., web-apps Basic text) | low-poly, real units | unknown | REVIEW+ | OPTIMIZABLE |
| VF8 All New | CGTrader 2026 (FBX/OBJ) | 303k tri / 159k vert, exact 2026 nameplate | 303k | REVIEW | OPTIMIZABLE |
| VF9 | CGTrader animated (glTF 40.5MB, RF-no-AI) | flagship SUV | unknown | REVIEW | OPTIMIZABLE |
| VF8 | Sketchfab Leo Tran (GLB, ext-only) + CGTrader $55 (106MB) | low-mid poly claimed | unknown | REVIEW | OPTIMIZABLE |
| VF e34 | CGTrader Blender native 17.1MB | single source | unknown | REVIEW | OPTIMIZABLE |

Alternatives logged per vehicle in the registry (VF3 has 4, VF9 has 2).
Rejected from production path: 3D-print STLs (wrong topology purpose),
Tripo AI gallery outputs (prototype-only), hum2d (scraper — excluded),
CGTrader "VF3 pickup mini" (identity uncertain), taxi-livery VF5
(derivative, branding rights unclear).

## 3. 360 candidates

NONE. Every in-repo image set is color variants of a single angle
(+ banners + at most one interior view). Premium 360 requires a new
multi-angle photo collection for any vehicle. Do not fake 360 from one image.

## 4. Image/hotspot candidates (Tier C — works today)

All 20 vehicles: existing `vehicles/crawl/*` photography + the hotspot/
Vehicle-Intelligence layer already integrated (VF7 pilot live with
12 hotspots). Strongest image sets: VF3 (21 files), VF9 (20), VF6 (18),
VF5/VF7 (17).

## 5. License risks

- CGTrader Royalty-Free: interactive use allowed ONLY as Incorporated
  Product with anti-extraction safeguards (§21A) — a raw public GLB is a
  concern for every CGTrader candidate. Status: LICENSE_REVIEW_REQUIRED.
- Sketchfab: per-model license (CC/Standard) unverified on all 6 Leo Tran
  listings; the VF6 listing's description mismatches its title
  (IDENTITY_UNCERTAIN); Standard §2.2 forbids standalone-file availability.
- 3DExport Basic text covers web apps — still verify at purchase.
- PURCHASED ≠ SAFE_TO_DEPLOY_PUBLICLY in all cases.

## 6. Reconstruction data gaps

Dimensions exist for 16/20 (missing: Lạc Hồng trio, VinBus). No vehicle
has a multi-angle set. 14 vehicles are REFERENCE_INSUFFICIENT for any 3D
work today — details in `data/quality/3d_reference_gaps.json`.
CAD/STEP: zero VinFast car sources found (only an unrelated Feliz
motorcycle STEP listing). No CAD_TESSELLATE path exists.

## 7. Pilot recommendation

**VF7.** Three independent sources (unique), existing tested pilot
infrastructure (manifest, 12 hotspots, VI integration), full dimensions,
verified hero/interior imagery, 28 applicable parts. Highest single
listing score is VF3's low-poly GLB (70/100) — documented P1 fallback
if VF7 licensing stalls. Main risk: 1.8M-tri retopology cost + unverified
Sketchfab license. Next action: verify screenshots + license with the
author, acquire, decimate to ~150–300k desktop / ~70–150k mobile,
Meshopt, proxy hitboxes from existing anchors.

## Coverage

CATALOG MODELS: 20 · TIER A (target, pending license): 6 · TIER B: 0 ·
TIER C: 14 · ACCOUNTED FOR: 20/20 · FOUND SOURCE: 6 · DERIVABLE: 0
(no remodel base needed — each A-vehicle has a direct candidate) ·
BUILD REQUIRED: 14 (hotspot layer; VF7 already built) ·
LICENSE REVIEW: 6 · REFERENCE INSUFFICIENT: 14.
