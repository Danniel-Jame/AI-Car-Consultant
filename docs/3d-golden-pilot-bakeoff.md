# Golden Pilot Bake-Off — VF7 vs VF3 (FINAL DECISION)

Date: 2026-10-07. Method: live listing inspection with a real browser
(screenshots + page text), measured triangle counts, license-text audit.
No assets purchased, nothing downloaded, no code modified.

## STEP 1 — Verified live candidates

### VF7-A: Sketchfab "Vinfast VF7" by Leo Tran (primary)
- URL: https://sketchfab.com/3d-models/vinfast-vf7-0267de9d28c3420db5fc525b9d241007
- Measured: **1.8M triangles / 911.2k vertices**. Formats claimed: FBX/OBJ/GLB.
- Identity: title VF7, render shows compact SUV consistent with VF7 —
  BUT description text is copy-pasted from the author's VF8 listing
  ("mid-size electric SUV"). → LIKELY_EXACT, screenshot verification
  still required.
- Render observed: flat teal paint (not a real VF7 color), blacked-out
  glass (no interior — author confirms "exterior only"), blank plate,
  simple dark wheels. Plausible silhouette, lifeless materials.
- **No download button visible** (only Follow/Add To/Embed/Share); a
  commenter asks "how to download the .obj file, cant find an option".
  Downloadability: DOUBTFUL. License: UNKNOWN (never displayed).

### VF3-A: Sketchfab "Vinfast VF3 Plus 2026" by Hoàng Huy (free) (primary)
- URL: https://sketchfab.com/3d-models/vinfast-vf3-plus-2026-aa87e1cd1fdd42ae92e5a397e3d5b125
- Measured: **263k triangles / 135.1k vertices**, 226 downloads.
- **"Download 3D Model" button present and confirmed in UI.**
- **License displayed on-page: Creative Commons Attribution (CC-BY)** —
  commercial use + derivatives allowed, attribution only, no
  anti-extraction clause. Best license outcome in the catalog.
- Render observed: white body, correct boxy VF3 proportions, V lightbar,
  round headlights, visible panel gaps, credible wheels, black glass.
  Clean and premium at preview distance. → LIKELY_EXACT.

### Audited but not selected
- VF3-B Leo Tran Sketchfab: **1.3M tris**, viewer didn't finish loading
  in 6s, no download button visible. Same acquisition problems as VF7-A
  with no compensating advantage. Rejected.
- VF3-C CGTrader "VinFast VF3 2024" ($35.99, RF-no-AI, seller duc3dvietnam,
  0 reviews, formats STL/OBJ/FBX — **no GLB**, UVs "Unknown"): verified
  live via browser. Viable paid fallback; loses to free CC-BY on cost,
  license, and format. STL 133MB / OBJ 196MB sources are print-grade.
- VF3-D 3DExport low-poly: page unreachable from research environment
  (transport timeout, bot protection) — recorded UNVERIFIED, not needed
  for this decision.

## STEP 2 — Visual fidelity (observed renders, not listing prose)

| Criterion (/weight) | VF7-A Leo | VF3-A HoangHuy |
|---|---|---|
| Silhouette /20 | 15 | 17 |
| Proportion /20 | 15 | 17 |
| Body surfaces /15 | 10 | 12 |
| Lights/details /10 | 6 | 8 |
| Wheels/arches /10 | 6 | 8 |
| Materials /10 | 6 (flat) | 7 |
| Reflection potential /10 | 6 | 7 |
| Interior /5 | 0 (confirmed absent) | 0 (assumed absent) |
| **TOTAL /100** | **64, confidence LOW-MEDIUM** | **76, confidence MEDIUM** |

VISUAL WINNER: VF3. Residual risk: close-up surface quality unverified
until post-download wireframe/texture inspection (checklist below).

## STEP 3/4/5 — Performance feasibility vs web targets
(Dektop 150–300k tri · Mobile 70–150k tri · 8–20MB · textures 1–2K)

- VF3-A (263k): already inside the desktop band. Path: cleanup +
  PBR validation + KTX2/Meshopt → ~10–18MB desktop GLB; ~2x decimation
  → ~130k mobile GLB. Classification: **DECIMATION_SAFE**, cost LOW.
- VF7-A (1.8M): needs ~9x reduction. Automatic decimation at 9x on
  automotive sheet-metal + lamp glass + grilles destroys panel lines and
  light geometry. Classification: **MANUAL_RETOPO_REQUIRED**, cost
  VERY_HIGH. A 1.8M source is not "9x free detail" — it is a rebuild job.
