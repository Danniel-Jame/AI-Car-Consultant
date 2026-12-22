# AI System Architecture — Three Separated Intelligences

Date: 2026-10-06. The three systems share infrastructure (catalog, RAG,
LLM factory, PostgreSQL, auth) but NEVER share responsibility, state,
API surface, prompts, or tools.

```
                     SHARED INFRASTRUCTURE
          ┌─────────────────────────────────────┐
          │ Catalog / Facts / Features / Sources│
          │ RAG Infrastructure                  │
          │ LLM Gateway (src/services/          │
          │   llm.py + llm_gateway.py)          │
          │ PostgreSQL / Auth                   │
          └──────────────┬──────────────────────┘
                         │
       ┌─────────────────┼──────────────────┐
       │                 │                  │
       ▼                 ▼                  ▼
Sales Advisor       Vehicle Intelligence    Behavior Intelligence
(ChatState)         (VehicleExperience-     (BehaviorProfile)
       │            Context)                │
       ▼                 ▼                  ▼
    Chat UI        3D/360/Vehicle Detail  Consultant Analytics
       │                 │
       └──── explicit ────┘
             handoff (user-confirmed only)
```

## A. Sales Advisor AI — "Nên mua xe nào?"

- Implementation: LangGraph graph (`src/agents/graph.py`:
  guardrails → intent → extractor → questioner → retrieval →
  recommend → respond). **UNMODIFIED by this change.**
- State: `AgentState` (`src/agents/state.py`) — messages, profile,
  recommendations, lead context.
- Endpoint: `POST /chat` (`src/api/routes.py`). UI: `FloatingChat` +
  `useCopilot` + `useAppStore`.
- Tools: profile, recommender (LightGBM rerank), RAG, compare, TCO.
- 3D interaction logic MUST NOT enter this agent. It receives part
  context only through the explicit handoff message (a normal user
  message the customer confirms in the composer).

## B. Vehicle Intelligence AI — "Bộ phận này là gì, so sánh ra sao?"

- State: `VehicleExperienceContext`
  (`frontend/src/store/vehicleExperienceStore.ts` — separate zustand
  store: vehicle/variant, mediaMode, selectedPartId/Category,
  comparison ids, experienceSessionId). No ChatState, no history.
- API: `/vehicle-intelligence/*` (`src/api/vehicle_intelligence_routes.py`):
  `POST explain-part`, `POST compare-part`, `POST query`.
  Deterministic part (verified facts/features/sources) is ALWAYS
  returned; `ai_explanation` may be null (failure isolated).
- Service: `src/services/vehicle_intelligence.py` — validates the
  (vehicle, variant, part) triple (part must be linked to THAT vehicle),
  builds deterministic blocks from `PartService`, enriches via LLM with
  TTL cache keyed
  (vehicle_id, variant_id, part_id, prompt_version).
- Prompts: `src/services/vehicle_intel_prompts.py` (`PROMPT_VERSION =
  "vi-v1"`) — grounding rules shared by explain/compare/query:
  generic function vs. verified facts, never invent, unknown explicit.
- Model routing: `src/services/llm_gateway.py` — fast model for
  explain/query, strong model for compare; both default to the shared
  `model_name` unless `vehicle_intel_model` / `vehicle_intel_strong_model`
  are configured.
- UI: `VehicleMediaViewer` → `ExploreViewer` → `VehiclePartPanel`.
  Panel renders deterministic data first (Part API, 100–300ms), AI
  Insight after (cancellable via AbortController, newest-context-wins
  version tokens). Actions: [So sánh] (same-part VI compare with
  variant picker), [Hỏi thêm] (ephemeral session Q/A, max 6, cleared
  on part change — NOT a permanent chat thread), [Hỏi trợ lý tư vấn]
  (explicit handoff: prefill composer + open drawer).
- AI never owns interaction: selection/highlight/camera/focus stay in
  frontend. No camera coordinates ever come from model output (the
  API has no such fields by construction).
- Failure isolation tested: LLM down → 200 + deterministic intact;
  unknown part / cross-vehicle part / variant mismatch → 404.

## C. Behavior Intelligence — "Khách quan tâm gì, nên làm gì tiếp?"

- State: `BehaviorProfile` (rule-built dict, `src/services/behavior.py`):
  primary_vehicle, vehicle/topic interest counts, journey_stage
  (browsing → discovery → exploration → evaluation → conversion),
  recent actions, intent/conversion signals, suggested next action.
- Events table: `behavior_events` (migration `20261007_0016`;
  closed `event_type` vocabulary, PII keys stripped at ingest).
- Endpoints: `POST /behavior/events` (public, optional auth, 202) and
  consultant-only `GET /consultant/behavior/sessions/{id}/summary`,
  `/features`, `/overview` (counts only).
- Frontend: `showroomEvents.ts` emits semantic events only (open/close/
  click/question — never mousemove/frames) to the endpoint
  fire-and-forget + local buffer.
- Consultant UI: behavior section on the Analytics page (top vehicles/
  parts, 7 days, counts only).
- NO probabilities: `feature_vector()` exposes raw counters as the
  future labeled-model contract (Logistic Regression → LightGBM →
  calibration) once real test-drive/qualified-lead labels exist.
  Customer-facing UI never shows scores.

## Handoff contract (explicit only)

```json
{ "source": "vehicle_explore", "vehicle_id": "vf7",
  "variant_id": "vf7_plus", "part_id": "charging_port",
  "question": "optional user text" }
```

Implemented as composer prefill + drawer open. The chatbot treats it
as an ordinary message; no VehicleExperienceContext internals
(camera, rotation, zoom) ever cross the boundary.

## Failure matrix (all tested or structurally guaranteed)

| Failure | Effect |
|---|---|
| VI LLM down | deterministic panel intact (`ai_explanation: null`) |
| Chatbot down | Vehicle Intelligence fully functional |
| WebGL/GLB missing | IMAGE mode (no WebGL shipped today) |
| Part API down | panel shows error state, gallery intact |
| Behavior endpoint down | showroom unaffected (fire-and-forget) |
| Rapid part switching | stale AI discarded (AbortController + versions) |

## What was NOT built (future)

SSE streaming for AI Insight, persistent VI cache (Redis), RAG scoped
to part queries, AR/VR/voice, propensity ML. See prior
`docs/3d-showroom-architecture.md` for the 360-fallback and
asset pipeline.
