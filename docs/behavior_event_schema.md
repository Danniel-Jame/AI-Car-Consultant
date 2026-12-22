# Behavioral Event Schema

## Purpose
Defines the event schema for tracking user behavior in the VinFast AI Sales Platform.
These events will later feed purchase-intent modeling and next-best-action decisions.

## Event Types

| Event Type | Description | Key Payload Fields |
|---|---|---|
| `SESSION_STARTED` | User begins a new session | `session_id`, `user_agent`, `referrer` |
| `CHAT_MESSAGE` | User sends a chat message | `session_id`, `message`, `intent` |
| `CUSTOMER_PROFILE_UPDATED` | Profile extracted/updated | `session_id`, `budget_max_vnd`, `seat_count`, `usage`, `priorities` |
| `VIEW_VEHICLE` | User views a vehicle | `session_id`, `vehicle_id` |
| `VIEW_VARIANT` | User views a specific variant | `session_id`, `vehicle_id`, `variant_id` |
| `ROTATE_3D_MODEL` | User rotates 3D model | `session_id`, `vehicle_id`, `angle`, `duration_ms` |
| `ZOOM_3D_MODEL` | User zooms on 3D model | `session_id`, `vehicle_id`, `zoom_level` |
| `SELECT_PART` | User clicks a vehicle part | `session_id`, `vehicle_id`, `variant_id`, `part_id` |
| `PART_VIEW_STARTED` | Part info panel opens | `session_id`, `vehicle_id`, `part_id`, `timestamp` |
| `PART_VIEW_ENDED` | Part info panel closes | `session_id`, `vehicle_id`, `part_id`, `duration_ms` |
| `CHANGE_COLOR` | User changes color selection | `session_id`, `vehicle_id`, `color_id` |
| `VIEW_INTERIOR` | User switches to interior view | `session_id`, `vehicle_id` |
| `VIEW_EXTERIOR` | User switches to exterior view | `session_id`, `vehicle_id` |
| `COMPARE_VEHICLES` | User compares vehicles | `session_id`, `variant_ids[]` |
| `ASK_PRICE` | User asks about price | `session_id`, `vehicle_id` |
| `ASK_RANGE` | User asks about range | `session_id`, `vehicle_id` |
| `ASK_CHARGING` | User asks about charging | `session_id`, `vehicle_id` |
| `ASK_FEATURE` | User asks about a feature | `session_id`, `vehicle_id`, `feature_id` |
| `ASK_FINANCING` | User asks about financing | `session_id` |
| `ASK_WARRANTY` | User asks about warranty | `session_id`, `vehicle_id` |
| `REQUEST_TEST_DRIVE` | User requests test drive | `session_id`, `vehicle_id`, `variant_id` |
| `REQUEST_CONSULTANT` | User requests human consultant | `session_id` |
| `LEAD_SUBMITTED` | Lead form submitted | `session_id`, `vehicle_id`, `variant_id`, `lead_id` |

## Event Payload Schema

```json
{
  "event_id": "uuid",
  "session_id": "uuid",
  "event_type": "SELECT_PART",
  "vehicle_id": "vf6",
  "variant_id": "vf6_plus",
  "part_id": "battery",
  "timestamp": "2026-09-26T15:30:00+07:00",
  "metadata": {}
}
```

## Purchase-Intent Features (Future)

These events will be aggregated into features for purchase-intent scoring:

- **Engagement depth**: number of parts viewed, 3D interaction duration
- **Comparison activity**: which vehicles compared, how many times
- **Price sensitivity**: how often price is asked, budget range
- **Decision stage**: progression from browsing → comparing → asking price → requesting test drive
- **Part interest pattern**: which parts attract most attention (correlates with priorities)
- **Color/config activity**: indicates configuration interest (high intent signal)

## Implementation Notes

- Events are NOT created by the data pipeline crawler
- Events will be collected by the frontend and session service
- Schema defined here for consistency across the platform
