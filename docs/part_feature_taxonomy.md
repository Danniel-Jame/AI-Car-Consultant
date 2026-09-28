# Part-Feature Taxonomy

## Overview
Parts and Features are separate concepts in the VinFast data model.

- **PART**: A physical or logical component of the vehicle that can be clicked in the 3D showroom.
- **FEATURE**: A capability or characteristic of a part that varies by variant.

## Part Categories

### Exterior (14 parts)
`front_headlight`, `rear_light`, `side_mirror`, `front_wheel`, `rear_wheel`, `windshield`, `side_window`, `front_door`, `rear_door`, `trunk`, `charging_port`, `roof`, `front_bumper`, `rear_bumper`

### Interior (8 parts)
`steering_wheel`, `center_display`, `driver_display`, `driver_seat`, `front_passenger_seat`, `rear_seat`, `center_console`, `climate_control`, `audio_system`

### System / Invisible Hotspots (5 parts)
`battery`, `electric_motor`, `adas`, `camera_system`, `parking_sensor`, `charging_system`

## Part → Feature Mapping Example

```
PART: side_mirror
  FEATURES:
    - electric_adjustment
    - electric_fold
    - mirror_heating (Plus variants only)
    - blind_spot_indicator
```

## Variant Availability
Features have variant-aware availability:
```json
{
  "feature_id": "blind_spot_warning",
  "availability": {
    "vf6_eco": true,
    "vf6_plus": true,
    "vf3_eco": false
  }
}
```

## 3D Interaction Flow
1. User clicks a Part in 3D view
2. System looks up `part_feature_map.json` for that part
3. System retrieves each feature's availability for the current variant
4. AI Agent explains the part, its features, benefits, and trade-offs