- PERFORMANCE + OPTIMIZATION WINNER: VF3 (unanimous).

## Device plan (both, for methodology parity)
- Desktop: single high GLB (VF3: cleaned 263k; VF7: retopo ~200–250k).
- Mobile: second export at ~50% (VF3 ~130k; VF7 ~110–130k) + DPR≤1,
  no shadows, 1K textures.
- Two-asset serving preferred over one compromised middle export.

## STEP 6 — VF3 "low-poly" quality check: (A) web-optimized premium
Render shows coherent shut-lines, correct stance, detailed lamp units —
not game-like. Cheapness risk is confined to unverified close-ups;
mitigated by mandatory post-download inspection (checklist §STEP 17).

## STEP 7 — License
- VF3-A CC-BY: public website YES · interactive WebGL YES ·
  client-side delivery YES (no anti-extraction clause) · modification YES ·
  optimization YES · commercial/student YES · attribution YES (credit
  Hoàng Huy, e.g. About/credits line) → **LICENSE_OK** (LICENSE WINNER).
- VF7-A: downloadable doubtful, license never displayed → **LICENSE_UNKNOWN**
  (worst outcome: acquisition may be impossible at any price).

## STEP 8/9 — Cost and pilot TCO
- VF3-A: $0 acquisition + LOW engineering (cleanup, materials, KTX2,
  hitboxes from existing 12 VF3 hotspot anchors, mobile LOD) →
  **PILOT_EFFORT: LOW**.
- VF7-A: $0–? acquisition + VERY_HIGH engineering (retopo, materials,
  textures unknown) + license uncertainty → **PILOT_EFFORT: HIGH**.
- A $36 paid asset (VF3-C) with 30-min cleanup loses to a $0 asset with
  2-hour cleanup only if the free asset is worse — here the free asset
  is better on every axis.

## STEP 10/11 — Semantic interaction
Both: separate meshes unverified → proxy hitboxes (`hit_*` → part_id)
from the existing manifest anchors; merged geometry explicitly acceptable.
Exterior-only acceptable for pilot (interior stays image + hotspots).
No penalty applied to either.

## STEP 13 — Weighted decision (prescribed weights)

| Factor (weight) | VF7-A | VF3-A |
|---|---|---|
| Visual 30% | 19.2 | 22.8 |
| Web perf 30% | 12.0 | 28.0 |
| Optimization effort 15% | 5.0 | 13.0 |
| License 10% | 3.0 | 9.0 |
| Semantic 5% | 4.0 | 4.0 |
| Source confidence 5% | 3.0 | 4.0 |
| Acquisition cost 5% | 3.0 | 5.0 |
| **TOTAL** | **49.2** | **85.8** |

- VISUAL WINNER: VF3 · PERFORMANCE WINNER: VF3 · LICENSE WINNER: VF3 ·
  OPTIMIZATION WINNER: VF3 · **OVERALL WINNER: VF3**.

## STEP 14 — Hard rejection check
- VF3-A: not cheap-looking (verified render), mobile path clear (2x
  decimation of 263k), license CC-BY permits all uses, identity
  LIKELY_EXACT with post-download dimension check planned, surfaces
  need no retopo. NO rejection trigger fires.
- VF7-A is NOT hard-rejected (kept as documented fallback), but it loses
  on merit in every weighted axis except source redundancy.

## STEP 16 — DECISION: **B. VF3 — PROCEED TO ACQUISITION**

## STEP 17 — Acquisition checklist (do NOT purchase yet)
- Exact URL: https://sketchfab.com/3d-models/vinfast-vf3-plus-2026-aa87e1cd1fdd42ae92e5a397e3d5b125
- Expected format: GLB preferred; accept FBX/OBJ + re-export from Blender.
- Price: $0 (free download, account may be required).
- License requirement: CC-BY — record attribution obligation (credit line).
- Files to download: model + all textures; screenshot the license block.
- Proof to retain: license screenshot, SHA256 of archives, listing snapshot.
- Pre-modification inspection: identity vs VF3 dimensions (length/width/
  height/wheelbase from catalog facts), wireframe sanity, UV overlap,
  texture resolutions, interior presence, mesh separation for hitboxes.
- Abort criteria: identity mismatch, missing textures, or non-manifold
  wreckage beyond 1-day cleanup → fall back to VF3-C (CGTrader $35.99)
  or re-open VF7-A.

## Residual risks
1. Single preview angle observed — rear/quarter fidelity unverified
   until download.
2. PBR texture quality unverified (preview lighting flatters).
3. Author-side takedown/license change between research and acquisition
   — re-verify license text at download time.
