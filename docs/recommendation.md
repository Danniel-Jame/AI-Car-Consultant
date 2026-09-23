# Recommendation and Session APIs

## Recommendation flow

`POST /api/v1/recommendations` validates a `CustomerProfile`, loads active variants through the Catalog
repository, applies hard constraints, scores only eligible variants, and returns at most three candidates.

Hard constraints are budget, minimum seat count, and inclusion of every required canonical feature code. They
are never relaxed. When no variant is eligible, the response contains an empty `candidates` list and explicit
conflicts.

Scoring is deterministic and uses only persisted Catalog facts:

- driving range: 30 points, normalized against the highest active Catalog range;
- budget headroom: 20 points when a budget is supplied;
- satisfied seat requirement: 10 points;
- satisfied required-feature set: 10 points;
- intended use: 30 points using factual range, seats, and/or budget headroom.

The usage component weights family profiles toward seat capacity and range, long-distance profiles toward
range, urban profiles toward budget headroom, and mixed profiles equally toward range and budget headroom.
Ties are resolved by lower price and then canonical variant ID.

The Catalog does not currently expose structured vehicle dimensions, urban classification, or semantic feature
tags. The urban heuristic therefore uses budget headroom only, and family scoring uses seats and range only. No
vehicle type or feature meaning is inferred from names. Add structured Catalog metadata before expanding those
heuristics.

## Session state

`PUT /api/v1/sessions/{session_id}` saves recommendation context and
`GET /api/v1/sessions/{session_id}` retrieves it. The state stores the customer profile and canonical variant
IDs, not copied Catalog objects.

Session storage is process-local memory. It is appropriate for the current single-process development scope,
but it is cleared on restart and is not shared across workers. A persistent/shared store should replace the
service implementation before multi-worker or production deployment; the API contract can remain unchanged.
