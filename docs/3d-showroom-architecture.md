# Interactive AI Vehicle Showroom — Architecture

Status: MVP implemented 2026-10-06. Classification **D — no 3D model exists**.
The showroom runs on the semantic 360/hotspot fallback: photographic
imagery + hotspot anchors + live Part API + AI context + behavior events.
Zero fake geometry shipped.

## Product loop

```
SEE → EXPLORE → SELECT → UNDERSTAND → ASK → COMPARE → DECIDE
3D Mesh → Semantic Part → Verified Data → AI → Behavioral Signal
```

Today the first box is "existing vehicle imagery" instead of "3D Mesh";
every downstream box is implemented against `part_id` so the layer
survives a future 360 → GLB migration without rewriting AI/backend code.

## Architecture

```
VehicleDetail (/vehicles/:vehicleId)
└── VehicleMediaViewer  [IMAGE | KHÁM PHÁ | NỘI THẤT]   (mode tabs, events)
    ├── IMAGE ......... existing stage + gallery, byte-identical behavior
    └── ExploreViewer (React.lazy → separate 6 kB chunk)
        ├── manifest hotspots (exterior / interior imagery)
        ├── full part list — the guaranteed accessible path
        └── VehiclePartPanel (live Part API, variant-scoped)
            ├── verified features/specs; unknown → "Chưa có thông tin xác minh"
            ├── [Hỏi AI] → copilot.send(grounded snapshot) + selectedPart context
            └── [So sánh] → /compare?ids=<variant> (existing autoPick flow)
```

### Files

| File | Role |
|---|---|
| `frontend/public/data/showroom/vf7.manifest.json` | Pilot hotspot anchors + suggested questions. References only, zero spec values. |
| `frontend/src/lib/showroomManifest.ts` | Fetch, validate, `resolvePartId` (unknown → null, never guess). |
| `frontend/src/lib/showroomEvents.ts` | Semantic emitter + bounded session buffer (`vehicle_explore_open/close`, `vehicle_interior_open`, `vehicle_part_click`, `vehicle_part_ai_question`). No backend endpoint yet — see below. |
| `frontend/src/components/vehicle/showroom/VehicleMediaViewer.tsx` | Mode boundary. Future `3D` mode mounts here via `React.lazy`. |
| `frontend/src/components/vehicle/showroom/ExploreViewer.tsx` | Imagery + hotspots + part list. |
| `frontend/src/components/vehicle/showroom/VehiclePartPanel.tsx` | Verified panel + AI/compare actions. Exports `buildPartSnapshot`. |
| `frontend/src/components/vehicle/showroom/showroom.css` | Scoped styles, reduced-motion + mobile rules. |
| `frontend/src/store/useAppStore.ts` (`UiContext.selectedPart`) | Optional part context; flows into existing `ui_context` → grounded answers. |
| `frontend/tests/showroomManifest.test.mjs` | 7 runnable integrity tests. |

### Reused, not reinvented

- Part APIs `GET /catalog/vehicles/{id}/parts[/{part_id}]?variant_id=` — consumed as-is via existing `getVehicleParts`.
- Chat: existing `copilot.send/open`; part facts travel inside the user message (verified snapshot) + `uiContext.selectedPart`.
- Compare autoPick, TCO, test-drive, auth, consultant: untouched.

## Pilot vehicle: VF7 — why

- 4 variants (`vf7_eco`, `vf7_plus`, `vf7_plus_panoramic`, `vf7_plus_awd`), 5 exterior colors.
- 28 applicable semantic parts (most complete coverage alongside VF8/VF9).
- Complete imagery: showroom hero (side profile — hotspot anchors verified visually), interior banner (driver POV), per-color photos.
- The brief's own example scenario uses VF7.

12 interactive parts: 7 exterior hotspots (front_headlight, front_wheel,
rear_wheel, side_mirror, front_door, roof, rear_light) + 5 interior
hotspots (steering_wheel, center_display, climate_control,
center_console, driver_seat). System parts (battery, adas,
camera_system, charging_port, …) are list-accessible with the same
panel/AI flow — hotspot placement for non-visible parts would imply
false positions, so they stay list-only by design.

## Asset / license status

- 3D models: NONE. `data/processed/3d_asset_registry.json` records
  `model_available: false` for all vehicles; the manifest test asserts
  parity. No third-party model downloaded, no image-to-3D geometry used.
- Imagery: existing repository assets only (`vehicles/crawl/vf7/*`,
  `/images/tech/*` untouched by this change).

## AI integration

`[Hỏi AI]` sends one grounded message containing ONLY Part-API data
(present/absent features, verified specs with units/standards, explicit
unverified remainder note) plus the user's question. The backend agent is
unchanged; it receives strictly more verified context. Follow-up
"VF8 thì sao?" works through `selectedPart` + existing variant scoping
(`_scoped_by_context`): a part-aware prompt extension in `respond_node`
is documented follow-up work, not shipped here.

## Event schema (frontend buffer; future upload contract)

```json
{
  "event": "vehicle_part_click",
  "session_id": "...", "user_id": "...",
  "vehicle_id": "vf7", "variant_id": "vf7_plus",
  "part_id": "charging_port",
  "experience_mode": "explore",
  "timestamp": "...", "metadata": {}
}
```

Future ML features derivable: `used_explore`, `explore_seconds`,
`part_click_count`, `unique_parts_viewed`, `*_part_interest`,
`part_ai_question_count`. No propensity model is implemented (§§38–39
context only).

## Performance (measured)

- Explore chunk: 6.40 kB (gzip 2.43 kB), lazy-loaded only when a
  non-image tab opens. Main bundle delta ≈ +7 kB.
- No three.js (≈600 kB saved by not installing it with zero models).
- Manifest JSON < 4 kB, fetched on demand, cached.
- Hotspots MOP: absolute-positioned buttons, transform/opacity only.

## Known limitations

1. No GLB → no rotation/zoom/camera presets; hotspot anchors are 2D UI
   aids, not projections. Refine anchor positions after a visual pass
   at 1440/390px.
2. Interior view exists only where the manifest or `VEHICLE_INTERIOR`
   assets exist (VF7 pilot; other vehicles get list-only explore).
3. Events buffer locally; no backend ingestion endpoint yet.
4. Color switching stays in IMAGE mode (existing verified behavior);
   future 3D paint swap must use verified materials only.
5. `driver_display` has no visible cluster in the VF7 interior photo —
   list-only until verified.

## How to add another vehicle (§56)

1. Confirm a licensed GLB or photographic hero + interior assets.
2. Copy `vf7.manifest.json` → `<vehicle>.manifest.json`; place anchors
   by viewing the actual images; keep ≤8 hotspots per view.
3. Verify `part_id`s against `data/processed/parts.json`
   (`node --test frontend/tests/showroomManifest.test.mjs` — extend the
   pilot path check to the new vehicle).
4. No viewer rewrite: `VehicleMediaViewer`/`ExploreViewer` are
   vehicle-agnostic. When a GLB arrives: add the `3D` tab + mesh→part
   mapping reusing the same `part_id`s, then update the registry +
   `model3d` block.
5. Test desktop/mobile per §50; reduced-motion; WebGL fallback
   (IMAGE mode must always work).
