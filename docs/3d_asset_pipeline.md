# 3D Asset Pipeline

## Current Status
No 3D models are currently available. The data pipeline prepares:
- Reference images
- Dimensions
- Colors
- Part taxonomy
- Part closeup images

## Expected File Structure
```
frontend/public/models/<vehicle_id>/
  vehicle.glb
  parts.json
```

## Parts.json Contract
```json
{
  "vehicle_id": "vf6",
  "mesh_map": {
    "VF6_HEADLIGHT_LEFT": { "part_id": "front_headlight" },
    "VF6_HEADLIGHT_RIGHT": { "part_id": "front_headlight" },
    "VF6_WHEEL_FL": { "part_id": "front_wheel" }
  },
  "hotspots": [
    {
      "hotspot_id": "vf6_battery",
      "part_id": "battery",
      "position": [0, 0.25, 0]
    }
  ]
}
```

## Rules
- Visible components → prefer mesh clicking
- Invisible/internal components → prefer hotspots
- Do NOT download random 3D models from third-party marketplaces
- Only use authorized/licensed GLB files

## Fallback
Until 3D models are available, use `image_gallery` fallback viewer.
See `data/processed/3d_asset_registry.json` for current status.
